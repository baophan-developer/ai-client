/**
 * Kết quả đã chuẩn hóa của miền AI, dùng chung cho Main, Preload và Renderer.
 *
 * Không có kiểu nào ở đây mô tả payload thô của NVIDIA (raw response, header, Axios config): mọi
 * thứ đi qua ranh giới IPC đều đã được Main chuẩn hóa về các kiểu dưới đây.
 */

/** Số token đã dùng của một lượt gọi, chỉ gồm các trường API trả về. */
export type ChatUsage = {
    /** Số token của prompt. */
    promptTokens?: number
    /** Số token đã sinh (bao gồm cả token suy luận, nếu API báo). */
    completionTokens?: number
    /** Tổng số token của lượt gọi. */
    totalTokens?: number
}

/** Một phản hồi chat đã chuẩn hóa (không phụ thuộc nhà cung cấp). */
export type ChatSendResult = {
    /** Nội dung trả lời cuối cùng; có thể rỗng nếu model chỉ trả về phần suy luận. */
    content: string
    /** Phần suy luận, khi model có trả về. Đây là output KHÔNG tin cậy, chỉ hiển thị dạng text. */
    reasoning?: string
    /** Lý do model dừng sinh token (`stop`, `length`, ...), khi API báo. */
    finishReason?: string
    /** Thống kê token, khi API báo. */
    usage?: ChatUsage
}

/** Kết quả của thao tác "Kiểm tra" kết nối. */
export type ConnectionCheckReport = {
    /** Thời gian từ lúc gửi yêu cầu tới lúc nhận phản hồi hợp lệ (ms). */
    latencyMs: number
}
