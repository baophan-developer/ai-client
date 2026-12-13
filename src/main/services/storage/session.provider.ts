import { createSessionService, type SessionService } from './session.service'
import { getStorageRuntime } from './storage.provider'

/**
 * Singleton của service session ở Main.
 *
 * Tạo muộn để chắc chắn runtime lưu trữ (F4) đã được khởi tạo và repository đã có index.
 */

/** Instance dùng chung cho cả app. */
let instance: SessionService | null = null

/**
 * getSessionService
 *
 * Chức năng chính: trả về service session đã nối với repository F4 và trạng thái chỉ đọc của kho.
 *
 * @returns Service session dùng cho IPC và F6.
 *
 * @example
 * ```ts
 * await getSessionService().create()
 * ```
 */
export function getSessionService(): SessionService {
    if (!instance) {
        const runtime = getStorageRuntime()
        instance = createSessionService({
            repository: runtime.repository,
            isStorageReadOnly: () => runtime.status.snapshot().readOnly
        })
    }

    return instance
}

/**
 * resetSessionServiceForTests
 *
 * Chức năng chính: bỏ singleton để test tạo service mới. Chỉ dùng trong test.
 */
export function resetSessionServiceForTests(): void {
    instance = null
}
