/**
 * Đọc/liệt kê/kiểm tra file và trạng thái workspace (F9).
 *
 * Mọi hàm đều là chỉ đọc, dùng `WorkspaceFs` injectable, không import Electron. Lỗi được chuẩn hóa
 * thành mã ổn định, không chứa đường dẫn/tên file/nội dung.
 */
import path from 'node:path'
import type {
    CheckFileResult,
    DirEntry,
    DirEntryKind,
    FileContent,
    FileVersion,
    ListDirectoryData,
    WorkspaceStatus
} from '../../../renderer/src/shared/types/workspace'
import type { Result } from '../../../renderer/src/shared/types/result'
import { ok } from '../../../renderer/src/shared/utils/result'
import type { WorkspaceFs, WorkspaceReadHandle } from './workspace.fs'
import {
    GIT_DIRECTORY_NAME,
    MAX_HEAD_BYTES,
    MAX_BRANCH_NAME_LENGTH,
    WORKSPACE_IGNORED_NAMES,
    WORKSPACE_LIMITS
} from './workspace.constants'
import { classifyFileContent } from './file-classification'
import {
    isAddressableEntryName,
    isPathEqualOrInside,
    resolveInWorkspace,
    sanitizeBranchName,
    sanitizeDisplayName,
    workspaceCodeFromFsError,
    workspaceFailure
} from './path-confinement'

/** Bối cảnh workspace dùng cho mọi thao tác file. */
export interface WorkspaceFilesContext {
    /** Root thật/canonical của workspace. */
    root: string
    /** Cổng fs injectable. */
    fs: WorkspaceFs
    /** Các cây bị cấm (userData...), đã canonical. */
    deniedRoots?: readonly string[]
    /** Nền tảng để so sánh containment. */
    platform?: NodeJS.Platform
}

/** Tập tên bị bỏ qua (lowercase). */
const IGNORED_NAMES = new Set(WORKSPACE_IGNORED_NAMES.map((name) => name.toLowerCase()))

/** Có phải tên bị bỏ qua/dot-file không (không áp dụng cho `.git` — luôn bị cấm riêng). */
export function isIgnoredWorkspaceName(name: string): boolean {
    return name.startsWith('.') || IGNORED_NAMES.has(name.toLowerCase())
}

/** Có phải `.git` (không phân biệt hoa thường) không. */
export function isGitName(name: string): boolean {
    return name.toLowerCase() === GIT_DIRECTORY_NAME
}

/** Chuyển lỗi fs sang mã đọc file ổn định. */
function readFailureFromError<T>(error: unknown): Result<T> {
    const code = workspaceCodeFromFsError(error)
    if (code === 'PATH_NOT_FOUND' && (error as { code?: unknown })?.code !== 'ENOENT') {
        return workspaceFailure('READ_FAILED')
    }
    return workspaceFailure(code === 'PATH_INVALID' ? 'READ_FAILED' : code)
}

/** So sánh `FileVersion`. */
export function sameFileVersion(left: FileVersion, right: FileVersion): boolean {
    return left.mtimeMs === right.mtimeMs && left.size === right.size
}

/** Đọc tối đa `limit` byte từ handle, lặp đến khi hết/đủ; không bao giờ đọc quá limit. */
async function readBounded(
    handle: WorkspaceReadHandle,
    limit: number
): Promise<{ buffer: Buffer; truncatedByRead: boolean }> {
    const buffer = Buffer.allocUnsafe(limit)
    let total = 0

    while (total < limit) {
        const { bytesRead } = await handle.read(buffer, total, limit - total, total)
        if (bytesRead <= 0) break
        total += bytesRead
    }

    return { buffer: buffer.subarray(0, total), truncatedByRead: total < limit }
}

/** Tùy chọn đọc file (cho test giới hạn nhỏ). */
export interface ReadFileOptions {
    maxFullViewBytes?: number
    maxPreviewBytes?: number
}

/**
 * readWorkspaceFile
 *
 * Chức năng chính: đọc một file thường trong workspace ở chế độ chỉ đọc, có cap kích thước và
 * kiểm tra TOCTOU (mở → fstat → đối chiếu path/identity).
 */
