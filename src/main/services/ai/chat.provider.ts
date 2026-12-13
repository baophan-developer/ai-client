import type { ChatSendResult, ConnectionCheckReport } from '../../../renderer/src/shared/types/ai'
import type { Result } from '../../../renderer/src/shared/types/result'
import type { ChatSendRequest } from '../../../renderer/src/shared/validators/chat.schema'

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
}
