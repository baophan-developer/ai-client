import { app } from 'electron'
import { STORAGE_LIMITS } from '../../../renderer/src/shared/constants/storage.constants'
import { createDefaultPreferences } from '../../../renderer/src/shared/validators/preferences.schema'
import { logger as sharedLogger, type Logger } from '../logger/logger.service'
import { createChatRepository, type ChatRepository } from './chat.repository'
import { createJsonFileStore } from './json.file-store'
import { createPreferencesService, type PreferencesService } from './preferences.service'
import { errorCodeOf } from './storage.errors'
import { flushWithTimeout, type FlushOutcome } from './storage.lifecycle'
import { resolveStorageRoot } from './storage.paths'
import {
    createStorageRuntimeContext,
    runStorageStartup,
    type StorageRuntimeContext
} from './storage.recovery'
import { createStorageStatusTracker, type StorageStatusTracker } from './storage.status'

/**
 * Lắp ráp (wiring) tầng lưu trữ cho Main.
 *
 * `createStorageRuntime` không import `electron` nên test được với thư mục tạm; `getStorageRuntime`
 * là singleton dùng `app.getPath('userData')`.
 */

/** Runtime lưu trữ dùng chung của app. */
export interface StorageRuntime {
    /** Repository chat (F5/F6 dùng). */
    readonly repository: ChatRepository
    /** Service preferences (IPC dùng). */
    readonly preferences: PreferencesService
    /** Trạng thái/thông báo lưu trữ (IPC dùng). */
    readonly status: StorageStatusTracker
    /** Đã chạy xong phục hồi lúc khởi động hay chưa. */
    isInitialized(): boolean
    /**
     * Index có được dựng lại từ các file session ở lần khởi động này không.
     *
     * Hook tối thiểu để F5 phát sự kiện `reloaded`; F4 không có kênh thông báo lúc chạy.
     */
    wasIndexRebuiltAtStartup(): boolean
    /** Chạy phục hồi; an toàn khi gọi nhiều lần, không bao giờ ném lỗi. */
    initialize(): Promise<void>
    /** Ghi hết dữ liệu đang chờ. */
    flushAll(): Promise<void>
}

/**
 * createStorageRuntime
 *
 * Chức năng chính: tạo runtime lưu trữ cho một thư mục `userData` cụ thể.
 *
 * @param userDataDir Thư mục `userData` (test truyền thư mục tạm).
 * @param injectedLogger Logger để test bắt được log.
 * @returns Runtime chưa khởi tạo (gọi `initialize()`).
 *
 * @example
 * ```ts
 * const runtime = createStorageRuntime(tempDir)
 * await runtime.initialize()
 * ```
 */
export function createStorageRuntime(
    userDataDir: string,
    injectedLogger: Logger = sharedLogger
): StorageRuntime {
    const rootDir = resolveStorageRoot(userDataDir)
    const status = createStorageStatusTracker()

    const store = createJsonFileStore({
        rootDir,
        logger: injectedLogger,
        onWriteFailure: (reason, key) => status.markWriteFailure(reason, key),
        onWriteSuccess: (key) => status.markWriteSuccess(key)
    })

    const context: StorageRuntimeContext = createStorageRuntimeContext({
        store,
        status,
        logger: injectedLogger
    })

    const repository = createChatRepository({ store, status, logger: injectedLogger })
    const preferences = createPreferencesService({ store, status, logger: injectedLogger })

    let initialized = false
    let indexRebuiltAtStartup = false

    async function initialize(): Promise<void> {
        if (initialized) return

        try {
            const startup = await runStorageStartup(context)
            repository.initialize({ sessions: startup.sessions })
            preferences.initialize(startup.preferences)
            indexRebuiltAtStartup = startup.indexRebuilt
            injectedLogger.info('storage', 'initialized', {
                sessions: startup.sessions.length,
                rebuilt: startup.indexRebuilt
            })
        } catch (error: unknown) {
            // Khởi động KHÔNG BAO GIỜ được crash vì lưu trữ: dùng trạng thái an toàn tối thiểu.
            injectedLogger.error('storage', 'initialize_failed', { code: errorCodeOf(error) })
            repository.initialize({ sessions: [] })
            preferences.initialize(createDefaultPreferences())
            status.markWriteFailure('UNKNOWN', 'storage.initialize')
            indexRebuiltAtStartup = false
        }

        initialized = true
    }

    async function flushAll(): Promise<void> {
        await repository.flushAll()
        await preferences.flushAll()
        await store.flush()
    }

    return {
        repository,
        preferences,
        status,
        isInitialized: () => initialized,
        wasIndexRebuiltAtStartup: () => indexRebuiltAtStartup,
        initialize,
        flushAll
    }
}

/** Instance dùng chung; tạo muộn để `app.getPath` chắc chắn đã sẵn sàng. */
let runtime: StorageRuntime | null = null

/**
 * getStorageRuntime
 *
 * Chức năng chính: trả về runtime lưu trữ của app (singleton), tạo khi gọi lần đầu.
 *
 * @returns Runtime dùng chung.
 */
export function getStorageRuntime(): StorageRuntime {
    if (!runtime) runtime = createStorageRuntime(app.getPath('userData'))
    return runtime
}

/**
 * initializeStorage
 *
 * Chức năng chính: chạy phục hồi lưu trữ một lần khi app ready.
 *
 * @returns Promise hoàn tất khi đã sẵn sàng (hoặc đã quy về trạng thái an toàn).
 */
export async function initializeStorage(): Promise<void> {
    await getStorageRuntime().initialize()
}

/**
 * flushStorage
 *
 * Chức năng chính: ghi hết dữ liệu đang chờ trước khi thoát, có trần thời gian.
 *
 * @returns Kết quả flush (`flushed`/`timeout`/`failed`), không bao giờ ném lỗi.
 */
export async function flushStorage(): Promise<FlushOutcome> {
    const current = runtime
    if (!current) return 'flushed'

    return flushWithTimeout(() => current.flushAll(), STORAGE_LIMITS.shutdownFlushTimeoutMs)
}

/**
 * resetStorageRuntimeForTests
 *
 * Chức năng chính: bỏ singleton để test có thể tạo runtime mới với thư mục khác.
 *
 * Chỉ dùng trong test; không được gọi ở production.
 */
export function resetStorageRuntimeForTests(): void {
    runtime = null
}