export async function readWorkspaceFile(
    context: WorkspaceFilesContext,
    relativePath: unknown,
    options: ReadFileOptions = {}
): Promise<Result<FileContent>> {
    const maxFullViewBytes = options.maxFullViewBytes ?? WORKSPACE_LIMITS.maxFullViewBytes
    const maxPreviewBytes = options.maxPreviewBytes ?? WORKSPACE_LIMITS.maxPreviewBytes

    const resolved = await resolveInWorkspace({
        root: context.root,
        relativePath,
        fs: context.fs,
        deniedRoots: context.deniedRoots,
        platform: context.platform
    })
    if (!resolved.ok) return resolved

    let preStat
    try {
        preStat = await context.fs.stat(resolved.data.realPath)
    } catch (error: unknown) {
        return readFailureFromError(error)
    }
    if (!preStat.isFile) return workspaceFailure('NOT_A_FILE')

    let handle: WorkspaceReadHandle
    try {
        handle = await context.fs.openRead(resolved.data.realPath)
    } catch (error: unknown) {
        return readFailureFromError(error)
    }

    let readError: unknown = null
    let bytes: Buffer | null = null
    let openedStat: Awaited<ReturnType<WorkspaceReadHandle['stat']>> | null = null

    try {
        openedStat = await handle.stat()
        if (!openedStat.isFile) return workspaceFailure('NOT_A_FILE')

        // TOCTOU: đối chiếu identity nếu hệ thống cung cấp dev/ino; lệch là fail closed.
        const identityAvailable =
            preStat.dev !== 0 || preStat.ino !== 0 || openedStat.dev !== 0 || openedStat.ino !== 0
        if (
            identityAvailable &&
            (preStat.dev !== openedStat.dev || preStat.ino !== openedStat.ino)
        ) {
            return workspaceFailure('READ_FAILED')
        }

        let currentRealPath: string
        try {
            currentRealPath = await context.fs.realpath(resolved.data.realPath)
        } catch (error: unknown) {
            return readFailureFromError(error)
        }

        if (!isPathEqualOrInside(resolved.data.rootReal, currentRealPath, context.platform)) {
            return workspaceFailure('PATH_OUTSIDE_WORKSPACE')
        }
        if (
            !isPathEqualOrInside(currentRealPath, resolved.data.realPath, context.platform) ||
            !isPathEqualOrInside(resolved.data.realPath, currentRealPath, context.platform)
        ) {
            return workspaceFailure('READ_FAILED')
        }

        const size = openedStat.size
        const limit = size <= maxFullViewBytes ? Math.min(size, maxFullViewBytes) : maxPreviewBytes

        if (limit > 0) {
            const result = await readBounded(handle, limit)
            bytes = result.buffer
        } else {
            bytes = Buffer.alloc(0)
        }
    } catch (error: unknown) {
        readError = error
    } finally {
        try {
            await handle.close()
        } catch {
            // Không để lỗi đóng handle che kết quả đọc.
        }
    }

    if (readError !== null) return readFailureFromError(readError)
    if (bytes === null || openedStat === null) return workspaceFailure('READ_FAILED')

    const fileName = resolved.data.segments[resolved.data.segments.length - 1] ?? ''
    const version: FileVersion = { mtimeMs: openedStat.mtimeMs, size: openedStat.size }
    return ok(classifyFileContent(bytes, openedStat.size, version, fileName))
}

/** Collator sắp xếp tên: số theo giá trị số, không phân biệt hoa thường. */
const NAME_COLLATOR = new Intl.Collator('vi', { numeric: true, sensitivity: 'base' })

/** Sắp xếp entry: thư mục (và link-thư mục) trước, sau đó theo tên. */
function compareEntries(left: DirEntry, right: DirEntry): number {
    const leftDirectory = left.kind === 'directory' || left.kind === 'link-directory'
    const rightDirectory = right.kind === 'directory' || right.kind === 'link-directory'
    if (leftDirectory !== rightDirectory) return leftDirectory ? -1 : 1
    return NAME_COLLATOR.compare(left.name, right.name)
}

