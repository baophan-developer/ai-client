/**
 * Hằng số của phía Renderer cho streaming (F3).
 *
 * Giá trị đặc thù của NVIDIA API KHÔNG nằm ở đây: chúng ở `src/main/services/ai/nvidia.constants.ts`
 * để Renderer không phụ thuộc vào chi tiết nhà cung cấp. File này chỉ chứa chính sách của app.
 */

/**
 * Khoảng gộp (ms) trước khi ghi một lô sự kiện vào store.
 *
 * 32ms ≈ hai khung hình ở 60fps: delta đến dày đặc vẫn gộp thành ít lần cập nhật, nhưng mắt người
 * không thấy chậm. Sự kiện kết thúc luôn ghi ngay, không chờ hết khoảng này.
 */
export const STREAM_STORE_FLUSH_MS = 32

/**
 * Số yêu cầu đã kết thúc được giữ lại trong store để UI đọc lại (memory hygiene).
 *
 * Chỉ giữ các trạng thái kết thúc gần nhất; yêu cầu đang chạy không bao giờ bị dọn.
 */
export const MAX_RETAINED_FINISHED_STREAMS = 20
