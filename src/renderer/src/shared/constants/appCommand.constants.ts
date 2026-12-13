/**
 * Danh sách ĐÓNG các lệnh ứng dụng mà Main được phép gửi xuống Renderer (F8, A6).
 *
 * BẤT BIẾN:
 * - Renderer không bao giờ gọi ngược menu hay truyền tham số; Main chỉ gửi `{ id }`.
 * - Mọi id phải nằm trong danh sách này; id lạ bị Preload/Renderer bỏ qua và đếm.
 * - Danh sách dùng chung cho Main, Preload và Renderer (một nguồn duy nhất).
 */
export const APP_COMMAND_IDS = [
    'session.new',
    'settings.open',
    'composer.focus',
    'chat.stop',
    'session.previous',
    'session.next'
] as const

/** Id lệnh ứng dụng được phép. */
export type AppCommandId = (typeof APP_COMMAND_IDS)[number]

/** Kiểm tra một giá trị có phải id lệnh hợp lệ. */
export function isAppCommandId(value: unknown): value is AppCommandId {
    return typeof value === 'string' && (APP_COMMAND_IDS as readonly string[]).includes(value)
}

/**
 * Phím tắt mặc định, dùng `CmdOrCtrl` để Electron tự đổi theo nền tảng.
 *
 * Quyết định F8 (xem báo cáo):
 * - `Escape` chỉ là lệnh "dừng tạo câu trả lời"; Renderer chỉ thực thi khi session đang stream và
 *   không có hộp thoại mở, không đang gõ IME.
 * - Điều hướng session dùng `CmdOrCtrl+Alt+ArrowUp/ArrowDown` để không đụng cuộn/soạn thảo.
 */
export const APP_COMMAND_SHORTCUTS: Readonly<Record<AppCommandId, string>> = {
    'session.new': 'CmdOrCtrl+N',
    'settings.open': 'CmdOrCtrl+,',
    'composer.focus': 'CmdOrCtrl+L',
    'chat.stop': 'Escape',
    'session.previous': 'CmdOrCtrl+Alt+ArrowUp',
    'session.next': 'CmdOrCtrl+Alt+ArrowDown'
}
