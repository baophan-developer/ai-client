/**
 * Gửi lệnh ứng dụng từ Main tới ĐÚNG cửa sổ đang focus (F8, A6).
 *
 * Renderer không thể gọi ngược, không truyền tham số; chỉ id trong allowlist được phát.
 */
import { BrowserWindow } from 'electron'
import {
    isAppCommandId,
    type AppCommandId
} from '../../renderer/src/shared/constants/appCommand.constants'
import type { AppCommandEvent } from '../../renderer/src/shared/types/appCommand'
import { IPC } from '../ipc/channels'
import { logger } from '../services/logger/logger.service'

/** Lấy cửa sổ đang focus (inject để test không cần Electron). */
export type FocusedWindowGetter = () => BrowserWindow | null

/**
 * sendAppCommand
 *
 * Chức năng chính: phát `{ id }` tới webContents của cửa sổ đang focus.
 *
 * @param id Id lệnh (đã là union type; vẫn kiểm tra runtime phòng lỗi lập trình).
 * @param getFocusedWindow Cách lấy cửa sổ focus.
 * @returns `true` khi đã gửi, `false` khi không có cửa sổ hoặc id lạ.
 *
 * @example
 * ```ts
 * sendAppCommand('session.new')
 * ```
 */
export function sendAppCommand(
    id: AppCommandId,
    getFocusedWindow: FocusedWindowGetter = () => BrowserWindow.getFocusedWindow()
): boolean {
    if (!isAppCommandId(id)) {
        logger.warn('app.commands', 'unknown_command')
        return false
    }

    const window = getFocusedWindow()
    if (!window || window.isDestroyed()) return false

    const event: AppCommandEvent = { id }

    try {
        window.webContents.send(IPC.APP_COMMAND, event)
        return true
    } catch {
        logger.warn('app.commands', 'send_failed')
        return false
    }
}
