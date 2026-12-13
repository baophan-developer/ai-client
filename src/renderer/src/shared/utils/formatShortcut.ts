/**
 * Hiển thị phím tắt trong tooltip/README (F8, A6).
 *
 * Electron dùng `CmdOrCtrl` trong accelerator; UI hiển thị `⌘` trên macOS và `Ctrl` ở nơi khác.
 */

/**
 * isMacPlatform
 *
 * Chức năng chính: đoán nền tảng macOS từ `navigator.platform` (inject được cho test).
 *
 * @param platform Chuỗi nền tảng (mặc định `navigator.platform`).
 * @returns `true` khi là macOS/iOS.
 */
export function isMacPlatform(platform?: string): boolean {
    const value = platform ?? (typeof navigator === 'undefined' ? '' : (navigator.platform ?? ''))
    return /Mac|iPhone|iPad|iPod/i.test(value)
}

/**
 * formatShortcut
 *
 * Chức năng chính: đổi accelerator Electron sang chuỗi hiển thị cho người dùng.
 *
 * @param accelerator Accelerator gốc (ví dụ `CmdOrCtrl+Alt+ArrowUp`).
 * @param mac Có phải macOS hay không (mặc định tự đoán).
 * @returns Chuỗi hiển thị (ví dụ `⌘+Alt+↑` hoặc `Ctrl+Alt+↑`).
 *
 * @example
 * ```ts
 * formatShortcut('CmdOrCtrl+N', false) // 'Ctrl+N'
 * formatShortcut('CmdOrCtrl+N', true)  // '⌘+N'
 * ```
 */
export function formatShortcut(accelerator: string, mac: boolean = isMacPlatform()): string {
    return accelerator
        .replace(/CmdOrCtrl|CommandOrControl/gi, mac ? '⌘' : 'Ctrl')
        .replace(/ArrowUp/g, '↑')
        .replace(/ArrowDown/g, '↓')
}
