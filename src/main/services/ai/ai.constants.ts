/**
 * Câu chữ tiếng Việt của miền AI ở Main.
 *
 * Mọi message ở đây đều do app viết sẵn và KHÔNG chứa dữ liệu nhạy cảm: chúng được trả về Renderer
 * qua `Result.error.message` và có thể hiển thị thẳng cho người dùng. Không bao giờ dùng văn bản
 * của server, nội dung tin nhắn hay header `Authorization` trong message.
 */

/** Yêu cầu IPC sai (payload sai hoặc sai nguồn gửi). */
export const INVALID_REQUEST_MESSAGE = 'Yêu cầu không hợp lệ.'

/** Payload `chat:send` không qua được validate. */
export const INVALID_INPUT_MESSAGE = 'Yêu cầu gửi tin nhắn không hợp lệ.'

/** Lỗi ngoài dự kiến; chi tiết nội bộ chỉ ghi log đã khử secret. */
export const UNEXPECTED_ERROR_MESSAGE = 'Đã xảy ra lỗi không mong muốn. Vui lòng thử lại.'

/** HTTP 401 — key sai, bị thu hồi hoặc không được NVIDIA chấp nhận. */
export const AUTH_FAILED_MESSAGE =
    'NVIDIA API Key không hợp lệ hoặc đã bị thu hồi. Kiểm tra lại key trong Cài đặt.'

/** HTTP 403 — key đúng nhưng không có quyền gọi model. */
export const FORBIDDEN_MESSAGE =
    'API Key không có quyền gọi model này. Kiểm tra quyền của key trong NVIDIA console.'

/** HTTP 402 — hết hạn mức/credits. */
export const QUOTA_EXCEEDED_MESSAGE =
    'Tài khoản NVIDIA đã hết hạn mức sử dụng. Kiểm tra hạn mức rồi thử lại.'

/** HTTP 429 — chạm giới hạn số yêu cầu. Không phải key sai nên message phải nói đúng như vậy. */
export const RATE_LIMITED_MESSAGE =
    'Đã chạm giới hạn số yêu cầu của NVIDIA API. Chờ một lát rồi thử lại.'

/** HTTP 404 — model cố định không còn tồn tại hoặc không truy cập được. */
export const MODEL_NOT_FOUND_MESSAGE =
    'Không tìm thấy model trên NVIDIA API. Ứng dụng chỉ hỗ trợ model đã cấu hình sẵn.'

/** HTTP 400/422 và các 4xx khác — payload bị từ chối. */
export const BAD_REQUEST_MESSAGE =
    'NVIDIA API từ chối yêu cầu. Kiểm tra lại thiết lập sinh nội dung rồi thử lại.'

/** HTTP 5xx. */
export const SERVER_ERROR_MESSAGE = 'Máy chủ NVIDIA API đang lỗi. Vui lòng thử lại sau ít phút.'

/** Không kết nối được (offline, DNS, kết nối bị đóng). */
export const NETWORK_ERROR_MESSAGE = 'Không kết nối được NVIDIA API. Kiểm tra mạng rồi thử lại.'

/** Quá thời gian chờ phản hồi. */
export const TIMEOUT_MESSAGE =
    'NVIDIA API phản hồi quá lâu nên yêu cầu đã dừng. Thử lại hoặc giảm Max tokens.'

/** Phản hồi không đọc được hoặc không có nội dung dùng được. */
export const RESPONSE_PARSE_ERROR_MESSAGE =
    'Không đọc được phản hồi của NVIDIA API. Vui lòng thử lại.'

/** Lỗi không xếp được vào nhóm nào ở trên. */
export const UNKNOWN_API_ERROR_MESSAGE =
    'Đã xảy ra lỗi không mong muốn khi gọi NVIDIA API. Vui lòng thử lại.'

/** Đã chạm giới hạn số luồng chat streaming chạy đồng thời của app (F3). */
export const TOO_MANY_STREAMS_MESSAGE =
    'Đang có quá nhiều câu trả lời cùng lúc. Chờ một câu trả lời kết thúc rồi thử lại.'
