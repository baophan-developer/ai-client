/**
 * Menu ứng dụng dựng từ một hàm THUẦN (F8, A6).
 *
 * Tách khỏi Electron để test được cấu trúc menu theo nền tảng: item, role, accelerator và việc
 * Reload/DevTools chỉ xuất hiện khi chạy unpackaged.
 */
import type { MenuItemConstructorOptions } from 'electron'
import {
    APP_COMMAND_SHORTCUTS,
    type AppCommandId
} from '../../renderer/src/shared/constants/appCommand.constants'
import { APP_MESSAGES, WORKSPACE_MENU_SHORTCUTS } from './app.constants'

/** Trạng thái cần để dựng menu. */
export interface MenuState {
    /** Nền tảng (Electron `process.platform`). */
    platform: NodeJS.Platform
    /** Chạy bản đóng gói: ẩn Reload/DevTools. */
    isPackaged: boolean
    /** Tên sản phẩm. */
    appName: string
    /** Gửi lệnh tới Renderer. */
    onCommand: (id: AppCommandId) => void
    /** Mở thư mục nhật ký (Main dựng đường dẫn). */
    onOpenLogs: () => void
    /** Hiện hộp thoại About. */
    onAbout: () => void
    /** Mở hộp thoại chọn thư mục làm việc (chạy hoàn toàn ở Main). */
    onOpenWorkspace: () => void
    /** Đóng workspace hiện tại (chạy hoàn toàn ở Main). */
    onCloseWorkspace: () => void
}

/** Item menu gửi lệnh ứng dụng. */
function commandItem(
    state: MenuState,
    label: string,
    id: AppCommandId
): MenuItemConstructorOptions {
    return {
        label,
        accelerator: APP_COMMAND_SHORTCUTS[id],
        click: () => state.onCommand(id)
    }
}

/** Menu Tệp dùng cho cả macOS và Windows/Linux. */
function fileMenu(state: MenuState): MenuItemConstructorOptions {
    return {
        label: APP_MESSAGES.menuFile,
        submenu: [
            commandItem(state, APP_MESSAGES.menuNewSession, 'session.new'),
            {
                label: APP_MESSAGES.menuOpenWorkspace,
                accelerator: WORKSPACE_MENU_SHORTCUTS.open,
                click: () => state.onOpenWorkspace()
            },
            {
                label: APP_MESSAGES.menuCloseWorkspace,
                click: () => state.onCloseWorkspace()
            },
            { type: 'separator' },
            commandItem(state, APP_MESSAGES.menuFocusComposer, 'composer.focus'),
            commandItem(state, APP_MESSAGES.menuStop, 'chat.stop'),
            { type: 'separator' },
            commandItem(state, APP_MESSAGES.menuPrevSession, 'session.previous'),
            commandItem(state, APP_MESSAGES.menuNextSession, 'session.next'),
            { type: 'separator' },
            commandItem(state, APP_MESSAGES.menuSettings, 'settings.open')
        ]
    }
}

/** Menu Sửa bằng role chuẩn của Electron (hoạt động cả trong ô nhập). */
function editMenu(): MenuItemConstructorOptions {
    return {
        label: APP_MESSAGES.menuEdit,
        submenu: [
            { role: 'undo', label: APP_MESSAGES.menuEditUndo },
            { role: 'redo', label: APP_MESSAGES.menuEditRedo },
            { type: 'separator' },
            { role: 'cut', label: APP_MESSAGES.menuEditCut },
            { role: 'copy', label: APP_MESSAGES.menuEditCopy },
            { role: 'paste', label: APP_MESSAGES.menuEditPaste },
            { role: 'selectAll', label: APP_MESSAGES.menuEditSelectAll }
        ]
    }
}

/** Menu Hiển thị: zoom + (chỉ ở dev) Reload/DevTools. */
function viewMenu(state: MenuState): MenuItemConstructorOptions {
    const developmentItems: MenuItemConstructorOptions[] = state.isPackaged
        ? []
        : [
              { type: 'separator' },
              { role: 'reload', label: APP_MESSAGES.menuViewReload },
              { role: 'toggleDevTools', label: APP_MESSAGES.menuViewDevTools }
          ]

    return {
        label: APP_MESSAGES.menuView,
        submenu: [
            { role: 'resetZoom', label: APP_MESSAGES.menuViewZoomReset },
            { role: 'zoomIn', label: APP_MESSAGES.menuViewZoomIn },
            { role: 'zoomOut', label: APP_MESSAGES.menuViewZoomOut },
            ...developmentItems
        ]
    }
}

/** Menu Cửa sổ. */
function windowMenu(state: MenuState): MenuItemConstructorOptions {
    const items: MenuItemConstructorOptions[] = [
        { role: 'minimize', label: APP_MESSAGES.menuWindowMinimize },
        { role: 'close', label: APP_MESSAGES.menuWindowClose }
    ]
    if (state.platform === 'darwin') items.unshift({ role: 'front' })

    return { label: APP_MESSAGES.menuWindow, submenu: items }
}

/** Menu Trợ giúp. */
function helpMenu(state: MenuState): MenuItemConstructorOptions {
    return {
        label: APP_MESSAGES.menuHelp,
        submenu: [
            {
                label: APP_MESSAGES.menuHelpLogs,
                click: () => state.onOpenLogs()
            },
            {
                label: APP_MESSAGES.menuHelpAbout,
                click: () => state.onAbout()
            }
        ]
    }
}

/** Menu ứng dụng macOS: item chuẩn + role ẩn/thoát (Quit đi qua before-quit). */
function macAppMenu(state: MenuState): MenuItemConstructorOptions {
    return {
        label: state.appName,
        submenu: [
            { label: APP_MESSAGES.menuHelpAbout, click: () => state.onAbout() },
            { type: 'separator' },
            { role: 'services' },
            { type: 'separator' },
            { role: 'hide' },
            { role: 'hideOthers' },
            { role: 'unhide' },
            { type: 'separator' },
            { role: 'quit', label: APP_MESSAGES.menuQuit }
        ]
    }
}

/**
 * buildMenuTemplate
 *
 * Chức năng chính: dựng template menu theo nền tảng và chế độ chạy.
 *
 * @param state Nền tảng, chế độ đóng gói, tên app và các callback lệnh.
 * @returns Template cho `Menu.buildFromTemplate`.
 *
 * @example
 * ```ts
 * const template = buildMenuTemplate({ platform: process.platform, isPackaged: app.isPackaged, appName: PRODUCT_NAME, ... })
 * Menu.setApplicationMenu(Menu.buildFromTemplate(template))
 * ```
 */
export function buildMenuTemplate(state: MenuState): MenuItemConstructorOptions[] {
    const menus: MenuItemConstructorOptions[] = [fileMenu(state), editMenu(), viewMenu(state)]

    if (state.platform === 'darwin') {
        menus.unshift(macAppMenu(state))
    }

    menus.push(windowMenu(state), helpMenu(state))
    return menus
}
