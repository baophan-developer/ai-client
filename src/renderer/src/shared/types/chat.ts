import type { StoredMessage } from '../validators/session.schema'
import type { StreamEvent } from './stream'

/** Yêu cầu gửi một tin nhắn mới (Renderer không gửi lịch sử/role/settings). */
export interface ChatSubmitRequest {
    /** Id UUID của session đang mở. */
    sessionId: string
    /** Văn bản người dùng nhập (chưa làm sạch; Main chuẩn hóa lại). */
    text: string
    /**
     * Id các tệp đính kèm đã chuẩn bị trong Main (F10): UUID, không trùng, tối đa
     * `ATTACHMENT_LIMITS.maxAttachmentsPerMessage`. Renderer KHÔNG gửi nội dung/đường dẫn/đồng ý.
     */
    attachmentIds?: string[]
}

/** Yêu cầu hủy/thử lại trên một session. */
export interface ChatSessionRequest {
    /** Id UUID của session. */
    sessionId: string
}

/** Kết quả `chat:submit`. */
export interface ChatSubmitData {
    /** Tin nhắn người dùng đã lưu (status `complete`). */
    userMessage: StoredMessage
    /** Tin nhắn trả lời giữ chỗ (status `streaming`, nội dung rỗng). */
    assistantMessage: StoredMessage
    /** Id luồng do F3 cấp; dùng để đối chiếu sự kiện. */
    requestId: string
    /** `true` khi một phần hội thoại cũ bị bỏ để vừa giới hạn yêu cầu. */
    historyTruncated: boolean
}

/** Kết quả `chat:retry` (dùng lại đúng id tin nhắn trả lời cũ). */
export interface ChatRetryData {
    /** Tin nhắn trả lời đã được reset về `streaming`. */
    assistantMessage: StoredMessage
    /** Id luồng mới. */
    requestId: string
    /** `true` khi lịch sử bị cắt bớt. */
    historyTruncated: boolean
}

/** Kết quả `chat:abort`. */
export interface ChatAbortData {
    /** `true` nếu có một luồng thực sự bị hủy. */
    aborted: boolean
}

/** Ảnh chụp một luồng đang chạy (dùng khi Renderer tải lại giữa chừng). */
export interface ChatActiveStream {
    /** Session chứa luồng. */
    sessionId: string
    /** Tin nhắn trả lời đang được ghi. */
    messageId: string
    /** Id luồng của F3. */
    requestId: string
    /** Nội dung đã nhận (đã giới hạn kích thước). */
    content: string
    /** Phần suy luận đã nhận (đã giới hạn kích thước). */
    reasoning: string
    /** `seq` của sự kiện cuối đã áp dụng. */
    lastSeq: number
}

/** Kết quả `chat:get-active`. */
export interface ChatGetActiveData {
    /** Các luồng đang chạy (có thể của session không hiển thị). */
    streams: ChatActiveStream[]
}

/**
 * Sự kiện streaming do Main đẩy cho Renderer: đúng `StreamEvent` của F3 kèm id định tuyến.
 *
 * Nhờ `sessionId`/`messageId`, Renderer cập nhật được live buffer của cả session không hiển thị.
 */
export type ChatStreamEvent = StreamEvent & {
    /** Session chứa luồng. */
    sessionId: string
    /** Tin nhắn trả lời đang được ghi. */
    messageId: string
}
