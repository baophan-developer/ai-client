import type { CredentialTone } from '@/components/common/credentialStatus'

/**
 * Câu chữ của app shell (header, sidebar, khung chat).
 *
 * Theo `design-system/SKILL.md` §9, UI copy tiếng Việt được gom một chỗ để dễ rà soát và dịch.
 */

/** Câu chữ trên header toàn cục. */
export const LAYOUT_MESSAGES = {
    /** Nhãn nút mở trang Cài đặt. */
    settingsAction: 'Cài đặt',
    /** Nhãn quay lại workspace từ Cài đặt. */
    backToWorkspaceAction: 'Quay lại Workspace',
    /** Chữ trên màn hình chờ trong lúc nạp preferences đã lưu (F4). */
    splashLoading: 'Đang nạp cài đặt…'
} as const

/** Nhãn trạng thái API Key rút gọn trên header (khác nhãn đầy đủ của badge trong Settings). */
export const HEADER_STATUS_LABELS: Record<CredentialTone, string> = {
    configured: 'Đã lưu khóa',
    missing: 'Chưa kết nối khóa',
    blocked: 'Thiếu kho mã hóa',
    loading: 'Đang kiểm tra'
}

/** Câu chữ của sidebar session. */
export const SIDEBAR_MESSAGES = {
    /** Tiêu đề khu vực session. */
    title: 'Sessions Chat',
    /** Tiêu đề trạng thái rỗng. */
    emptyTitle: 'Chưa có session nào',
    /** Mô tả trạng thái rỗng. */
    emptyDescription: 'Các cuộc trò chuyện sẽ xuất hiện ở đây khi bạn bắt đầu.'
} as const

/** Câu chữ của khung chat. */
export const CHAT_PANEL_MESSAGES = {
    /** Tiêu đề thanh trên của khung chat. */
    title: 'Cuộc trò chuyện mới',
    /** Nhãn trạng thái chưa có session. */
    emptyStatus: 'Chưa có session',
    /** Tiêu đề khi đã có API Key nhưng chưa có tin nhắn. */
    emptyTitle: 'Chưa có cuộc trò chuyện nào',
    /** Mô tả trạng thái rỗng. */
    emptyDescription: 'Session và tin nhắn sẽ hiển thị ở đây.',
    /** Tiêu đề khi chưa cấu hình API Key. */
    noKeyTitle: 'Chưa kết nối API Key',
    /** Mô tả khi chưa cấu hình API Key. */
    noKeyDescription: 'Thêm NVIDIA API Key trong Cài đặt để bắt đầu trò chuyện.',
    /** Tiêu đề khi OS thiếu kho mã hóa an toàn. */
    secureStorageTitle: 'Thiếu kho mã hóa an toàn',
    /** Mô tả khi OS thiếu kho mã hóa an toàn. */
    secureStorageDescription: 'Ứng dụng không thể lưu API Key an toàn trên máy này.',
    /** Nhãn nút mở Cài đặt từ trạng thái rỗng. */
    noKeyAction: 'Mở Cài đặt',
    /** Đang đọc trạng thái credential. */
    checkingKey: 'Đang kiểm tra API Key…',
    /** Nhãn khu vực soạn tin nhắn sẽ được bật sau. */
    composerTitle: 'Khu vực soạn tin nhắn',
    /** Mô tả khu vực soạn tin nhắn. */
    composerDescription: 'Sẽ hoạt động khi tính năng trò chuyện được bật.',
    /** Gợi ý phím tắt của composer. */
    composerHint: 'Enter để gửi · Shift+Enter xuống dòng'
} as const
