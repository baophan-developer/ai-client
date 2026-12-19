import type { ChatSendResult, ConnectionCheckReport } from '../renderer/src/shared/types/ai'
import type { AppCommandEvent } from '../renderer/src/shared/types/appCommand'
import type {
    ChatAbortData,
    ChatGetActiveData,
    ChatRetryData,
    ChatSessionRequest,
    ChatStreamEvent,
    ChatSubmitData,
    ChatSubmitRequest
} from '../renderer/src/shared/types/chat'
import type { CredentialStatus } from '../renderer/src/shared/types/credential'
import type { ExternalOpenData, ExternalOpenRequest } from '../renderer/src/shared/types/external'
import type { Result } from '../renderer/src/shared/types/result'
import type {
    SessionDeleteData,
    SessionGetData,
    SessionIdRequest,
    SessionMutationData,
    SessionRenameRequest,
    SessionsChangedEvent,
    SessionsListData
} from '../renderer/src/shared/types/session'
import type { StorageStatus } from '../renderer/src/shared/types/storage'
import type {
    DiagnosticsReportData,
    DiagnosticsReportRequest
} from '../renderer/src/shared/types/diagnostics'
import type { ChatSendRequest } from '../renderer/src/shared/validators/chat.schema'
import type {
    AttachmentConsentStatus,
    AttachmentIdRequest,
    AttachmentPrepareData,
    AttachmentPrepareRequest,
    AttachmentPreviewData
} from '../renderer/src/shared/types/attachments'
import type {
    PreferencesData,
    PreferencesPatch
} from '../renderer/src/shared/validators/preferences.schema'
import type {
    CheckFilesData,
    FileContent,
    ListDirectoryData,
    ListDirectoryRequest,
    ReadFileRequest,
    WorkspaceChangedEvent,
    WorkspaceCurrentData,
    WorkspaceIdRequest,
    WorkspaceOpenedData,
    WorkspaceRecentData,
    WorkspaceSelectData,
    WorkspaceStatus,
    CheckFilesRequest,
    GetStatusRequest
} from '../renderer/src/shared/types/workspace'

/**
 * Hình dạng API mà Preload expose cho Renderer qua `window.api`.
 *
 * Nguyên tắc bất biến: chỉ có các thao tác tường minh dưới đây. Không expose `ipcRenderer`,
 * không có `invoke(channel, ...)` chung, và không có thao tác nào đọc lại API Key — Renderer chỉ
 * được lưu, xem trạng thái và xóa.
 */
