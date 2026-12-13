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
    AI_STREAM_EVENT: 'ai:stream:event',
    /** Renderer đọc preferences (Generation settings + theme) đã lưu. */
    PREFERENCES_GET: 'preferences:get',
    /** Renderer cập nhật một phần preferences; Main validate lại bằng schema của F2. */
    PREFERENCES_SET: 'preferences:set',
    /** Renderer đọc trạng thái lưu trữ không nhạy cảm (không có đường dẫn/nội dung file). */
    STORAGE_STATUS: 'storage:status',
    /** Renderer bỏ một hoặc nhiều thông báo lưu trữ theo id. */
    STORAGE_DISMISS_NOTICE: 'storage:dismissNotice',
    /** Renderer lấy danh sách session (đã sắp xếp theo hoạt động gần nhất). */
    SESSIONS_LIST: 'sessions:list',
    /** Renderer tạo session mới; Main sinh id và dùng tiêu đề mặc định. */
    SESSIONS_CREATE: 'sessions:create',
    /** Renderer đổi tên một session. */
    SESSIONS_RENAME: 'sessions:rename',
    /** Renderer xóa một session (idempotent). */
    SESSIONS_DELETE: 'sessions:delete',
    /** Renderer đọc một session đầy đủ (chỉ đọc; F6 dùng để tải tin nhắn). */
    SESSIONS_GET: 'sessions:get',
    /** Main đẩy sự kiện thay đổi danh sách session (chỉ metadata của index). */
    SESSIONS_CHANGED: 'sessions:changed',
    /** Renderer gửi một tin nhắn mới cho session; Main lưu và mở stream. */
    CHAT_SUBMIT: 'chat:submit',
    /** Renderer yêu cầu dừng câu trả lời của session (idempotent). */
    CHAT_ABORT: 'chat:abort',
    /** Renderer yêu cầu thử lại câu trả lời lỗi/đã dừng cuối cùng. */
    CHAT_RETRY: 'chat:retry',
    /** Renderer lấy ảnh chụp các luồng đang chạy (sau khi tải lại). */
    CHAT_GET_ACTIVE: 'chat:get-active',
    /** Main đẩy sự kiện streaming của chat kèm id định tuyến tới cửa sổ khởi tạo. */
    CHAT_STREAM_EVENT: 'chat:stream:event',
    /** Renderer yêu cầu mở MỘT liên kết đã validate ra trình duyệt hệ thống (F7, D4). */
    EXTERNAL_OPEN: 'external:open'
} as const

/** Hợp của mọi tên kênh hiện có. */
export type IpcChannel = (typeof IPC)[keyof typeof IPC]
