import type { Result } from '@/shared/types/result'
import type { StorageStatus } from '@/shared/types/storage'

/**
 * Cầu nối duy nhất từ Renderer tới Preload API cho trạng thái lưu trữ.
 *
 * Chỉ hai thao tác và chỉ nhận dữ liệu đã khử nhạy cảm: mã loại thông báo, cờ trạng thái.
 *
 * @example
 * ```ts
 * const result = await storageClient.getStatus()
 * ```
 */
export const storageClient = {
    /** Đọc trạng thái lưu trữ (không có đường dẫn file hay nội dung). */
    getStatus: (): Promise<Result<StorageStatus>> => window.api.storage.getStatus(),
    /** Bỏ các thông báo theo id. */
    dismissNotice: (notices: string[]): Promise<Result<void>> =>
        window.api.storage.dismissNotice(notices)
}
