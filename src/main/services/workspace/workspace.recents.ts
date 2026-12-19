/**
 * Lưu danh sách workspace gần đây vào `workspaces.json` (F9).
 *
 * BẤT BIẾN:
 * - Dùng kho JSON atomic của F4 (ghi tạm → fsync → rename), schema riêng, không đụng schema F4.
 * - Đường dẫn tuyệt đối chỉ nằm trong file này ở Main; Renderer chỉ nhận nhãn hiển thị.
 * - File hỏng được chuyển vào `quarantine/`, không bao giờ xóa ngầm; file của phiên bản mới hơn
 *   được đánh dấu chỉ đọc và không bị ghi đè.
 * - Không lưu nội dung file hay tab.
 */
import { randomUUID } from 'node:crypto'
import { z } from 'zod'
import { createLogger, type Logger } from '../logger/logger.service'
import { createJsonFileStore, type JsonFileStore } from '../storage/json.file-store'
import type { StorageFs } from '../storage/storage.fs'
import { resolveStorageRoot } from '../storage/storage.paths'
import {
    MAX_WORKSPACES_FILE_BYTES,
    WORKSPACES_FILE_KEY,
    WORKSPACES_QUARANTINE_DIR_KEY,
    WORKSPACES_SCHEMA_VERSION
} from './workspace.constants'

/** Một workspace gần đây lưu trên đĩa (có đường dẫn thật, chỉ dùng ở Main). */
export interface StoredRecentWorkspace {
    id: string
    path: string
    name: string
    displayPath: string
    lastOpenedAt: string
}

/** Dữ liệu đã đọc từ `workspaces.json`. */
export interface WorkspaceRecentsState {
    currentId: string | null
    items: StoredRecentWorkspace[]
}

/** Kết quả nạp file workspace gần đây. */
export interface WorkspaceRecentsLoad extends WorkspaceRecentsState {
    /** File thuộc phiên bản mới hơn: không ghi đè. */
    readOnly: boolean
}

/** Hợp đồng lưu workspace gần đây. */
export interface WorkspaceRecentsStore {
    load(): Promise<WorkspaceRecentsLoad>
    save(state: WorkspaceRecentsState): Promise<boolean>
}

/** Tùy chọn tạo kho. */
export interface WorkspaceRecentsOptions {
    userDataDir: string
    fs?: StorageFs
    logger?: Logger
    now?: () => number
    createId?: () => string
}

const storedRecentSchema = z.strictObject({
    id: z.string().uuid(),
    path: z.string().min(1).max(4_096),
    name: z.string().min(1).max(200),
    displayPath: z.string().max(140),
    lastOpenedAt: z.string().max(64)
})

const storedWorkspacesSchema = z.strictObject({
    schemaVersion: z.literal(WORKSPACES_SCHEMA_VERSION),
    currentId: z.string().uuid().nullable(),
    items: z.array(storedRecentSchema).max(50)
})

/** Khóa quarantine duy nhất cho file workspace hỏng. */
function quarantineKey(now: number, createId: () => string): string {
    const stamp = new Date(now).toISOString().replace(/[:.]/g, '-')
    const suffix =
        createId()
            .replace(/[^a-z0-9]/gi, '')
            .slice(0, 8) || '00000000'
    return `${WORKSPACES_QUARANTINE_DIR_KEY}/workspaces.${stamp}.${suffix}.json`
}

/** Đọc schemaVersion thô trước khi validate để phân biệt file mới hơn với file hỏng. */
function rawSchemaVersion(value: unknown): number | null {
    if (typeof value !== 'object' || value === null) return null
    const version = (value as { schemaVersion?: unknown }).schemaVersion
    return typeof version === 'number' && Number.isInteger(version) ? version : null
}

/**
 * createWorkspaceRecentsStore
 *
 * Chức năng chính: tạo kho `workspaces.json` với atomic write + quarantine + read-only cho bản
 * mới hơn.
 */
export function createWorkspaceRecentsStore(
    options: WorkspaceRecentsOptions
): WorkspaceRecentsStore {
    const logger = options.logger ?? createLogger()
    const now = options.now ?? Date.now
    const createId = options.createId ?? randomUUID

    let store: JsonFileStore
    if (options.fs) {
        store = createJsonFileStore({
            rootDir: resolveStorageRoot(options.userDataDir),
            fs: options.fs,
            logger,
            now
        })
    } else {
        store = createJsonFileStore({
            rootDir: resolveStorageRoot(options.userDataDir),
            logger,
            now
        })
    }

    async function quarantine(): Promise<void> {
        const target = quarantineKey(now(), createId)
        const moved = await store.moveFile(WORKSPACES_FILE_KEY, target)
        if (!moved) logger.warn('workspace', 'recents_quarantine_failed')
    }

    const empty = (readOnly: boolean): WorkspaceRecentsLoad => ({
        currentId: null,
        items: [],
        readOnly
    })

    return {
        async load(): Promise<WorkspaceRecentsLoad> {
            const read = await store.readJson(WORKSPACES_FILE_KEY, MAX_WORKSPACES_FILE_BYTES)
            if (read.status === 'missing') return empty(false)

            if (read.status === 'failed') {
                await quarantine()
                logger.warn('workspace', 'recents_quarantined', { reason: read.reason })
                return empty(false)
            }

            const version = rawSchemaVersion(read.value)
            if (version !== null && version > WORKSPACES_SCHEMA_VERSION) {
                logger.warn('workspace', 'recents_newer_version_readonly', { version })
                return empty(true)
            }

            const parsed = storedWorkspacesSchema.safeParse(read.value)
            if (!parsed.success) {
                await quarantine()
                logger.warn('workspace', 'recents_quarantined', { reason: 'SCHEMA_INVALID' })
                return empty(false)
            }

            const items = parsed.data.items.slice(-50)
            const currentId =
                parsed.data.currentId !== null &&
                items.some((item) => item.id === parsed.data.currentId)
                    ? parsed.data.currentId
                    : null
            return { currentId, items, readOnly: false }
        },

        async save(state: WorkspaceRecentsState): Promise<boolean> {
            const parsed = storedWorkspacesSchema.safeParse({
                schemaVersion: WORKSPACES_SCHEMA_VERSION,
                currentId: state.currentId,
                items: state.items
            })
            if (!parsed.success) return false

            const result = await store.writeJson(
                WORKSPACES_FILE_KEY,
                parsed.data,
                MAX_WORKSPACES_FILE_BYTES
            )
            return result.ok
        }
    }
}

/** Chỉ dùng cho test/đường dẫn: trả thư mục dữ liệu chứa workspace gần đây. */
export function workspaceRecentsDataDir(userDataDir: string): string {
    return resolveStorageRoot(userDataDir)
}
