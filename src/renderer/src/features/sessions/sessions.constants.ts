import type { AppErrorCode } from '@/shared/types/result'

/**
 * Toàn bộ câu chữ của feature Sessions (F5) và hàm map mã lỗi sang tiếng Việt.
 *
 * Theo `design-system/SKILL.md` §9 và F5 D5: nhãn hành động là cụm động từ cụ thể, không dùng
 * "OK"/"Submit"; mọi câu chữ nằm một chỗ để dễ rà soát.
 */
export const SESSIONS_MESSAGES = {
    /** Nhãn nút tạo session mới trong header sidebar. */
    newSession: 'Session mới',
    /** Nhãn đầy đủ (aria-label) cho nút tạo session. */
    newSessionLabel: 'Tạo session mới',
    /** Giải thích khi nút tạo bị khóa. */
    newSessionDisabledReadOnly: 'Không thể tạo session khi dữ liệu đang ở chế độ chỉ đọc.',
    /** Nhãn vùng danh sách session cho screen reader. */
    listLabel: 'Danh sách session',
    /** Trạng thái đang tải danh sách. */
    loadingLabel: 'Đang tải danh sách session…',
    /** Tiêu đề khi danh sách rỗng. */
    emptyTitle: 'Chưa có session nào',
    /** Mô tả khi danh sách rỗng. */
    emptyDescription: 'Tạo session mới để bắt đầu trò chuyện.',
    /** Tiêu đề khi tải danh sách thất bại. */
    errorTitle: 'Không tải được danh sách session',
    /** Nhãn nút thử lại. */
    retryAction: 'Thử lại',
    /** Nhãn (ẩn) cho chỉ báo session đang tạo câu trả lời. */
    generatingIndicator: 'Đang tạo phản hồi',
    /** Nhãn (aria-label) của nút mở menu thao tác trên một session. */
    actionsFor: (title: string): string => `Tùy chọn cho ${title}`,
    /** Tiêu đề hộp thoại chọn thao tác. */
    actionsTitle: 'Thao tác session',
    /** Mô tả ngắn trong hộp thoại chọn thao tác. */
    actionsDescription: 'Chọn thao tác cho session này.',
    /** Nhãn hành động đổi tên trong menu. */
    renameAction: 'Đổi tên session',
    /** Nhãn hành động xóa trong menu. */
    deleteAction: 'Xóa session',
    /** Tiêu đề hộp thoại xác nhận xóa. */
    deleteDialogTitle: 'Xóa session này?',
    /** Mô tả hộp thoại xác nhận xóa; `title` là tiêu đề session dạng văn bản thuần. */
    deleteDialogDescription: (title: string): string =>
        `"${title}" sẽ bị xóa vĩnh viễn khỏi máy này. Hành động này không thể hoàn tác.`,
    /** Nút xác nhận xóa. */
    deleteConfirm: 'Xóa session',
    /** Nút hủy xóa. */
    deleteCancel: 'Giữ lại',
    /** Nhãn ô nhập khi đổi tên inline. */
    renameLabel: 'Tên session',
    /** Thông báo tiêu đề không hợp lệ. */
    invalidTitle: 'Tiêu đề session không hợp lệ.',
    /** Gợi ý khi dữ liệu ở chế độ chỉ đọc. */
    readOnlyNote: 'Dữ liệu đang ở chế độ chỉ đọc nên không thể tạo, đổi tên hoặc xóa session.',
    /** Gợi ý khi lần ghi gần nhất thất bại. */
    writeFailingNote:
        'Không ghi được thay đổi xuống đĩa. Thao tác tạo, đổi tên và xóa đang tạm bị khóa.',
    /** Nhãn `title` (tooltip) hiển thị giờ tuyệt đối của session. */
    updatedAtTooltip: (absolute: string): string => `Cập nhật lúc ${absolute}`
} as const

/**
 * sessionErrorMessage
 *
 * Chức năng chính: map mã lỗi ổn định của Main sang câu chữ tiếng Việt cho UI.
 *
 * Không dùng `error.message` từ IPC để tránh hiển thị chi tiết nội bộ; mọi câu chữ nằm ở đây.
 *
 * @param code Mã lỗi từ `Result.error.code`.
 * @returns Câu chữ an toàn để hiển thị.
 *
 * @example
 * ```ts
 * toast.error(sessionErrorMessage('SESSION_LIMIT_REACHED'))
 * ```
 */
export function sessionErrorMessage(code: AppErrorCode): string {
    switch (code) {
        case 'SESSION_NOT_FOUND':
            return 'Session này không còn tồn tại.'
        case 'SESSION_LIMIT_REACHED':
            return 'Đã đạt số session tối đa. Hãy xóa bớt session trước khi tạo mới.'
        case 'INVALID_TITLE':
            return SESSIONS_MESSAGES.invalidTitle
        case 'STORAGE_READ_ONLY':
            return 'Dữ liệu đang ở chế độ chỉ đọc nên không thể thay đổi session.'
        case 'STORAGE_WRITE_FAILED':
            return 'Không ghi được thay đổi xuống đĩa. Vui lòng thử lại.'
        case 'STORAGE_READ_FAILED':
            return 'Không đọc được dữ liệu session đã lưu.'
        default:
            return 'Đã xảy ra lỗi không mong muốn. Vui lòng thử lại.'
    }
}
