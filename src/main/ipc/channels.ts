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
    EXTERNAL_OPEN: 'external:open',
    /** Main gửi MỘT lệnh menu/shortcut đã allowlist tới cửa sổ đang focus (F8, A6). */
    APP_COMMAND: 'app:command',
    /** Renderer báo MỘT lỗi đã khử nội dung (kind + error id) để Main ghi log (F8, A2). */
    DIAGNOSTICS_REPORT: 'diagnostics:report',
    /** Workspace hiện tại (F9). */
    WORKSPACE_GET_CURRENT: 'workspace:getCurrent',
    /** Mở hộp thoại chọn thư mục native (F9). */
    WORKSPACE_SELECT: 'workspace:select',
    /** Mở một workspace gần đây theo id (F9). */
    WORKSPACE_OPEN_RECENT: 'workspace:openRecent',
    /** Đóng workspace hiện tại (F9). */
    WORKSPACE_CLOSE: 'workspace:close',
    /** Danh sách workspace gần đây (F9). */
    WORKSPACE_LIST_RECENT: 'workspace:listRecent',
    /** Xóa một workspace khỏi danh sách gần đây (F9). */
    WORKSPACE_REMOVE_RECENT: 'workspace:removeRecent',
    /** Liệt kê một thư mục trong workspace (F9). */
    WORKSPACE_LIST_DIRECTORY: 'workspace:listDirectory',
    /** Đọc một file trong workspace (F9). */
    WORKSPACE_READ_FILE: 'workspace:readFile',
    /** Kiểm tra các file đang mở có đổi trên đĩa không (F9). */
    WORKSPACE_CHECK_FILES: 'workspace:checkFiles',
    /** Lấy branch + số file của workspace (F9). */
    WORKSPACE_GET_STATUS: 'workspace:getStatus',
    /** Main đẩy sự kiện workspace mở/đóng/khôi phục/đổi (F9). */
    WORKSPACE_CHANGED: 'workspace:changed',
    /** Chuẩn bị (đọc/che/chụp) một tệp hoặc dải dòng để đính kèm (F10). */
    ATTACHMENTS_PREPARE: 'attachments:prepare',
    /** Lấy đúng văn bản đã che sẽ gửi cho một tệp đang chờ (F10). */
    ATTACHMENTS_GET_PREVIEW: 'attachments:getPreview',
    /** Bỏ một tệp đang chờ (idempotent) (F10). */
    ATTACHMENTS_DISCARD: 'attachments:discard',
    /** Đọc trạng thái đồng ý gửi nội dung tệp (F10). */
    ATTACHMENTS_GET_CONSENT_STATUS: 'attachments:getConsentStatus',
    /** Đặt lại (xóa) bản ghi đồng ý (F10). */
    ATTACHMENTS_RESET_CONSENT: 'attachments:resetConsent'
} as const

/** Hợp của mọi tên kênh hiện có. */
export type IpcChannel = (typeof IPC)[keyof typeof IPC]
