/**
 * Dịch vụ workspace (F9): chọn/khôi phục/đóng workspace, danh sách gần đây, token phiên, và điều
 * phối các thao tác file chỉ đọc.
 *
 * BẤT BIẾN:
 * - Chỉ Main giữ đường dẫn tuyệt đối; Renderer chỉ nhận `WorkspaceInfo` đã làm sạch.
 * - Mọi thao tác file đều kiểm tra token; workspace đổi giữa chừng trả `WORKSPACE_CHANGED`.
 * - Root bị xóa/ngắt kết nối trả `WORKSPACE_UNAVAILABLE`.
 * - Không ghi, đổi tên, xóa hay chmod file trong workspace; không chạy lệnh/git.
 * - Log chỉ chứa mã, số lượng, kích thước; không có đường dẫn, tên file, nội dung.
 */
import { randomUUID } from 'node:crypto'
import path from 'node:path'
import type {
    CheckFilesData,
    FileContent,
    FileVersion,
    ListDirectoryData,
    RecentWorkspace,
    WorkspaceChangedEvent,
    WorkspaceInfo,
    WorkspaceStatus
} from '../../../renderer/src/shared/types/workspace'
import type { Result } from '../../../renderer/src/shared/types/result'
import { ok } from '../../../renderer/src/shared/utils/result'
import { createLogger, type Logger } from '../logger/logger.service'
import { MAX_CONCURRENT_FILE_READS, WORKSPACE_LIMITS } from './workspace.constants'
import {
    checkWorkspaceFiles,
    countWorkspaceFiles,
    listWorkspaceDirectory,
    readWorkspaceBranch,
    readWorkspaceFile,
    type ReadFileOptions,
    type WorkspaceFilesContext
} from './workspace.files'
import {
    canonicalizeWithExistingAncestor,
    createDisplayPath,
    isPathEqualOrInside,
    sanitizeDisplayName,
    validateWorkspaceRoot,
    workspaceFailure
} from './path-confinement'
import { nodeWorkspaceFs, type WorkspaceFs } from './workspace.fs'
import {
    createWorkspaceRecentsStore,
    workspaceRecentsDataDir,
    type StoredRecentWorkspace,
    type WorkspaceRecentsStore
} from './workspace.recents'

/** Tùy chọn dịch vụ workspace (mọi phụ thuộc đều inject được). */
export interface WorkspaceServiceOptions {
    userDataDir: string
    homeDir: string
    platform?: NodeJS.Platform
    fs?: WorkspaceFs
    logger?: Logger
    now?: () => number
    createId?: () => string
    createToken?: () => string
    systemDirs?: readonly string[]
    recents?: WorkspaceRecentsStore
}

/** Hợp đồng dịch vụ workspace dùng bởi IPC và test. */
export interface WorkspaceService {
    /** Khôi phục workspace cuối cùng nếu còn hợp lệ. Gọi một lần lúc khởi động. */
    initialize(): Promise<void>
    getCurrent(): Result<{ workspace: WorkspaceInfo | null }>
    openPath(candidatePath: unknown): Promise<Result<{ workspace: WorkspaceInfo }>>
    openRecent(id: string): Promise<Result<{ workspace: WorkspaceInfo }>>
    close(): Promise<Result<Record<string, never>>>
    listRecent(): Promise<Result<{ recent: RecentWorkspace[] }>>
    removeRecent(id: string): Promise<Result<Record<string, never>>>
    listDirectory(
        token: string,
        relativePath: string,
        showHidden: boolean
    ): Promise<Result<ListDirectoryData>>
    readFile(
        token: string,
        relativePath: string,
        options?: ReadFileOptions
    ): Promise<Result<FileContent>>
    checkFiles(
        token: string,
        files: readonly { path: string; version: FileVersion }[]
    ): Promise<Result<CheckFilesData>>
    getStatus(token: string): Promise<Result<WorkspaceStatus>>
    onChange(listener: (event: WorkspaceChangedEvent) => void): () => void
    dispose(): Promise<void>
}

/** Trạng thái workspace hiện tại (chỉ Main). */
interface CurrentWorkspace {
    id: string
    root: string
    lastOpenedAt: string
    info: WorkspaceInfo
}

