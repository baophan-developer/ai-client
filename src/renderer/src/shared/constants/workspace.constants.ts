import type { AppErrorCode } from '../types/result'

/**
 * Giới hạn workspace dùng chung Main/Renderer (F9).
 *
 * Các giá trị ở đây là hợp đồng hiệu năng/an toàn; Main vẫn tự kiểm tra lại mọi payload.
 */
export const WORKSPACE_LIMITS = {
    /** Độ dài tối đa của đường dẫn tương đối Renderer gửi lên. */
    maxPathLength: 1_024,
    /** Số đoạn tối đa trong một đường dẫn tương đối. */
    maxPathDepth: 32,
    /** Độ dài tối đa của một tên file/thư mục (ký tự). */
    maxSegmentLength: 255,
    /** Số entry tối đa trả về cho một lần liệt kê thư mục. */
    maxEntriesPerDirectory: 1_000,
    /** File tối đa được đọc toàn bộ và hiển thị đầy đủ (1 MiB). */
    maxFullViewBytes: 1_048_576,
    /** File lớn hơn ngưỡng trên chỉ đọc phần đầu này (256 KiB). */
    maxPreviewBytes: 262_144,
    /** Số workspace gần đây tối đa. */
    maxRecentWorkspaces: 10,
    /** Số file tối đa trong một yêu cầu checkFiles. */
    maxCheckFiles: 50,
    /** Số file tối đa trong contentCache Renderer. */
    maxCachedFileContents: 12,
    /** Số tab tối đa; vượt quá sẽ đóng tab ít được dùng nhất. */
    maxTabs: 8,
    /** Số dòng tối đa render toàn bộ; vượt quá dùng cửa sổ dòng cố định. */
    virtualizeAfterLines: 1_500,
    /** Số entry tối đa cho walk đếm file. */
    maxStatusFiles: 50_000,
    /** Độ sâu tối đa cho walk đếm file. */
    maxStatusDepth: 16,
    /** Ngân sách thời gian cho walk đếm file (ms). */
    statusTimeBudgetMs: 2_000,
    /** Số entry xử lý giữa hai lần nhường event loop. */
    statusYieldEvery: 400
} as const

/** Mã lỗi thuộc workspace (tập con của `AppErrorCode`). */
export type WorkspaceErrorCode =
    | 'WORKSPACE_NOT_SELECTED'
    | 'WORKSPACE_INVALID'
    | 'WORKSPACE_UNAVAILABLE'
    | 'WORKSPACE_CHANGED'
    | 'PATH_INVALID'
    | 'PATH_OUTSIDE_WORKSPACE'
    | 'PATH_DENIED'
    | 'PATH_NOT_FOUND'
    | 'NOT_A_FILE'
    | 'NOT_A_DIRECTORY'
    | 'READ_FAILED'
    | 'PERMISSION_DENIED'
    | 'INVALID_INPUT'
    | 'UNKNOWN'

/** Câu chữ tiếng Việt an toàn cho các lỗi workspace (không bao giờ chứa đường dẫn/tên file). */
export const WORKSPACE_ERROR_MESSAGES: Readonly<Record<WorkspaceErrorCode, string>> = {
    WORKSPACE_NOT_SELECTED: 'Chưa chọn thư mục làm việc.',
    WORKSPACE_INVALID: 'Thư mục làm việc không hợp lệ hoặc không được phép mở.',
    WORKSPACE_UNAVAILABLE: 'Thư mục làm việc không còn khả dụng. Hãy chọn thư mục khác.',
    WORKSPACE_CHANGED: 'Thư mục làm việc đã thay đổi. Dữ liệu đang hiển thị có thể không còn mới.',
    PATH_INVALID: 'Đường dẫn không hợp lệ.',
    PATH_OUTSIDE_WORKSPACE: 'Đường dẫn nằm ngoài thư mục làm việc.',
    PATH_DENIED: 'Không thể truy cập đường dẫn này.',
    PATH_NOT_FOUND: 'Không tìm thấy đường dẫn trong thư mục làm việc.',
    NOT_A_FILE: 'Đường dẫn này không phải là tệp.',
    NOT_A_DIRECTORY: 'Đường dẫn này không phải là thư mục.',
    READ_FAILED: 'Không đọc được nội dung tệp.',
    PERMISSION_DENIED: 'Hệ điều hành từ chối quyền truy cập.',
    INVALID_INPUT: 'Dữ liệu không hợp lệ.',
    UNKNOWN: 'Đã xảy ra lỗi không mong muốn. Vui lòng thử lại.'
}

/**
 * Lấy câu chữ an toàn theo mã lỗi workspace.
 *
 * @param code Mã lỗi nhận qua IPC.
 * @returns Câu tiếng Việt; mã lạ dùng thông báo chung.
 */
export function workspaceErrorMessage(code: AppErrorCode): string {
    return (
        WORKSPACE_ERROR_MESSAGES[code as WorkspaceErrorCode] ??
        'Đã xảy ra lỗi khi xử lý thư mục làm việc.'
    )
}
