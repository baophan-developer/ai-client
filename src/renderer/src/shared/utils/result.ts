import type { AppErrorCode, Result } from '../types/result'

/**
 * ok
 *
 * Chức năng chính: tạo `Result` thành công, giúp service/handler không phải viết literal
 * `{ ok: true, data }` ở mọi nhánh return.
 *
 * @param data Dữ liệu trả về khi thành công.
 * @returns `Result<T>` ở trạng thái thành công.
 *
 * @example
 * ```ts
 * return ok(await service.getStatus())
 * ```
 */
export function ok<T>(data: T): Result<T> {
    return { ok: true, data }
}

/**
 * fail
 *
 * Chức năng chính: tạo `Result` thất bại với mã lỗi ổn định và message an toàn.
 *
 * `message` phải do mình viết sẵn và không được chứa secret hay chi tiết nội bộ.
 *
 * @param code Mã lỗi ổn định mà Renderer dùng để rẽ nhánh.
 * @param message Thông báo tiếng Việt an toàn để hiển thị cho người dùng.
 * @returns `Result<T>` ở trạng thái thất bại.
 *
 * @example
 * ```ts
 * return fail('SECURE_STORAGE_UNAVAILABLE', SECURE_STORAGE_UNAVAILABLE_MESSAGE)
 * ```
 */
export function fail<T>(code: AppErrorCode, message: string): Result<T> {
    return { ok: false, error: { code, message } }
}