/** Thư mục hệ thống bị từ chối theo nền tảng (D1). */
export function defaultSystemDirs(platform: NodeJS.Platform = process.platform): string[] {
    if (platform === 'win32') {
        const dirs = [
            process.env['SystemRoot'],
            process.env['ProgramFiles'],
            process.env['ProgramFiles(x86)'],
            process.env['ProgramData']
        ].filter((value): value is string => typeof value === 'string' && value.length > 0)
        return Array.from(new Set(dirs))
    }
    if (platform === 'darwin') {
        return [
            '/System',
            '/Library',
            '/Applications',
            '/usr',
            '/bin',
            '/sbin',
            '/dev',
            '/private/etc'
        ]
    }
    return [
        '/etc',
        '/usr',
        '/bin',
        '/sbin',
        '/lib',
        '/lib64',
        '/boot',
        '/dev',
        '/proc',
        '/sys',
        '/run'
    ]
}

/** Hàng đợi giới hạn số lần đọc file đồng thời. */
function createReadLimiter(maxConcurrent: number): <T>(task: () => Promise<T>) => Promise<T> {
    let active = 0
    const waiting: Array<() => void> = []

    return async function run<T>(task: () => Promise<T>): Promise<T> {
        if (active >= maxConcurrent) {
            await new Promise<void>((resolve) => waiting.push(resolve))
        }
        active += 1
        try {
            return await task()
        } finally {
            active -= 1
            const next = waiting.shift()
            if (next) next()
        }
    }
}

/** Sắp xếp workspace gần đây mới nhất trước; ổn định theo id. */
function sortRecents(items: readonly StoredRecentWorkspace[]): StoredRecentWorkspace[] {
    return items
        .slice()
        .sort((left, right) =>
            left.lastOpenedAt === right.lastOpenedAt
                ? left.id.localeCompare(right.id)
                : right.lastOpenedAt.localeCompare(left.lastOpenedAt)
        )
}

/** Nhãn tên thư mục an toàn cho hiển thị. */
function workspaceNameFor(root: string): string {
    return sanitizeDisplayName(path.basename(root), 200) || 'Workspace'
}

/**
 * createWorkspaceService
 *
 * Chức năng chính: tạo dịch vụ workspace với kho gần đây, confinement và các service file.
 */
