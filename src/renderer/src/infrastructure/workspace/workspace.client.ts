import type { Result } from '@/shared/types/result'
import type {
    CheckFilesData,
    CheckFilesRequest,
    FileContent,
    GetStatusRequest,
    ListDirectoryData,
    ListDirectoryRequest,
    ReadFileRequest,
    WorkspaceChangedEvent,
    WorkspaceCurrentData,
    WorkspaceOpenedData,
    WorkspaceRecentData,
    WorkspaceSelectData,
    WorkspaceStatus
} from '@/shared/types/workspace'

/**
 * Cầu nối duy nhất từ Renderer tới Preload cho workspace/explorer (F9).
 *
 * Không có thao tác ghi/đổi tên/xóa hay chạy lệnh; mọi lời gọi đều qua các method tường minh.
 */
export const workspaceClient = {
    /** Lấy workspace đang mở. */
    getCurrent: (): Promise<Result<WorkspaceCurrentData>> => window.api.workspace.getCurrent(),
    /** Mở hộp thoại chọn thư mục native. */
    select: (): Promise<Result<WorkspaceSelectData>> => window.api.workspace.select(),
    /** Mở workspace gần đây theo id. */
    openRecent: (id: string): Promise<Result<WorkspaceOpenedData>> =>
        window.api.workspace.openRecent({ id }),
    /** Đóng workspace hiện tại. */
    close: (): Promise<Result<Record<string, never>>> => window.api.workspace.close(),
    /** Danh sách workspace gần đây. */
    listRecent: (): Promise<Result<WorkspaceRecentData>> => window.api.workspace.listRecent(),
    /** Xóa một workspace khỏi danh sách gần đây. */
    removeRecent: (id: string): Promise<Result<Record<string, never>>> =>
        window.api.workspace.removeRecent({ id }),
    /** Liệt kê thư mục. */
    listDirectory: (request: ListDirectoryRequest): Promise<Result<ListDirectoryData>> =>
        window.api.workspace.listDirectory(request),
    /** Đọc file. */
    readFile: (request: ReadFileRequest): Promise<Result<FileContent>> =>
        window.api.workspace.readFile(request),
    /** Kiểm tra file đang mở. */
    checkFiles: (request: CheckFilesRequest): Promise<Result<CheckFilesData>> =>
        window.api.workspace.checkFiles(request),
    /** Lấy trạng thái workspace. */
    getStatus: (request: GetStatusRequest): Promise<Result<WorkspaceStatus>> =>
        window.api.workspace.getStatus(request),
    /** Đăng ký nhận thay đổi workspace. */
    onChanged: (listener: (event: WorkspaceChangedEvent) => void): (() => void) =>
        window.api.workspace.onChanged(listener)
}
