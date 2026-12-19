/**
 * Giới hạn kích thước của một yêu cầu chat, dùng chung cho Renderer và Main.
 *
 * Đây là giới hạn AN TOÀN của tầng IPC (chặn payload rác hoặc quá lớn), không phải giới hạn của
 * NVIDIA API: model có context 1M token nên mọi mốc dưới đây đều thấp hơn rất nhiều. Giữ ở một
 * chỗ để form, store và handler ở Main không bao giờ lệch luật.
 */

/** Số tin nhắn tối đa trong một yêu cầu. */
export const MAX_CHAT_MESSAGES = 200

/**
 * Độ dài tối đa (ký tự) của một tin nhắn.
 *
 * F10 nâng từ 32.000 lên 300.000: khối tệp đính kèm tối đa 256 KiB byte UTF-8 (có thể là
 * ~262.144 ký tự ASCII) + lời mở đầu/đánh dấu + văn bản người dùng phải vừa giới hạn này.
 * Đây vẫn là giới hạn tầng IPC, thấp hơn nhiều so với context 1M token của model.
 */
export const MAX_CHAT_MESSAGE_LENGTH = 300_000

/** Tổng độ dài tối đa (ký tự) của cả hội thoại (lịch sử + lượt hiện tại kèm tệp đính kèm). */
export const MAX_CHAT_TOTAL_LENGTH = 400_000

/**
 * Các role hợp lệ của một tin nhắn gửi lên model.
 *
 * NVIDIA còn nhận role `context` (chỉ để nhồi ngữ cảnh), nhưng app chưa dùng nên không mở trong
 * hợp đồng IPC để bề mặt tấn công nhỏ nhất có thể.
 */
export const CHAT_ROLES = ['system', 'user', 'assistant'] as const

/** Một role hợp lệ trong hội thoại. */
export type ChatRole = (typeof CHAT_ROLES)[number]

/**
 * Độ dài THÔ tối đa của text gửi từ Renderer (trước khi làm sạch).
 *
 * Rộng hơn giới hạn thật để người dùng có thể dán văn bản có nhiều dòng trống đầu/cuối mà vẫn nằm
 * dưới giới hạn sau khi chuẩn hóa; text đã chuẩn hóa vẫn bị kiểm tra chặt ở `MAX_CHAT_MESSAGE_LENGTH`.
 */
export const MAX_CHAT_RAW_TEXT_LENGTH = MAX_CHAT_MESSAGE_LENGTH * 2

/**
 * Trần số ký tự của nội dung/reasoning trong một ảnh chụp trạng thái stream (`chat:get-active`).
 *
 * Bảo vệ IPC khỏi payload khổng lồ nếu model trả về nhiều hơn dự kiến; UI chỉ cần phần đuôi gần
 * nhất để hiển thị tiếp.
 */
export const MAX_CHAT_SNAPSHOT_LENGTH = MAX_CHAT_TOTAL_LENGTH