export interface AppApi {
    /**
     * Lệnh ứng dụng (F8, A6): Main → Renderer, chỉ id trong allowlist.
     *
     * Renderer không gọi ngược, không truyền tham số; callback trả hàm unsubscribe.
     */
    commands: {
        /** Đăng ký nhận lệnh menu/shortcut; trả hàm hủy đăng ký. */
        onCommand(listener: (event: AppCommandEvent) => void): () => void
    }
    /**
     * Báo lỗi Renderer (F8, A2). CHỈ `kind` + `errorId`; không free text, không stack.
     *
     * Main validate lại, giới hạn tần suất và chỉ ghi log dạng mã.
     */
    diagnostics: {
        /** Gửi một báo cáo lỗi đã khử nội dung. */
        report(request: DiagnosticsReportRequest): Promise<Result<DiagnosticsReportData>>
    }
    /**
     * Mở liên kết ngoài (F7, D4). Chỉ MỘT thao tác: Main validate lại URL, scheme và độ dài trước
     * khi gọi `shell.openExternal`. Không có thao tác nào khác trong nhóm này.
     */
    external: {
        /** Yêu cầu mở một URL đã chuẩn hóa; Main có thể từ chối bằng `Result` lỗi. */
        open(request: ExternalOpenRequest): Promise<Result<ExternalOpenData>>
    }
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
        /** Gửi một tin nhắn mới cho session; Main lưu và mở stream. */
        submit(request: ChatSubmitRequest): Promise<Result<ChatSubmitData>>
        /** Dừng câu trả lời của session (idempotent). */
        abort(request: ChatSessionRequest): Promise<Result<ChatAbortData>>
        /** Thử lại câu trả lời lỗi/đã dừng cuối cùng. */
        retry(request: ChatSessionRequest): Promise<Result<ChatRetryData>>
        /** Lấy ảnh chụp các luồng đang chạy (sau khi Renderer tải lại). */
        getActive(): Promise<Result<ChatGetActiveData>>
        /** Đăng ký nhận sự kiện chat; trả hàm unsubscribe. */
        onEvent(listener: (event: ChatStreamEvent) => void): () => void
    }
    /** Kiểm tra API Key + kết nối + model bằng một yêu cầu tối giản. */
    connection: {
        /** Không tham số: mọi thứ của lượt gọi do Main quyết định. */
        check(): Promise<Result<ConnectionCheckReport>>
    }
    /**
     * Preferences đã lưu (F4). Chỉ gồm Generation settings và theme; không có đường dẫn file và
     * không có dữ liệu chat.
     */
    preferences: {
        /** Đọc preferences hiện tại (đã validate ở Main). */
        get(): Promise<Result<PreferencesData>>
        /** Cập nhật một phần preferences; trả bộ đầy đủ mới. */
        set(patch: PreferencesPatch): Promise<Result<PreferencesData>>
    }
    /**
     * Trạng thái lưu trữ (F4). Chỉ gồm mã loại thông báo và cờ trạng thái — không có file path,
     * nội dung file hay văn bản lỗi thô.
     */
    storage: {
        /** Đọc trạng thái lưu trữ để hiển thị banner khôi phục dữ liệu. */
        getStatus(): Promise<Result<StorageStatus>>
        /** Bỏ các thông báo theo id (idempotent). */
        dismissNotice(notices: string[]): Promise<Result<void>>
    }
    /**
     * Quản lý session (F5).
     *
     * Chỉ sáu thao tác: năm request/response và một subscription thay đổi. Không có kênh ghi tin
     * nhắn — `get` chỉ đọc.
     */
    sessions: {
        /** Lấy danh sách session đã sắp xếp theo hoạt động gần nhất. */
        list(): Promise<Result<SessionsListData>>
        /** Tạo session mới (Main sinh id, tiêu đề mặc định). */
        create(): Promise<Result<SessionMutationData>>
        /** Đổi tên session. */
        rename(request: SessionRenameRequest): Promise<Result<SessionMutationData>>
        /** Xóa session (idempotent). */
        delete(request: SessionIdRequest): Promise<Result<SessionDeleteData>>
        /** Đọc một session đầy đủ (chỉ đọc). */
        get(request: SessionIdRequest): Promise<Result<SessionGetData>>
        /** Đăng ký nhận thay đổi danh sách; trả hàm unsubscribe. */
        onChanged(listener: (event: SessionsChangedEvent) => void): () => void
    }
    /**
     * Workspace và explorer chỉ đọc (F9).
     *
     * Mười thao tác tường minh + một subscription; mọi request file/thư mục đều mang token của
     * workspace hiện tại. Không có thao tác ghi/đổi tên/xóa hay chạy lệnh.
     */
    workspace: {
        /** Lấy workspace đang mở (hoặc `null`). */
        getCurrent(): Promise<Result<WorkspaceCurrentData>>
        /** Mở hộp thoại chọn thư mục native do Main điều khiển. */
        select(): Promise<Result<WorkspaceSelectData>>
        /** Mở một workspace gần đây theo id. */
        openRecent(request: WorkspaceIdRequest): Promise<Result<WorkspaceOpenedData>>
        /** Đóng workspace hiện tại. */
        close(): Promise<Result<Record<string, never>>>
        /** Danh sách workspace gần đây. */
        listRecent(): Promise<Result<WorkspaceRecentData>>
        /** Xóa một workspace khỏi danh sách gần đây. */
        removeRecent(request: WorkspaceIdRequest): Promise<Result<Record<string, never>>>
        /** Liệt kê một thư mục trong workspace. */
        listDirectory(request: ListDirectoryRequest): Promise<Result<ListDirectoryData>>
        /** Đọc một file trong workspace (chỉ đọc, có cap). */
        readFile(request: ReadFileRequest): Promise<Result<FileContent>>
        /** Kiểm tra các file đang mở. */
        checkFiles(request: CheckFilesRequest): Promise<Result<CheckFilesData>>
        /** Lấy trạng thái branch + số file. */
        getStatus(request: GetStatusRequest): Promise<Result<WorkspaceStatus>>
        /** Đăng ký nhận thay đổi workspace; trả hàm unsubscribe. */
        onChanged(listener: (event: WorkspaceChangedEvent) => void): () => void
    }
    /**
     * Tệp đính kèm trong chat (F10).
     *
     * Đúng NĂM thao tác tường minh. Renderer chỉ gửi token/đường dẫn tương đối/dải dòng/id;
     * KHÔNG có thao tác nào cấp consent, gửi nội dung tệp hay đường dẫn tuyệt đối.
     */
    attachments: {
        /** Chuẩn bị (đọc/che/chụp trong Main) một tệp hoặc dải dòng để đính kèm. */
        prepare(request: AttachmentPrepareRequest): Promise<Result<AttachmentPrepareData>>
        /** Lấy đúng văn bản sẽ gửi (có trần preview) của một tệp đang chờ. */
        getPreview(request: AttachmentIdRequest): Promise<Result<AttachmentPreviewData>>
        /** Bỏ một tệp đang chờ (idempotent). */
        discard(request: AttachmentIdRequest): Promise<Result<Record<string, never>>>
        /** Đọc trạng thái đồng ý (chỉ đọc). */
        getConsentStatus(): Promise<Result<AttachmentConsentStatus>>
        /** Đặt lại bản ghi đồng ý (không cấp consent). */
        resetConsent(): Promise<Result<Record<string, never>>>
    }
}