/** Xác định kind/accessibility cho một entry, chỉ đi theo link khi cần và khi an toàn. */
async function classifyEntry(
    context: WorkspaceFilesContext,
    directoryRealPath: string,
    directoryRelativePath: string,
    raw: { name: string; isFile: boolean; isDirectory: boolean; isSymbolicLink: boolean }
): Promise<{ entry: DirEntry; skip: boolean }> {
    const displayName = sanitizeDisplayName(raw.name) || '…'
    const addressable = isAddressableEntryName(raw.name) && displayName === raw.name
    const ignored = isIgnoredWorkspaceName(raw.name)

    if (isGitName(raw.name)) {
        // `.git` không bao giờ xuất hiện, kể cả khi bật hiện file ẩn.
        return {
            entry: { name: displayName, kind: 'other', accessible: false, ignored },
            skip: true
        }
    }

    const entryRelativePath =
        directoryRelativePath.length === 0 ? raw.name : `${directoryRelativePath}/${raw.name}`

    if (raw.isSymbolicLink) {
        if (!addressable) {
            return {
                entry: { name: displayName, kind: 'link-file', accessible: false, ignored },
                skip: false
            }
        }

        const resolution = await resolveInWorkspace({
            root: context.root,
            relativePath: entryRelativePath,
            fs: context.fs,
            deniedRoots: context.deniedRoots,
            platform: context.platform
        })
        if (!resolution.ok) {
            return {
                entry: { name: displayName, kind: 'link-file', accessible: false, ignored },
                skip: false
            }
        }

        try {
            const targetStat = await context.fs.stat(resolution.data.realPath)
            if (targetStat.isDirectory) {
                return {
                    entry: { name: displayName, kind: 'link-directory', accessible: true, ignored },
                    skip: false
                }
            }
            if (targetStat.isFile) {
                return {
                    entry: { name: displayName, kind: 'link-file', accessible: true, ignored },
                    skip: false
                }
            }
        } catch {
            // Target biến mất sau khi resolve: hiển thị là link không truy cập được.
        }

        return {
            entry: { name: displayName, kind: 'link-file', accessible: false, ignored },
            skip: false
        }
    }

    let kind: DirEntryKind
    if (raw.isDirectory) kind = 'directory'
    else if (raw.isFile) kind = 'file'
    else kind = 'other'

    const accessible = addressable && kind !== 'other'
    void directoryRealPath

    return {
        entry: { name: displayName, kind, accessible, ignored },
        skip: false
    }
}

/**
 * listWorkspaceDirectory
 *
 * Chức năng chính: liệt kê một thư mục (không đệ quy), áp dụng ignore/hidden, phân loại link và
 * giới hạn số entry.
 */
export async function listWorkspaceDirectory(
    context: WorkspaceFilesContext,
    relativePath: unknown,
    showHidden: boolean
): Promise<Result<ListDirectoryData>> {
    const resolved = await resolveInWorkspace({
        root: context.root,
        relativePath,
        fs: context.fs,
        deniedRoots: context.deniedRoots,
        platform: context.platform
    })
    if (!resolved.ok) return resolved

    let info
    try {
        info = await context.fs.stat(resolved.data.realPath)
    } catch (error: unknown) {
        return workspaceFailure(workspaceCodeFromFsError(error))
    }
    if (!info.isDirectory) return workspaceFailure('NOT_A_DIRECTORY')

    let rawEntries
    try {
        rawEntries = await context.fs.readdir(resolved.data.realPath)
    } catch (error: unknown) {
        return workspaceFailure(workspaceCodeFromFsError(error))
    }

    const entries: DirEntry[] = []

    for (const raw of rawEntries) {
        if (isGitName(raw.name)) continue

        const classified = await classifyEntry(
            context,
            resolved.data.realPath,
            resolved.data.relativePath,
            raw
        )
        if (classified.skip) continue

        const entry = classified.entry
        if (!showHidden && (entry.ignored || raw.name.startsWith('.'))) continue
        entries.push(entry)
    }

    entries.sort(compareEntries)
    const truncated = entries.length > WORKSPACE_LIMITS.maxEntriesPerDirectory
    if (truncated) entries.length = WORKSPACE_LIMITS.maxEntriesPerDirectory

    return ok({ entries, truncated })
}

