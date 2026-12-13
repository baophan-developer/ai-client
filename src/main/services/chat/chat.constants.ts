import {
    MAX_CHAT_MESSAGE_LENGTH,
    MAX_CHAT_TOTAL_LENGTH
} from '../../../renderer/src/shared/constants/chat.constants'

/**
 * Câu chữ và thời gian của tầng orchestration chat (F6).
 *
 * Chỉ chứa message do app viết sẵn (an toàn để hiển thị) và các giới hạn thời gian; không bao giờ
 * chứa văn bản của người dùng, của model hay lỗi thô.
 */

/** Chờ tối đa để một luồng kết thúc sau khi yêu cầu hủy (ms). */
export const CHAT_ABORT_TIMEOUT_MS = 3_000

/** Chờ tối đa khi thoát app để hủy và ghi trạng thái `interrupted` cho mọi luồng (ms). */
export const CHAT_SHUTDOWN_TIMEOUT_MS = 3_000

/** Session đang có câu trả lời chạy. */
export const SESSION_BUSY_MESSAGE =
    'Session này đang tạo câu trả lời. Hãy dừng câu trả lời hiện tại trước khi gửi tiếp.'

/** Tin nhắn cuối không thể thử lại. */
export const NOTHING_TO_RETRY_MESSAGE = 'Không có câu trả lời lỗi hoặc đã dừng để thử lại.'

/** Văn bản rỗng sau khi chuẩn hóa. */
export const CHAT_EMPTY_TEXT_MESSAGE = 'Hãy nhập nội dung tin nhắn.'

/** Văn bản dài hơn giới hạn của F2. */
export const CHAT_TEXT_TOO_LONG_MESSAGE = `Mỗi tin nhắn tối đa ${MAX_CHAT_MESSAGE_LENGTH.toLocaleString('vi-VN')} ký tự.`

/** Lịch sử không thể gửi ngay cả khi đã bỏ bớt tin nhắn cũ. */
export const CHAT_HISTORY_TOO_LONG_MESSAGE = `Hội thoại quá dài để gửi (tối đa ${MAX_CHAT_TOTAL_LENGTH.toLocaleString('vi-VN')} ký tự). Hãy tạo session mới.`

/** Không tìm thấy session. */
export const CHAT_SESSION_NOT_FOUND_MESSAGE = 'Session này không còn tồn tại.'

/** Không thể ghi dữ liệu chat vì kho đang ở chế độ chỉ đọc. */
export const CHAT_READ_ONLY_MESSAGE = 'Dữ liệu đang ở chế độ chỉ đọc nên không thể gửi tin nhắn.'

/**
 * Kết quả ghi dữ liệu chat thất bại vì lần ghi trước hỏng (đầy đĩa/quyền).
 *
 * Khác `CHAT_READ_ONLY_MESSAGE`: trạng thái này có thể hết khi lần ghi sau thành công.
 */
export const CHAT_WRITE_FAILED_MESSAGE =
    'Không ghi được dữ liệu xuống đĩa. Thay đổi hiện chỉ nằm trong bộ nhớ.'

/** Session đã đạt giới hạn số tin nhắn của F4. */
export const CHAT_MESSAGE_LIMIT_MESSAGE =
    'Session đã đạt giới hạn số tin nhắn. Hãy tạo session mới để tiếp tục.'

/** Lỗi ngoài dự kiến trong lúc orchestration. */
export const CHAT_UNEXPECTED_ERROR_MESSAGE = 'Đã xảy ra lỗi không mong muốn. Vui lòng thử lại.'
