/**
 * Chính sách của app cho stream manager (F3) — không phải giá trị của nhà cung cấp.
 *
 * Mọi con số đặc thù NVIDIA API nằm ở `nvidia.constants.ts`; file này chỉ chứa giới hạn và nhịp
 * gửi sự kiện do app tự quyết định.
 */

/**
 * Số stream được chạy đồng thời trên toàn app.
 *
 * Đặt thấp để bảo vệ tài khoản free của người dùng và bộ nhớ; vượt ngưỡng trả `TOO_MANY_STREAMS`
 * ngay, không gọi mạng.
 */
export const MAX_ACTIVE_STREAMS = 4

/** Số stream đồng thời tối đa của MỘT cửa sổ. */
export const MAX_ACTIVE_STREAMS_PER_WINDOW = 2

/**
 * Nhịp gộp delta rồi mới gửi qua IPC (ms).
 *
 * 50ms đủ để giảm mạnh số sự kiện IPC mà UI vẫn cập nhật mượt; delta kết thúc luôn được đẩy ngay
 * trước sự kiện terminal nên không mất chữ.
 */
export const STREAM_DELTA_FLUSH_INTERVAL_MS = 50
