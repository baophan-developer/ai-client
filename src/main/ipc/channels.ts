/**
 * Tên kênh IPC — nguồn duy nhất, import bởi Main và Preload.
 *
 * Quy ước `domain:action` theo `rules/coding-conventions.md`. Tên kênh là hằng số, không bao
 * giờ do Renderer truyền vào.
 */
export const IPC = {
    /** Renderer gửi API Key một lần; Main validate, mã hóa, ghi. */
    CREDENTIAL_SET: 'credentials:set',
    /** Renderer hỏi trạng thái không nhạy cảm (không có key trong response). */
    CREDENTIAL_STATUS: 'credentials:status',
    /** Renderer yêu cầu xóa key đã lưu. */
    CREDENTIAL_CLEAR: 'credentials:clear',
    /** Renderer gửi một hội thoại; Main gọi NVIDIA (không streaming) và trả kết quả đã chuẩn hóa. */
    CHAT_SEND: 'chat:send',
    /** Renderer yêu cầu kiểm tra key + kết nối + model bằng một yêu cầu tối giản. */
    CONNECTION_CHECK: 'connection:check',
    /** Renderer bắt đầu một luồng chat streaming; Main trả `requestId` ngay lập tức. */
    AI_STREAM_START: 'ai:stream:start',
    /** Renderer hủy một luồng đang chạy (idempotent). */
    AI_STREAM_ABORT: 'ai:stream:abort',
    /** Main đẩy sự kiện streaming về ĐÚNG webContents đã bắt đầu luồng (không broadcast). */
    AI_STREAM_EVENT: 'ai:stream:event'
} as const

/** Hợp của mọi tên kênh hiện có. */
export type IpcChannel = (typeof IPC)[keyof typeof IPC]
