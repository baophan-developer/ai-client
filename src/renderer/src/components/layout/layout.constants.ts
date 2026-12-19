import type { CredentialTone } from '@/components/common/credentialStatus'

/**
 * Câu chữ của app shell (header, sidebar).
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
    /** Nhãn nút ẩn cột Session. */
    collapseAction: 'Ẩn thanh bên'
} as const