/**
 * checkWorkspaceFiles
 *
 * Chức năng chính: kiểm tra các file đang mở còn khớp version hay không; chỉ `stat`, không đọc nội
 * dung.
 */
export async function checkWorkspaceFiles(
    context: WorkspaceFilesContext,
    files: readonly { path: string; version: FileVersion }[]
): Promise<Result<{ results: CheckFileResult[] }>> {
    if (files.length > WORKSPACE_LIMITS.maxCheckFiles) {
        return workspaceFailure('INVALID_INPUT')
    }

    const results: CheckFileResult[] = []

    for (const file of files) {
        const resolved = await resolveInWorkspace({
            root: context.root,
            relativePath: file.path,
            fs: context.fs,
            deniedRoots: context.deniedRoots,
            platform: context.platform
        })
        if (!resolved.ok) {
            if (
                resolved.error.code === 'PATH_NOT_FOUND' ||
                resolved.error.code === 'PATH_DENIED' ||
                resolved.error.code === 'PATH_OUTSIDE_WORKSPACE'
            ) {
                results.push({ path: file.path, state: 'deleted' })
                continue
            }
            return resolved as Result<never>
        }

        let info
        try {
            info = await context.fs.stat(resolved.data.realPath)
        } catch (error: unknown) {
            const code = (error as { code?: unknown })?.code
            if (code === 'ENOENT' || code === 'ENOTDIR') {
                results.push({ path: file.path, state: 'deleted' })
                continue
            }
            return readFailureFromError(error)
        }

        if (!info.isFile) {
            results.push({ path: file.path, state: 'changed' })
            continue
        }

        const version: FileVersion = { mtimeMs: info.mtimeMs, size: info.size }
        results.push({
            path: file.path,
            state: sameFileVersion(version, file.version) ? 'unchanged' : 'changed'
        })
    }

    return ok({ results })
}

/** Kiểm tra `.git/HEAD` tại root; tránh mọi thao tác ngoài file HEAD nhỏ. */
async function readHeadFile(context: WorkspaceFilesContext): Promise<string | null> {
    const gitDir = path.join(context.root, GIT_DIRECTORY_NAME)
    try {
        const gitStat = await context.fs.lstat(gitDir)
        if (gitStat.isSymbolicLink || !gitStat.isDirectory) return null
    } catch {
        return null
    }

    // Trên Windows, `lstat` của junction có thể báo là thư mục thường (không phải symlink).
    // realpath của `.git` phải trỏ đúng vào chính nó dưới root, nếu không là link/junction.
    try {
        const rootReal = await context.fs.realpath(context.root)
        const expectedGit = path.join(rootReal, GIT_DIRECTORY_NAME)
        const gitReal = await context.fs.realpath(gitDir)
        if (
            !isPathEqualOrInside(expectedGit, gitReal, context.platform) ||
            !isPathEqualOrInside(gitReal, expectedGit, context.platform)
        ) {
            return null
        }
    } catch {
        return null
    }

    const headPath = path.join(gitDir, 'HEAD')
    let headStat
    try {
        headStat = await context.fs.lstat(headPath)
    } catch {
        return null
    }
    if (headStat.isSymbolicLink || !headStat.isFile) return null
    if (headStat.size > MAX_HEAD_BYTES) return null

    let handle: WorkspaceReadHandle
    try {
        handle = await context.fs.openRead(headPath)
    } catch {
        return null
    }

    try {
        const limit = Math.min(headStat.size, MAX_HEAD_BYTES)
        const { buffer } = await readBounded(handle, limit)
        try {
            return new TextDecoder('utf-8', { fatal: true }).decode(buffer).trim()
        } catch {
            return null
        }
    } catch {
        return null
    } finally {
        try {
            await handle.close()
        } catch {
            // Bỏ qua lỗi đóng handle HEAD.
        }
    }
}

