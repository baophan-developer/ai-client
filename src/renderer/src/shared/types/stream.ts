import type { ChatUsage } from './ai'
import type { AppError } from './result'
import type { ChatSendRequest } from '../validators/chat.schema'

/**
 * Hợp đồng streaming dùng chung cho Main, Preload và Renderer (F3).
 *
 * Nguyên tắc bất biến:
 * - Không có payload thô của NVIDIA ở đây: mọi thứ đi qua IPC đều đã chuẩn hóa thành `StreamEvent`.
 * - Không có API Key, base URL, model hay header: Renderer chỉ gửi hội thoại + thiết lập.
 * - Mỗi requestId chỉ có ĐÚNG MỘT sự kiện kết thúc (`done` | `error` | `aborted`) và nó luôn là sự
 *   kiện cuối cùng; `seq` bắt đầu từ 0 và tăng 1 sau mỗi sự kiện của cùng requestId.
 */

/**
 * Payload `ai:stream:start`.
 *
 * Dùng lại đúng schema của `chat:send` (F2): lịch sử hội thoại CHỈ gồm role + content, không bao
 * giờ gửi lại reasoning, kèm thiết lập sinh nội dung đã validate.
 */
export type StreamStartRequest = ChatSendRequest

/** Phần văn bản của một delta đã được Main gộp lại (không phải raw chunk). */
export type StreamDelta = {
    /** Văn bản suy luận tích lũy trong lần gộp này, nếu có. */
    reasoning?: string
    /** Văn bản trả lời tích lũy trong lần gộp này, nếu có. */
    content?: string
}

/** Metadata của một lượt stream đã hoàn tất. */
export type StreamCompletion = {
    /** Lý do model dừng sinh token (`stop`, `length`, ...), khi server báo. */
    finishReason?: string
    /** Thống kê token, khi server báo. */
    usage?: ChatUsage
}

/** Sự kiện cuối cùng — sau nó không còn sự kiện nào cho cùng requestId. */
export type StreamTerminalEvent =
    | { requestId: string; seq: number; type: 'done'; finishReason?: string; usage?: ChatUsage }
    | { requestId: string; seq: number; type: 'error'; error: AppError; partial: boolean }
    | { requestId: string; seq: number; type: 'aborted' }

/** Toàn bộ sự kiện Main đẩy sang Renderer cho một luồng. */
export type StreamEvent =
    | { requestId: string; seq: number; type: 'started' }
    | ({ requestId: string; seq: number; type: 'delta' } & StreamDelta)
    | StreamTerminalEvent

/** Trạng thái của một yêu cầu trong store Renderer. */
export type StreamRequestStatus = 'starting' | 'streaming' | 'done' | 'error' | 'aborted'
