import type { IpcMainInvokeEvent } from 'electron'

/**
 * Tiền tố URL của Renderer được tin cậy.
 *
 * - `file://`: bản đóng gói, `index.html` nạp bằng `loadFile`.
 * - `http://localhost:`: dev server của electron-vite (HMR).
 */
const TRUSTED_URL_PREFIXES = ['file://', 'http://localhost:'] as const

/**
 * assertTrustedSender
 *
 * Chức năng chính: chặn mọi IPC đến từ frame không tin cậy (theo `rules/security.md` §3).
 *
 * Kiểm tra qua `senderFrame.url`, nên không phụ thuộc `event.sender` có thể đã bị destroy.
 *
 * @param event Sự kiện `ipcMain.handle`.
 * @throws Error khi frame không xác định được hoặc URL không nằm trong danh sách tin cậy.
 *   Handler phải bắt lỗi này và trả `Result` lỗi, không để nó lọt ra Renderer.
 *
 * @example
 * ```ts
 * ipcMain.handle(IPC.CREDENTIAL_STATUS, async (event) => {
 *     assertTrustedSender(event)
 *     ...
 * })
 * ```
 */
export function assertTrustedSender(event: IpcMainInvokeEvent): void {
    let url = ''

    try {
        // `senderFrame` có thể ném lỗi nếu frame đã bị destroy.
        url = event.senderFrame?.url ?? ''
    } catch {
        throw new Error('Untrusted IPC sender')
    }

    if (!TRUSTED_URL_PREFIXES.some((prefix) => url.startsWith(prefix))) {
        throw new Error('Untrusted IPC sender')
    }
}
