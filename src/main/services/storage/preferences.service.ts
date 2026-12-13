import { STORAGE_LIMITS } from '../../../renderer/src/shared/constants/storage.constants'
import type { Result } from '../../../renderer/src/shared/types/result'
import { fail, ok } from '../../../renderer/src/shared/utils/result'
import {
    createDefaultPreferences,
    preferencesDataSchema,
    preferencesPatchSchema,
    PREFERENCES_SCHEMA_VERSION,
    type PreferencesData,
    type PreferencesPatch
} from '../../../renderer/src/shared/validators/preferences.schema'
import {
    INVALID_INPUT_MESSAGE,
    PREFERENCES_FILE_KEY,
    STORAGE_READ_ONLY_MESSAGE,
    STORAGE_WRITE_FAILED_MESSAGE
} from './storage.constants'
import {
    createStorageRuntimeContext,
    type StorageRuntimeContext,
    type StorageRuntimeContextOptions
} from './storage.recovery'

/**
 * Service preferences của Main.
 *
 * Trách nhiệm:
 * - Giữ bản preferences đã validate trong bộ nhớ (nguồn sự thật khi đĩa lỗi).
 * - Ghi xuống `preferences.json` theo debounce ngắn có trần chờ; `update` chờ tới khi lần ghi bao
 *   gồm thay đổi của nó hoàn tất để Renderer biết được thành công/thất bại thật.
 * - Từ chối ghi khi file thuộc phiên bản mới hơn (`STORAGE_READ_ONLY`).
 */

/** Hợp đồng service preferences. */
export interface PreferencesService {
    /** Nạp preferences đã phục hồi lúc khởi động (gọi một lần). */
    initialize(preferences: PreferencesData): void
    /** Bản preferences hiện tại (không thể sửa từ ngoài). */
    get(): PreferencesData
    /** Cập nhật một phần; trả bản đầy đủ mới hoặc lỗi đã chuẩn hóa. */
    update(patch: PreferencesPatch): Promise<Result<PreferencesData>>
    /** Ghi hết phần đang chờ (dùng khi thoát app). */
    flushAll(): Promise<void>
}

/** Tắt unref cho timer nếu môi trường hỗ trợ. */
function unrefTimer(timer: ReturnType<typeof setTimeout>): void {
    const candidate = timer as unknown as { unref?: () => void }
    if (typeof candidate.unref === 'function') candidate.unref()
}

/**
 * createPreferencesService
 *
 * Chức năng chính: tạo service preferences với thời gian debounce inject được.
 *
 * @param options Phụ thuộc tầng lưu trữ và các mốc thời gian ghi.
 * @returns Service preferences dùng cho IPC và lifecycle flush.
 *
 * @example
 * ```ts
 * const service = createPreferencesService(context)
 * service.initialize(startup.preferences)
 * await service.update({ theme: 'navy' })
 * ```
 */