export function createWorkspaceService(options: WorkspaceServiceOptions): WorkspaceService {
    const platform = options.platform ?? process.platform
    const fs = options.fs ?? nodeWorkspaceFs
    const logger = options.logger ?? createLogger()
    const now = options.now ?? Date.now
    const createId = options.createId ?? randomUUID
    const createToken = options.createToken ?? randomUUID
    const recentsStore =
        options.recents ??
        createWorkspaceRecentsStore({
            userDataDir: options.userDataDir,
            logger,
            now
        })
    const systemDirs = options.systemDirs ?? defaultSystemDirs(platform)
    const runRead = createReadLimiter(MAX_CONCURRENT_FILE_READS)

    let userDataPaths: string[] = [path.resolve(options.userDataDir)]
    let homeDir = path.resolve(options.homeDir)

    let current: CurrentWorkspace | null = null
    let recents: StoredRecentWorkspace[] = []
    let recentsReadOnly = false
    let statusWalk: AbortController | null = null
    const listeners = new Set<(event: WorkspaceChangedEvent) => void>()

    function deniedRoots(): readonly string[] {
        return userDataPaths
    }

    /** Cập nhật đường dẫn thật của userData/home (nếu tồn tại) để so sánh containment chính xác. */
    async function refreshProtectedPaths(): Promise<void> {
        const candidates = [await canonicalizeWithExistingAncestor(fs, options.userDataDir)]
        userDataPaths = Array.from(new Set(candidates))

        homeDir = await canonicalizeWithExistingAncestor(fs, options.homeDir)
    }

    function filesContext(root: string): WorkspaceFilesContext {
        return {
            root,
            fs,
            deniedRoots: deniedRoots(),
            platform
        }
    }

    function emit(workspace: WorkspaceInfo | null): void {
        const event: WorkspaceChangedEvent = { workspace }
        for (const listener of listeners) {
            try {
                listener(event)
            } catch {
                // Một listener lỗi không được chặn listener khác.
            }
        }
    }

    function cancelStatusWalk(): void {
        statusWalk?.abort()
        statusWalk = null
    }

    async function isRootAvailable(root: string): Promise<boolean> {
        try {
            const info = await fs.stat(root)
            return info.isDirectory
        } catch {
            return false
        }
    }

    async function ensureAvailable(workspace: CurrentWorkspace): Promise<boolean> {
        return isRootAvailable(workspace.root)
    }

    function currentIdForPersist(): string | null {
        if (!current) return null
        return recents.some((item) => item.id === current?.id) ? current.id : null
    }

    async function persistRecents(): Promise<void> {
        if (recentsReadOnly) return
        const saved = await recentsStore.save({
            currentId: currentIdForPersist(),
            items: recents.slice(0, WORKSPACE_LIMITS.maxRecentWorkspaces)
        })
        if (!saved) logger.warn('workspace', 'recents_write_failed')
    }

    function findRecentByPath(canonicalRoot: string): StoredRecentWorkspace | undefined {
        return recents.find(
            (item) =>
                isPathEqualOrInside(item.path, canonicalRoot, platform) &&
                isPathEqualOrInside(canonicalRoot, item.path, platform)
        )
    }

    async function buildCurrent(
        canonicalRoot: string,
        id: string,
        token: string,
        lastOpenedAt: string
    ): Promise<CurrentWorkspace> {
        return {
            id,
            root: canonicalRoot,
            lastOpenedAt,
            info: {
                id,
                token,
                name: workspaceNameFor(canonicalRoot),
                displayPath: createDisplayPath(canonicalRoot, homeDir, platform)
            }
        }
    }

    async function openCanonical(
        canonicalRoot: string,
        emitChange: boolean
    ): Promise<Result<{ workspace: WorkspaceInfo }>> {
        // Dừng walk của workspace cũ ngay khi bắt đầu mở workspace mới.
        cancelStatusWalk()

        const nowIso = new Date(now()).toISOString()
        const existing = findRecentByPath(canonicalRoot)
        const id = existing?.id ?? createId()
        const token = createToken()
        const workspace = await buildCurrent(canonicalRoot, id, token, nowIso)

        const recentItem: StoredRecentWorkspace = {
            id,
            path: canonicalRoot,
            name: workspace.info.name,
            displayPath: workspace.info.displayPath,
            lastOpenedAt: nowIso
        }

        recents = sortRecents(
            [recentItem, ...recents.filter((item) => item.id !== id)].slice(
                0,
                WORKSPACE_LIMITS.maxRecentWorkspaces
            )
        )

        current = workspace
        await persistRecents()
        if (emitChange) emit(workspace.info)
        logger.info('workspace', 'opened', {
            recents: recents.length,
            readOnly: recentsReadOnly
        })
        return ok({ workspace: workspace.info })
    }

    async function openValidated(
        candidatePath: unknown,
        invalidCode: 'WORKSPACE_INVALID' | 'WORKSPACE_UNAVAILABLE'
    ): Promise<Result<{ workspace: WorkspaceInfo }>> {
        await refreshProtectedPaths()
        const validation = await validateWorkspaceRoot({
            candidatePath,
            fs,
            platform,
            homeDir,
            userDataDir: userDataPaths[0] ?? path.resolve(options.userDataDir),
            systemDirs
        })
        if (!validation.ok) return workspaceFailure(invalidCode)
        return openCanonical(validation.data.canonicalRoot, true)
    }

    async function requireCurrent(token: string): Promise<Result<CurrentWorkspace>> {
        if (!current) return workspaceFailure('WORKSPACE_NOT_SELECTED')
        if (current.info.token !== token) return workspaceFailure('WORKSPACE_CHANGED')
        if (!(await ensureAvailable(current))) return workspaceFailure('WORKSPACE_UNAVAILABLE')
        return ok(current)
    }

    return {
        async initialize(): Promise<void> {
            try {
                await refreshProtectedPaths()
                const loaded = await recentsStore.load()
                recents = sortRecents(loaded.items).slice(0, WORKSPACE_LIMITS.maxRecentWorkspaces)
                recentsReadOnly = loaded.readOnly

                if (loaded.currentId === null) {
                    current = null
                    return
                }

                const item = recents.find((entry) => entry.id === loaded.currentId)
                if (!item) {
                    current = null
                    return
                }

                const validation = await validateWorkspaceRoot({
                    candidatePath: item.path,
                    fs,
                    platform,
                    homeDir,
                    userDataDir: userDataPaths[0] ?? path.resolve(options.userDataDir),
                    systemDirs
                })
                if (!validation.ok) {
                    current = null
                    logger.warn('workspace', 'restore_invalid')
                    return
                }

                const token = createToken()
                current = await buildCurrent(
                    validation.data.canonicalRoot,
                    item.id,
                    token,
                    item.lastOpenedAt
                )
                logger.info('workspace', 'restored')
            } catch (error: unknown) {
                current = null
                logger.error('workspace', 'initialize_failed', {
                    code: error instanceof Error ? error.name : typeof error
                })
            }
        },

        getCurrent() {
            return ok({ workspace: current?.info ?? null })
        },

        async openPath(candidatePath: unknown) {
            return openValidated(candidatePath, 'WORKSPACE_INVALID')
        },

        async openRecent(id: string) {
            const item = recents.find((entry) => entry.id === id)
            if (!item) return workspaceFailure('WORKSPACE_UNAVAILABLE')
            return openValidated(item.path, 'WORKSPACE_UNAVAILABLE')
        },

        async close() {
            if (current) {
                cancelStatusWalk()
                current = null
                await persistRecents()
                emit(null)
                logger.info('workspace', 'closed')
            }
            return ok({})
        },

        async listRecent() {
            await refreshProtectedPaths()
            const items = sortRecents(recents).slice(0, WORKSPACE_LIMITS.maxRecentWorkspaces)
            const recent: RecentWorkspace[] = []

            for (const item of items) {
                const validation = await validateWorkspaceRoot({
                    candidatePath: item.path,
                    fs,
                    platform,
                    homeDir,
                    userDataDir: userDataPaths[0] ?? path.resolve(options.userDataDir),
                    systemDirs
                })
                recent.push({
                    id: item.id,
                    name: sanitizeDisplayName(item.name, 200) || 'Workspace',
                    displayPath: item.displayPath,
                    lastOpenedAt: item.lastOpenedAt,
                    available: validation.ok
                })
            }

            return ok({ recent })
        },

        async removeRecent(id: string) {
            const before = recents.length
            recents = recents.filter((item) => item.id !== id)
            if (recents.length !== before) await persistRecents()
            return ok({})
        },

        async listDirectory(token, relativePath, showHidden) {
            const required = await requireCurrent(token)
            if (!required.ok) return required
            const workspace = required.data
            const result = await listWorkspaceDirectory(
                filesContext(workspace.root),
                relativePath,
                showHidden
            )
            if (current?.info.token !== token) return workspaceFailure('WORKSPACE_CHANGED')
            if (result.ok) return result
            if (!(await ensureAvailable(workspace)))
                return workspaceFailure('WORKSPACE_UNAVAILABLE')
            return result
        },

        async readFile(token, relativePath, options) {
            const required = await requireCurrent(token)
            if (!required.ok) return required
            const workspace = required.data

            const result = await runRead(async () => {
                if (current?.info.token !== token)
                    return workspaceFailure<FileContent>('WORKSPACE_CHANGED')
                if (!(await ensureAvailable(workspace))) {
                    return workspaceFailure<FileContent>('WORKSPACE_UNAVAILABLE')
                }
                return readWorkspaceFile(filesContext(workspace.root), relativePath, options)
            })

            if (current?.info.token !== token) return workspaceFailure('WORKSPACE_CHANGED')
            return result
        },

        async checkFiles(token, files) {
            const required = await requireCurrent(token)
            if (!required.ok) return required
            const workspace = required.data
            const result = await checkWorkspaceFiles(filesContext(workspace.root), files)
            if (current?.info.token !== token) return workspaceFailure('WORKSPACE_CHANGED')
            if (result.ok) return result
            if (!(await ensureAvailable(workspace)))
                return workspaceFailure('WORKSPACE_UNAVAILABLE')
            return result
        },

        async getStatus(token) {
            const required = await requireCurrent(token)
            if (!required.ok) return required
            const workspace = required.data

            cancelStatusWalk()
            const controller = new AbortController()
            statusWalk = controller

            try {
                const [branch, counted] = await Promise.all([
                    readWorkspaceBranch(filesContext(workspace.root)),
                    countWorkspaceFiles(filesContext(workspace.root), {
                        signal: controller.signal,
                        now
                    })
                ])

                if (current?.info.token !== token) return workspaceFailure('WORKSPACE_CHANGED')
                if (!(await ensureAvailable(workspace))) {
                    return workspaceFailure('WORKSPACE_UNAVAILABLE')
                }
                if (counted.cancelled) return workspaceFailure('WORKSPACE_CHANGED')

                const status: WorkspaceStatus = {
                    fileCount: { count: counted.count, complete: counted.complete }
                }
                if (branch) status.branch = branch
                return ok(status)
            } catch (error: unknown) {
                logger.warn('workspace', 'status_failed', {
                    code: error instanceof Error ? error.name : typeof error
                })
                return workspaceFailure('UNKNOWN')
            } finally {
                if (statusWalk === controller) statusWalk = null
            }
        },

        onChange(listener) {
            listeners.add(listener)
            return () => {
                listeners.delete(listener)
            }
        },

        async dispose() {
            cancelStatusWalk()
            listeners.clear()
        }
    }
}

/** Thư mục dữ liệu của workspace gần đây (tiện cho test/chẩn đoán). */
export function workspaceDataDir(userDataDir: string): string {
    return workspaceRecentsDataDir(userDataDir)
}
