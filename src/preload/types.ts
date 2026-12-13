import type { ChatSendResult, ConnectionCheckReport } from '../renderer/src/shared/types/ai'
import type { CredentialStatus } from '../renderer/src/shared/types/credential'
import type { Result } from '../renderer/src/shared/types/result'
import type { StreamEvent, StreamStartRequest } from '../renderer/src/shared/types/stream'
import type { ChatSendRequest } from '../renderer/src/shared/validators/chat.schema'

/**
 * Hình dạng API mà Preload expose cho Renderer qua `window.api`.
 *
 * Nguyên tắc bất biến: chỉ có các thao tác tường minh dưới đây. Không expose `ipcRenderer`,
 * không có `invoke(channel, ...)` chung, và không có thao tác nào đọc lại API Key — Renderer chỉ
 * được lưu, xem trạng thái và xóa.
 */
export interface AppApi {
    /** Ba thao tác credential. Không có thao tác nào trả key về Renderer. */
    credentials: {
        /** Gửi key một lần để Main validate và lưu (đã mã hóa). */
        set(apiKey: string): Promise<Result<CredentialStatus>>
        /** Hỏi trạng thái không nhạy cảm (không chứa key). */
        getStatus(): Promise<Result<CredentialStatus>>
        /** Xóa key đã lưu; gọi lại nhiều lần vẫn thành công. */
        clear(): Promise<Result<CredentialStatus>>
    }
    /**
     * Chat không streaming. Renderer KHÔNG gửi key, base URL, model hay header: Main tự quyết định
     * tất cả. Payload chỉ gồm tin nhắn và thiết lập sinh nội dung.
     */
    chat: {
        /** Gửi một hội thoại tới NVIDIA qua Main và nhận kết quả đã chuẩn hóa. */
        send(request: ChatSendRequest): Promise<Result<ChatSendResult>>
    }
    /** Kiểm tra API Key + kết nối + model bằng một yêu cầu tối giản. */
    connection: {
        /** Không tham số: mọi thứ của lượt gọi do Main quyết định. */
        check(): Promise<Result<ConnectionCheckReport>>
    }
    /**
     * Chat streaming (F3). Chỉ ba thao tác, không có kênh chung, không expose `ipcRenderer`.
     *
     * Renderer không gửi key, base URL, model hay header — Main tự quyết định như F2.
     */
    stream: {
        /** Bắt đầu một luồng; Main trả `requestId` ngay và đẩy phần còn lại qua `onEvent`. */
        start(request: StreamStartRequest): Promise<Result<{ requestId: string }>>
        /** Hủy một luồng; idempotent với id lạ/đã kết thúc. */
        abort(requestId: string): Promise<Result<void>>
        /** Đăng ký nhận sự kiện streaming; trả hàm unsubscribe. */
        onEvent(listener: (event: StreamEvent) => void): () => void
    }
}
