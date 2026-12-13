import type { ChatSendResult, ConnectionCheckReport } from '../../../renderer/src/shared/types/ai'
import type { AppError, Result } from '../../../renderer/src/shared/types/result'
import type { StreamCompletion, StreamDelta } from '../../../renderer/src/shared/types/stream'
import type { ChatSendRequest } from '../../../renderer/src/shared/validators/chat.schema'

/**
 * Các callback provider gọi trong lúc stream.
 *
 * Provider chỉ báo sự kiện, không quyết định gửi IPC hay thứ tự `seq`: đó là việc của stream
 * manager. Vì vậy callback không chứa `requestId`, không chứa payload thô của nhà cung cấp.
 */
export interface ChatStreamHandlers {
    /** Một mẩu văn bản mới (reasoning và content luôn tách riêng). */
    onDelta(delta: StreamDelta): void
    /** Stream kết thúc bình thường. */
    onDone(completion: StreamCompletion): void
    /**
     * Stream hỏng. `partial` cho biết đã có văn bản nào được gửi trước đó hay chưa.
     *
     * Không được gọi khi người dùng hủy: trường hợp đó manager tự phát sự kiện `aborted`.
     */
    onError(error: AppError, partial: boolean): void
}

/**
 * Ranh giới nhà cung cấp chat.
 *
 * IPC handler chỉ phụ thuộc interface này, không bao giờ thấy Axios, URL hay header. Nhờ vậy phần
 * hạ tầng HTTP có thể thay bằng bản giả trong test và (sau này) thêm nhà cung cấp khác mà không
 * phải sửa handler.
 *
 * Cố tình chỉ có hai thao tác: gửi một yêu cầu chat không streaming và kiểm tra kết nối. Không có
 * registry, không có factory đa nhà cung cấp.
 */
export interface ChatProvider {
    /** Định danh nhà cung cấp, dùng cho log và test. */
    readonly id: string
    /**
     * Gửi một yêu cầu chat không streaming và trả kết quả đã chuẩn hóa.
     *
     * Không bao giờ ném lỗi ra ngoài: mọi thất bại (thiếu key, mạng, HTTP, parse) đều quay về
     * `Result` lỗi với `AppError` an toàn để hiển thị.
     */
    send(request: ChatSendRequest): Promise<Result<ChatSendResult>>
    /**
     * Gửi yêu cầu nhỏ nhất để xác nhận key + kết nối + model dùng được.
     *
     * Khác `send` ở chỗ chỉ cần phản hồi đúng "phong bì" của API là thành công, không cần model
     * trả về nội dung có nghĩa.
     */
    checkConnection(): Promise<Result<ConnectionCheckReport>>
    /**
     * Mở một luồng chat streaming và báo từng mẩu văn bản qua `handlers`.
     *
     * Không bao giờ ném lỗi: mọi thất bại (thiếu key, HTTP, timeout, dữ liệu hỏng) đều đi qua
     * `handlers.onError`. Khi `signal` bị hủy, provider đóng kết nối và trả về mà KHÔNG gọi thêm
     * callback nào — manager biết phải phát sự kiện `aborted`.
     */
    streamChat(
        request: ChatSendRequest,
        handlers: ChatStreamHandlers,
        signal: AbortSignal
    ): Promise<void>
}
