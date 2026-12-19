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
 * - `STORAGE_READ_FAILED`: không đọc được dữ liệu chat/preferences trên đĩa (F4).
 * - `STORAGE_WRITE_FAILED`: không ghi được dữ liệu xuống đĩa (đầy đĩa, thiếu quyền...). Dữ liệu
 *   trong bộ nhớ vẫn là bản chuẩn cho tới khi ghi được (F4).
 * - `STORAGE_READ_ONLY`: dữ liệu thuộc phiên bản mới hơn nên bị khóa ghi để không làm mất dữ liệu
 *   của bản mới (F4).
 * - `STORAGE_NOT_FOUND`: không có session/tin nhắn tương ứng (F4).
 * - `STORAGE_LIMIT_EXCEEDED`: vượt giới hạn kích thước/số lượng đã định (F4).
 * - `SESSION_NOT_FOUND`: không tìm thấy session theo id (F5).
 * - `SESSION_LIMIT_REACHED`: đã chạm số session tối đa (F5).
 * - `INVALID_TITLE`: tiêu đề session rỗng/quá dài/sai kiểu sau khi làm sạch (F5).
 * - `SESSION_BUSY`: session đang có một luồng trả lời chạy; không thể gửi/thử lại (F6).
 * - `NOTHING_TO_RETRY`: tin nhắn cuối không phải câu trả lời lỗi/đã dừng nên không thể thử lại (F6).
 * - `NOT_CONFIGURED`: chưa có API Key nào được lưu.
 * - `AUTH_FAILED`: NVIDIA từ chối key (HTTP 401).
 * - `FORBIDDEN`: key hợp lệ nhưng không có quyền gọi model (HTTP 403).
 * - `QUOTA_EXCEEDED`: tài khoản hết hạn mức/credits (HTTP 402).
 * - `RATE_LIMITED`: chạm giới hạn số yêu cầu của NVIDIA (HTTP 429). KHÔNG phải key sai.
 * - `MODEL_NOT_FOUND`: model cố định không còn tồn tại hoặc không truy cập được (HTTP 404).
 * - `BAD_REQUEST`: NVIDIA từ chối payload (HTTP 400/422 và các 4xx khác).
 * - `SERVER_ERROR`: NVIDIA trả lỗi 5xx.
 * - `NETWORK_ERROR`: không kết nối được tới NVIDIA (DNS, offline, kết nối bị đóng).
 * - `TIMEOUT`: quá thời gian chờ phản hồi.
 * - `RESPONSE_PARSE_ERROR`: phản hồi không đọc được hoặc không có nội dung dùng được.
 * - `TOO_MANY_STREAMS`: đã chạm giới hạn số luồng chat streaming đang chạy (F3).
 * - `INVALID_URL`: URL do nội dung model sinh ra không parse được hoặc quá dài (F7, D4).
 * - `URL_SCHEME_NOT_ALLOWED`: URL không thuộc scheme được phép (`http`/`https`/`mailto`) (F7, D4).
 * - `EXTERNAL_OPEN_FAILED`: không mở được liên kết bằng trình duyệt mặc định (F7, D4).
 * - `WORKSPACE_NOT_SELECTED`: chưa có thư mục làm việc nào được mở (F9).
 * - `WORKSPACE_INVALID`: thư mục được chọn không đáp ứng quy tắc an toàn (F9).
 * - `WORKSPACE_UNAVAILABLE`: thư mục làm việc đang mở đã bị xóa/ngắt kết nối (F9).
 * - `WORKSPACE_CHANGED`: yêu cầu thuộc về một workspace cũ/token không còn hiệu lực (F9).
 * - `PATH_INVALID`: đường dẫn tương đối vi phạm quy tắc đầu vào (F9).
 * - `PATH_OUTSIDE_WORKSPACE`: đường dẫn (hoặc liên kết) thoát ra ngoài workspace (F9).
 * - `PATH_DENIED`: đường dẫn bị danh sách cấm chặn (`.git`, `userData`...) (F9).
 * - `PATH_NOT_FOUND`: không tìm thấy đường dẫn trong workspace (F9).
 * - `NOT_A_FILE`: đường dẫn không phải file thường (F9).
 * - `NOT_A_DIRECTORY`: đường dẫn không phải thư mục (F9).
 * - `READ_FAILED`: không đọc được nội dung file (F9).
 * - `PERMISSION_DENIED`: hệ điều hành từ chối truy cập (F9).
 * - `ATTACHMENT_BLOCKED_SENSITIVE`: tệp/dải dòng bị chặn theo chính sách tệp nhạy cảm hoặc chứa khóa riêng PEM (F10).
 * - `ATTACHMENT_BINARY`: tệp nhị phân không thể đính kèm (F10).
 * - `ATTACHMENT_UNSUPPORTED_ENCODING`: mã hóa tệp không được hỗ trợ (F10).
 * - `ATTACHMENT_TOO_LARGE`: tệp/dải dòng vượt ngân sách kích thước (F10).
 * - `ATTACHMENT_LIMIT_REACHED`: đã đạt giới hạn số lượng/kích thước tệp đính kèm (F10).
 * - `ATTACHMENT_DUPLICATE`: cùng tệp + dải dòng đã được đính kèm (F10).
 * - `ATTACHMENT_RANGE_INVALID`: dải dòng không hợp lệ (F10).
 * - `ATTACHMENT_NOT_FOUND`: id tệp đính kèm không tồn tại/không thuộc cửa sổ này (F10).
 * - `ATTACHMENT_SNAPSHOT_UNAVAILABLE`: ảnh chụp nội dung để thử lại không còn trong bộ nhớ (F10).
 * - `CONSENT_DECLINED`: người dùng hủy ở hộp thoại đồng ý gửi nội dung tệp (F10).
 * - `CONTEXT_TOO_LARGE`: nội dung gửi đi (kèm tệp đính kèm) vượt giới hạn ngữ cảnh (F10).
 * - `UNKNOWN`: lỗi ngoài dự kiến, đã được che chi tiết nội bộ.
 */