export function createPreferencesService(
    options: StorageRuntimeContextOptions & {
        /** Ghi đè debounce ghi preferences (ms). */
        debounceMs?: number
        /** Ghi đè trần chờ ghi preferences (ms). */
        maxWaitMs?: number
    }
): PreferencesService {
    const context: StorageRuntimeContext = createStorageRuntimeContext(options)
    const { store, status, logger, now } = context
    const {
        debounceMs = STORAGE_LIMITS.preferencesWriteDebounceMs,
        maxWaitMs = STORAGE_LIMITS.preferencesWriteMaxWaitMs
    } = options

    let current: PreferencesData = createDefaultPreferences()
    let dirty = false
    let lastWriteFailed = false
    let timer: ReturnType<typeof setTimeout> | null = null
    let firstScheduledAt: number | null = null
    let writing: Promise<void> | null = null
    let idleWaiters: Array<() => void> = []

    /** Ghi MỘT lần bản hiện tại xuống đĩa. */
    async function writeOnce(): Promise<void> {
        if (status.isReadOnly(PREFERENCES_FILE_KEY)) {
            lastWriteFailed = true
            logger.warn('preferences', 'write_skipped_read_only')
            return
        }

        const written = await store.writeJson(
            PREFERENCES_FILE_KEY,
            { schemaVersion: PREFERENCES_SCHEMA_VERSION, ...current },
            STORAGE_LIMITS.maxPreferencesFileBytes
        )

        if (written.ok) {
            lastWriteFailed = false
            return
        }

        lastWriteFailed = true
        logger.error('preferences', 'write_failed', { reason: written.reason })
    }

    /** Báo cho mọi lời gọi đang chờ biết hàng đợi đã rỗng. */
    function notifyIdle(): void {
        const waiters = idleWaiters
        idleWaiters = []
        for (const resolve of waiters) resolve()
    }

    /** Bơm hết các thay đổi đang chờ; không chạy song song hai lần ghi. */
    async function drain(): Promise<void> {
        if (writing) {
            await writing
            return
        }

        writing = (async () => {
            while (dirty) {
                dirty = false
                firstScheduledAt = null
                try {
                    await writeOnce()
                } catch {
                    // Không để một lỗi bất ngờ làm treo lời gọi `update` đang chờ.
                    lastWriteFailed = true
                    logger.error('preferences', 'write_threw')
                }
            }
        })()

        try {
            await writing
        } finally {
            writing = null
            // Chỉ báo rảnh khi thật sự không còn thay đổi chờ; thay đổi đến trong lúc ghi sẽ có
            // timer riêng và được xử lý ở vòng kế tiếp.
            if (!dirty) notifyIdle()
        }
    }

    /** Hẹn ghi sau debounce, có trần chờ để thay đổi liên tục vẫn xuống đĩa. */
    function scheduleWrite(): void {
        dirty = true

        const currentTime = now()
        if (firstScheduledAt === null) firstScheduledAt = currentTime

        const remainingMaxWait = Math.max(0, maxWaitMs - (currentTime - firstScheduledAt))
        const wait = Math.max(0, Math.min(debounceMs, remainingMaxWait))

        clearTimer()
        timer = setTimeout(() => {
            timer = null
            void drain()
        }, wait)
        unrefTimer(timer)
    }

    function clearTimer(): void {
        if (timer !== null) {
            clearTimeout(timer)
            timer = null
        }
    }

    /** Chờ tới khi không còn thay đổi nào đang chờ. */
    function whenIdle(): Promise<void> {
        if (!dirty && !writing && timer === null) return Promise.resolve()
        return new Promise<void>((resolve) => idleWaiters.push(resolve))
    }

    function snapshot(): PreferencesData {
        return {
            generationSettings: { ...current.generationSettings },
            theme: current.theme
        }
    }

    return {
        initialize: (preferences) => {
            clearTimer()
            current = {
                generationSettings: { ...preferences.generationSettings },
                theme: preferences.theme
            }
            dirty = false
            lastWriteFailed = false
        },

        get: snapshot,

        update: async (patch) => {
            const parsedPatch = preferencesPatchSchema.safeParse(patch)
            if (!parsedPatch.success) return fail('INVALID_INPUT', INVALID_INPUT_MESSAGE)

            if (status.isReadOnly(PREFERENCES_FILE_KEY)) {
                return fail('STORAGE_READ_ONLY', STORAGE_READ_ONLY_MESSAGE)
            }

            const candidate: PreferencesData = {
                generationSettings:
                    parsedPatch.data.generationSettings ?? current.generationSettings,
                theme: parsedPatch.data.theme ?? current.theme
            }

            // Validate lại TOÀN BỘ bằng đúng schema của F2 (khoảng giá trị) trước khi chạm đĩa.
            const validated = preferencesDataSchema.safeParse(candidate)
            if (!validated.success) return fail('INVALID_INPUT', INVALID_INPUT_MESSAGE)

            if (JSON.stringify(validated.data) === JSON.stringify(current)) {
                // Không có thay đổi thật: không ghi đĩa.
                return ok(snapshot())
            }

            current = {
                generationSettings: { ...validated.data.generationSettings },
                theme: validated.data.theme
            }
            lastWriteFailed = false
            scheduleWrite()

            await whenIdle()

            if (lastWriteFailed) {
                return fail('STORAGE_WRITE_FAILED', STORAGE_WRITE_FAILED_MESSAGE)
            }

            return ok(snapshot())
        },

        flushAll: async () => {
            clearTimer()
            await drain()
            await store.flush()
        }
    }
}