/**
 * readWorkspaceBranch
 *
 * Chức năng chính: đọc tên branch từ đúng `<root>/.git/HEAD` (không chạy git, không theo symlink).
 */
export async function readWorkspaceBranch(
    context: WorkspaceFilesContext
): Promise<WorkspaceStatus['branch'] | undefined> {
    const head = await readHeadFile(context)
    if (head === null) return undefined

    const refMatch = /^ref:\s+refs\/heads\/(.+)$/.exec(head)
    if (refMatch) {
        const name = sanitizeBranchName(refMatch[1] ?? '')
        if (name.length === 0 || name.length > MAX_BRANCH_NAME_LENGTH) return undefined
        return { name, detached: false }
    }

    if (/^[0-9a-fA-F]{4,64}$/.test(head)) {
        return { name: head.slice(0, 7), detached: true }
    }

    return undefined
}

/** Tùy chọn đếm file. */
export interface CountFilesOptions {
    maxEntries?: number
    maxDepth?: number
    timeBudgetMs?: number
    now?: () => number
    yieldEvery?: number
    yieldToEventLoop?: () => Promise<void>
    signal?: AbortSignal
}

/** Kết quả đếm file (kèm cờ hủy nội bộ). */
export interface CountFilesResult {
    count: number
    complete: boolean
    cancelled: boolean
}

/** Nhường event loop một lượt (không chặn UI/Main). */
function defaultYield(): Promise<void> {
    return new Promise((resolve) => setImmediate(resolve))
}

/**
 * countWorkspaceFiles
 *
 * Chức năng chính: walk đếm file có giới hạn (số entry, độ sâu, thời gian), bỏ qua ignore/dot,
 * không bao giờ đi theo symlink/junction, nhường event loop giữa các lô.
 */
export async function countWorkspaceFiles(
    context: WorkspaceFilesContext,
    options: CountFilesOptions = {}
): Promise<CountFilesResult> {
    const maxEntries = options.maxEntries ?? WORKSPACE_LIMITS.maxStatusFiles
    const maxDepth = options.maxDepth ?? WORKSPACE_LIMITS.maxStatusDepth
    const timeBudgetMs = options.timeBudgetMs ?? WORKSPACE_LIMITS.statusTimeBudgetMs
    const now = options.now ?? Date.now
    const yieldEvery = Math.max(1, options.yieldEvery ?? WORKSPACE_LIMITS.statusYieldEvery)
    const yieldToEventLoop = options.yieldToEventLoop ?? defaultYield
    const startedAt = now()

    let count = 0
    let visited = 0
    let complete = true
    let cancelled = false
    let processedSinceYield = 0

    const directories: { dir: string; depth: number }[] = [{ dir: context.root, depth: 0 }]

    while (directories.length > 0) {
        if (options.signal?.aborted) {
            cancelled = true
            complete = false
            break
        }

        const current = directories.pop()
        if (!current) break

        let entries
        try {
            entries = await context.fs.readdir(current.dir)
        } catch {
            // Thư mục không đọc được: bỏ qua, kết quả chưa đầy đủ.
            complete = false
            continue
        }

        for (const entry of entries) {
            visited += 1
            processedSinceYield += 1

            if (visited > maxEntries) {
                complete = false
                directories.length = 0
                break
            }
            if (now() - startedAt > timeBudgetMs) {
                complete = false
                directories.length = 0
                break
            }
            if (options.signal?.aborted) {
                cancelled = true
                complete = false
                directories.length = 0
                break
            }

            if (isGitName(entry.name) || isIgnoredWorkspaceName(entry.name)) continue
            if (entry.isSymbolicLink) continue

            if (entry.isDirectory) {
                if (current.depth + 1 > maxDepth) {
                    complete = false
                    continue
                }
                directories.push({
                    dir: path.join(current.dir, entry.name),
                    depth: current.depth + 1
                })
            } else if (entry.isFile) {
                count += 1
            }

            if (processedSinceYield >= yieldEvery) {
                processedSinceYield = 0
                await yieldToEventLoop()
            }
        }
    }

    return { count, complete, cancelled }
}