export type AppErrorCode =
    | 'INVALID_INPUT'
    | 'SECURE_STORAGE_UNAVAILABLE'
    | 'STORAGE_FAILURE'
    | 'STORAGE_READ_FAILED'
    | 'STORAGE_WRITE_FAILED'
    | 'STORAGE_READ_ONLY'
    | 'STORAGE_NOT_FOUND'
    | 'STORAGE_LIMIT_EXCEEDED'
    | 'SESSION_NOT_FOUND'
    | 'SESSION_LIMIT_REACHED'
    | 'INVALID_TITLE'
    | 'SESSION_BUSY'
    | 'NOTHING_TO_RETRY'
    | 'NOT_CONFIGURED'
    | 'AUTH_FAILED'
    | 'FORBIDDEN'
    | 'QUOTA_EXCEEDED'
    | 'RATE_LIMITED'
    | 'MODEL_NOT_FOUND'
    | 'BAD_REQUEST'
    | 'SERVER_ERROR'
    | 'NETWORK_ERROR'
    | 'TIMEOUT'
    | 'RESPONSE_PARSE_ERROR'
    | 'TOO_MANY_STREAMS'
    | 'INVALID_URL'
    | 'URL_SCHEME_NOT_ALLOWED'
    | 'EXTERNAL_OPEN_FAILED'
    | 'WORKSPACE_NOT_SELECTED'
    | 'WORKSPACE_INVALID'
    | 'WORKSPACE_UNAVAILABLE'
    | 'WORKSPACE_CHANGED'
    | 'PATH_INVALID'
    | 'PATH_OUTSIDE_WORKSPACE'
    | 'PATH_DENIED'
    | 'PATH_NOT_FOUND'
    | 'NOT_A_FILE'
    | 'NOT_A_DIRECTORY'
    | 'READ_FAILED'
    | 'PERMISSION_DENIED'
    | 'ATTACHMENT_BLOCKED_SENSITIVE'
    | 'ATTACHMENT_BINARY'
    | 'ATTACHMENT_UNSUPPORTED_ENCODING'
    | 'ATTACHMENT_TOO_LARGE'
    | 'ATTACHMENT_LIMIT_REACHED'
    | 'ATTACHMENT_DUPLICATE'
    | 'ATTACHMENT_RANGE_INVALID'
    | 'ATTACHMENT_NOT_FOUND'
    | 'ATTACHMENT_SNAPSHOT_UNAVAILABLE'
    | 'CONSENT_DECLINED'
    | 'CONTEXT_TOO_LARGE'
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
