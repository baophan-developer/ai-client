/**
 * Kết quả/lỗi dùng chung cho mọi ranh giới async của app: Main → Preload → Renderer.
 *
 * Nguồn duy nhất của `Result<T>`, không layer nào tự định nghĩa lại. Lỗi trả qua IPC luôn là
 * object thuần (code + message an toàn để hiển thị), không bao giờ là `Error` hay stack trace.
 */

/**
 * Mã lỗi ổn định. Renderer dựa vào `code`, không bao giờ parse `message`.
 *
 * - `INVALID_INPUT`: payload IPC sai, hoặc vi phạm schema Zod.
 * - `SECURE_STORAGE_UNAVAILABLE`: OS không cung cấp kho mã hóa an toàn → từ chối lưu key.
 * - `STORAGE_FAILURE`: đọc/ghi file credential thất bại, hoặc file hỏng/không giải mã được.
 * - `NOT_CONFIGURED`: chưa có API Key nào được lưu.
 * - `UNKNOWN`: lỗi ngoài dự kiến, đã được che chi tiết nội bộ.
 */
export type AppErrorCode =
    | 'INVALID_INPUT'
    | 'SECURE_STORAGE_UNAVAILABLE'
    | 'STORAGE_FAILURE'
    | 'NOT_CONFIGURED'
    | 'UNKNOWN'

/** Lỗi cấu trúc trả qua IPC. `message` an toàn để hiển thị, cam kết không chứa secret. */
export type AppError = {
    /** Mã lỗi ổn định để Renderer xử lý theo nhánh. */
    code: AppErrorCode
    /** Thông báo tiếng Việt, đã khử mọi dữ liệu nhạy cảm. */
    message: string
}

/** Kết quả có thể thành công (kèm `data`) hoặc thất bại (kèm `error`). */
export type Result<T> = { ok: true; data: T } | { ok: false; error: AppError }
