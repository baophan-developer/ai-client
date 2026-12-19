/**
 * Hợp đồng dữ liệu workspace/explorer (F9) dùng chung Main → Preload → Renderer.
 *
 * BẤT BIẾN:
 * - Renderer chỉ nhận `name` và `displayPath` an toàn; đường dẫn tuyệt đối chỉ tồn tại trong Main.
 * - Mọi yêu cầu đọc file/thư mục đều mang `token` của workspace hiện tại.
 * - Nội dung file chỉ đi qua `readFile` response, có giới hạn kích thước.
 */

/** Workspace đang mở. `token` đổi mỗi lần mở và bắt buộc trên mọi request đọc file/thư mục. */
export interface WorkspaceInfo {
    /** Id ổn định theo canonical path trong danh sách gần đây. */
    id: string
    /** Token phiên mở hiện tại (UUID); request cũ bị từ chối bằng `WORKSPACE_CHANGED`. */
    token: string
    /** Tên thư mục đã làm sạch để hiển thị. */
    name: string
    /** Nhãn đường dẫn chỉ để hiển thị (rút gọn home, đã làm sạch). */
    displayPath: string
}

/** Một workspace gần đây; không chứa đường dẫn tuyệt đối. */
export interface RecentWorkspace {
    id: string
    name: string
    displayPath: string
    lastOpenedAt: string
    available: boolean
}

/** Loại entry trong cây file. */
export type DirEntryKind = 'file' | 'directory' | 'link-file' | 'link-directory' | 'other'

/** Một entry của thư mục, đã lọc/sắp xếp ở Main. */
export interface DirEntry {
    /** Tên hiển thị đã làm sạch. Nếu bị thay đổi thì entry không thể mở (`accessible: false`). */
    name: string
    kind: DirEntryKind
    /** `false` với liên kết ra ngoài, tên không thể đại diện an toàn hoặc file đặc biệt. */
    accessible: boolean
    /** Thuộc danh sách bỏ qua/dot-file (chỉ trả khi người dùng bật hiện file ẩn). */
    ignored: boolean
}

/** Trường chung của mọi request đọc file/thư mục. */
export interface WorkspaceRequestBase {
    /** Token của workspace hiện tại. */
    token: string
}

/** Yêu cầu liệt kê một thư mục; `path === ''` là gốc workspace. */
export interface ListDirectoryRequest extends WorkspaceRequestBase {
    path: string
    showHidden: boolean
}

/** Dữ liệu liệt kê thư mục. */
export interface ListDirectoryData {
    entries: DirEntry[]
    truncated: boolean
}

/** Yêu cầu đọc một file tương đối. */
export interface ReadFileRequest extends WorkspaceRequestBase {
    path: string
}

/** Phiên bản file dùng để phát hiện thay đổi trên đĩa. */
export interface FileVersion {
    mtimeMs: number
    size: number
}

/** Nội dung file đã phân loại; không bao giờ chứa HTML/tham chiếu mạng. */
export type FileContent =
    | {
          kind: 'text'
          text: string
          language: string
          encoding: 'utf-8' | 'utf-8-bom' | 'utf-16le' | 'utf-16be'
          lineEnding: 'lf' | 'crlf' | 'cr' | 'mixed' | 'none'
          lineCount: number
          sizeBytes: number
          truncated: boolean
          version: FileVersion
      }
    | { kind: 'binary'; sizeBytes: number; version: FileVersion }
    | { kind: 'unsupported-encoding'; sizeBytes: number; version: FileVersion }

/** Yêu cầu kiểm tra nhiều file đang mở; danh sách bị giới hạn số lượng. */
export interface CheckFilesRequest extends WorkspaceRequestBase {
    files: { path: string; version: FileVersion }[]
}

/** Kết quả kiểm tra một file đang mở. */
export interface CheckFileResult {
    path: string
    state: 'unchanged' | 'changed' | 'deleted'
}

/** Dữ liệu kiểm tra file. */
export interface CheckFilesData {
    results: CheckFileResult[]
}

/** Trạng thái workspace (branch + số file); từng phần có thể vắng mặt. */
export interface WorkspaceStatus {
    branch?: { name: string; detached: boolean }
    fileCount?: { count: number; complete: boolean }
}

/** Yêu cầu lấy trạng thái; chỉ cần token. */
export type GetStatusRequest = WorkspaceRequestBase

/** Dữ liệu cho `workspace.getCurrent`. */
export interface WorkspaceCurrentData {
    workspace: WorkspaceInfo | null
}

/** Dữ liệu cho `workspace.select`; `cancelled` khi người dùng đóng dialog. */
export type WorkspaceSelectData = { workspace: WorkspaceInfo } | { cancelled: true }

/** Dữ liệu cho `workspace.openRecent`. */
export interface WorkspaceOpenedData {
    workspace: WorkspaceInfo
}

/** Dữ liệu cho `workspace.listRecent`. */
export interface WorkspaceRecentData {
    recent: RecentWorkspace[]
}

/** Sự kiện Main → Renderer khi workspace mở/đóng/khôi phục/đổi qua menu. */
export interface WorkspaceChangedEvent {
    workspace: WorkspaceInfo | null
}

/** Request mở workspace gần đây. */
export interface WorkspaceIdRequest {
    id: string
}
