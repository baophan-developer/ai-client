import type { ChatSendResult, ConnectionCheckReport } from '@/shared/types/ai'
import type { Result } from '@/shared/types/result'
import type { StreamEvent, StreamStartRequest } from '@/shared/types/stream'
import type { ChatSendRequest } from '@/shared/validators/chat.schema'

/**
 * Cầu nối duy nhất từ Renderer tới Preload API cho AI.
 *
 * Renderer không bao giờ thấy API Key, base URL, model hay header: nó chỉ gửi hội thoại + thiết
 * lập, còn lại Main quyết định. Component/hook không bao giờ gọi `window.api` trực tiếp.
 *
 * @example
 * ```ts
 * const result = await aiClient.send({ messages, settings })
 * ```
 */
export const aiClient = {
    /** Gửi một hội thoại (không streaming) qua Main. */
    send: (request: ChatSendRequest): Promise<Result<ChatSendResult>> =>
        window.api.chat.send(request),
    /** Kiểm tra API Key + kết nối + model bằng yêu cầu tối giản ở Main. */
    checkConnection: (): Promise<Result<ConnectionCheckReport>> => window.api.connection.check(),
    /** Bắt đầu một luồng streaming; Main trả `requestId` ngay lập tức. */
    startStream: (request: StreamStartRequest): Promise<Result<{ requestId: string }>> =>
        window.api.stream.start(request),
    /** Hủy một luồng (idempotent); Renderer chỉ cần `requestId` do Main trả về. */
    abortStream: (requestId: string): Promise<Result<void>> => window.api.stream.abort(requestId),
    /** Đăng ký nhận sự kiện streaming; trả hàm unsubscribe. */
    onStreamEvent: (listener: (event: StreamEvent) => void): (() => void) =>
        window.api.stream.onEvent(listener)
}
