/**
 * Hộp thoại About (F8, A6).
 *
 * Chỉ hiển thị tên sản phẩm, phiên bản, phiên bản Electron/Chromium/Node và nơi xem giấy phép; không
 * có đường dẫn dữ liệu hay thông tin người dùng.
 */
import { APP_MESSAGES } from './app.constants'

/** Thông tin About. */
export interface AboutInfo {
    /** Tên sản phẩm. */
    appName: string
    /** Phiên bản app. */
    version: string
    /** Phiên bản Electron. */
    electron: string
    /** Phiên bản Chromium. */
    chrome: string
    /** Phiên bản Node. */
    node: string
    /** Có phải bản đóng gói không. */
    isPackaged: boolean
}

/** Giao diện dialog tối thiểu cần dùng. */
export interface AboutDialog {
    showMessageBox(options: {
        type: 'info'
        title: string
        message: string
        detail: string
        buttons: string[]
        noLink: boolean
    }): Promise<unknown>
}

/**
 * buildAboutMessage
 *
 * Chức năng chính: tạo nội dung About thuần (test được, không cần Electron).
 *
 * @param info Thông tin phiên bản.
 * @returns Chuỗi nhiều dòng.
 *
 * @example
 * ```ts
 * buildAboutMessage(info) // 'MintCode Agent 1.0.0\nElectron …'
 * ```
 */
export function buildAboutMessage(info: AboutInfo): string {
    const lines = [
        `${info.appName} ${info.version}`,
        ...(info.isPackaged ? [] : [APP_MESSAGES.developmentBuild]),
        '',
        `Electron ${info.electron}`,
        `Chromium ${info.chrome}`,
        `Node ${info.node}`,
        '',
        APP_MESSAGES.licensesNote
    ]

    return lines.join('\n')
}

/**
 * showAboutDialog
 *
 * Chức năng chính: hiện hộp thoại About.
 *
 * @param dialog Nguồn dialog (`dialog` của Electron hoặc bản giả).
 * @param info Thông tin phiên bản.
 * @returns Promise hoàn tất khi người dùng đóng.
 */
export async function showAboutDialog(dialog: AboutDialog, info: AboutInfo): Promise<void> {
    await dialog.showMessageBox({
        type: 'info',
        title: APP_MESSAGES.aboutTitle,
        message: info.appName,
        detail: buildAboutMessage(info),
        buttons: [APP_MESSAGES.dismiss],
        noLink: true
    })
}
