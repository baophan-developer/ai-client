/**
 * Hằng số và thông báo của miền credential ở Main.
 *
 * Mọi message ở đây đã được viết sẵn và không chứa dữ liệu nhạy cảm: chúng được trả về Renderer
 * qua `Result.error.message` nên phải an toàn để hiển thị.
 */

/** Tên file lưu credential đã mã hóa, nằm trong `app.getPath('userData')`. */
export const CREDENTIAL_FILE_NAME = 'credentials.bin'

/** Hậu tố file tạm dùng cho ghi atomic (ghi tạm rồi rename). */
export const CREDENTIAL_TEMP_SUFFIX = '.tmp'

/** Quyền file chỉ chủ sở hữu đọc/ghi (chỉ có hiệu lực thật trên macOS/Linux). */
export const CREDENTIAL_FILE_MODE = 0o600

/** Quyền thư mục chứa credential (chỉ có hiệu lực thật trên macOS/Linux). */
export const CREDENTIAL_DIR_MODE = 0o700

/** Payload/khóa không qua được validate. */
export const INVALID_INPUT_MESSAGE = 'API Key không hợp lệ.'

/** OS không có kho mã hóa an toàn → từ chối lưu, tuyệt đối không fallback plaintext. */
export const SECURE_STORAGE_UNAVAILABLE_MESSAGE =
    'Hệ thống không cung cấp kho lưu trữ mã hóa an toàn nên API Key không được lưu.'

/** Lỗi đọc/ghi file credential, hoặc file hỏng/không giải mã được. */
export const STORAGE_FAILURE_MESSAGE = 'Không đọc hoặc ghi được API Key đã lưu. Vui lòng thử lại.'

/** Chưa có API Key nào được lưu (dùng cho getter nội bộ của Main). */
export const NOT_CONFIGURED_MESSAGE = 'Chưa cấu hình NVIDIA API Key.'

/** Yêu cầu IPC sai (payload sai hoặc sai nguồn gửi) — không tiết lộ chi tiết. */
export const INVALID_REQUEST_MESSAGE = 'Yêu cầu không hợp lệ.'

/** Lỗi ngoài dự kiến; chi tiết nội bộ chỉ ghi log đã khử secret. */
export const UNEXPECTED_ERROR_MESSAGE = 'Đã xảy ra lỗi không mong muốn. Vui lòng thử lại.'
