import type { ChatStreamEvent } from '@/shared/types/chat'
import type { Result } from '@/shared/types/result'
import type {
    ChatAbortData,
    ChatGetActiveData,
    ChatRetryData,
    ChatSubmitData
} from '@/shared/types/chat'

/**
 * Cầu nối duy nhất từ Renderer tới Preload API cho chat (F6).
 *
 * Component/hook không gọi `window.api` trực tiếp; chỉ nơi này biết hình dạng payload.
 *
 * @example
 * ```ts
 * const result = await chatClient.submit(sessionId, 'Xin chào')
 * ```
 */
export const chatClient = {
    /** Gửi tin nhắn mới; Main lưu và mở stream. */
    submit: (
        sessionId: string,
        text: string,
        attachmentIds?: string[]
    ): Promise<Result<ChatSubmitData>> =>
        window.api.chat.submit({
            sessionId,
            text,
            ...(attachmentIds && attachmentIds.length > 0 ? { attachmentIds } : {})
        }),
    /** Dừng câu trả lời của session (idempotent). */
    abort: (sessionId: string): Promise<Result<ChatAbortData>> =>
        window.api.chat.abort({ sessionId }),
    /** Thử lại câu trả lời lỗi/đã dừng cuối cùng. */
    retry: (sessionId: string): Promise<Result<ChatRetryData>> =>
        window.api.chat.retry({ sessionId }),
    /** Ảnh chụp các luồng đang chạy (sau khi tải lại Renderer). */
    getActive: (): Promise<Result<ChatGetActiveData>> => window.api.chat.getActive(),
    /** Đăng ký nhận sự kiện chat; trả hàm unsubscribe. */
    onEvent: (listener: (event: ChatStreamEvent) => void): (() => void) =>
        window.api.chat.onEvent(listener)
}
