/**
 * Tạo và gia cố cửa sổ chính (F8, A1/A5/A6).
 *
 * BẤT BIẾN (kiểm tra bởi guard test):
 * - `contextIsolation: true`, `sandbox: true`, `nodeIntegration: false`, `webviewTag: false`,
 *   `webSecurity: true`, `allowRunningInsecureContent: false`, các cờ Node trong worker/subframe tắt.
 * - `setWindowOpenHandler` từ chối mọi cửa sổ mới (không mở link từ nội dung AI); `will-navigate`,
 *   `will-redirect`, `will-attach-webview` đều bị chặn.
 * - Permission của session mặc định bị TỪ CHỐI, chỉ cho phép `clipboard-sanitized-write` (cần cho nút
 *   sao chép mã của F7) — đây là allowlist tối thiểu có lý do.
 * - Cửa sổ chỉ hiện ở `ready-to-show` để tránh nháy trắng; nền theo theme đã lưu.
 */
import { BrowserWindow, type Rectangle } from 'electron'
import { WINDOW_MIN_HEIGHT, WINDOW_MIN_WIDTH, WINDOW_BACKGROUND_COLORS } from './app.constants'
import type { DidFailLoadDetails, RenderProcessGoneDetails } from './renderer-guard'
import { join } from 'node:path'

/** Quyền session được phép duy nhất (nút sao chép mã của F7 dùng Clipboard API). */
export const ALLOWED_SESSION_PERMISSIONS = ['clipboard-sanitized-write'] as const

/** Kiểm tra một quyền session có nằm trong allowlist tối thiểu. */
export function isSessionPermissionAllowed(permission: string): boolean {
    return (ALLOWED_SESSION_PERMISSIONS as readonly string[]).includes(permission)
}

/** Màu nền cửa sổ theo theme đã lưu (light mặc định). */
export function windowBackgroundColor(theme: string | undefined): string {
    return theme === 'navy' ? WINDOW_BACKGROUND_COLORS.navy : WINDOW_BACKGROUND_COLORS.light
}

/** Tùy chọn `webPreferences` đã gia cố; export để guard test so khớp chính xác. */
export function createHardenedWebPreferences(preloadPath: string): Electron.WebPreferences {
    return {
        preload: preloadPath,
        contextIsolation: true,
        sandbox: true,
        nodeIntegration: false,
        nodeIntegrationInWorker: false,
        nodeIntegrationInSubFrames: false,
        webSecurity: true,
        allowRunningInsecureContent: false,
        webviewTag: false,
        experimentalFeatures: false
    }
}

/** Tùy chọn tạo cửa sổ chính. */
export interface CreateMainWindowOptions {
    /** Bounds khởi tạo đã validate với màn hình hiện tại. */
    bounds: Rectangle
    /** Khôi phục trạng thái maximize. */
    isMaximized: boolean
    /** Màu nền theo theme. */
    backgroundColor: string
    /** Đường dẫn preload tuyệt đối (Main tự dựng). */
    preloadPath: string
    /** Icon Linux (tùy chọn). */
    icon?: Electron.NativeImage | string
    /** Nạp nội dung (dev URL hoặc file đóng gói). */
    loadContent: (window: BrowserWindow) => void
    /** Renderer biến mất. */
    onRenderProcessGone: (details: RenderProcessGoneDetails) => void
    /** Renderer không phản hồi. */
    onUnresponsive: () => void
    /** Renderer phản hồi lại. */
    onResponsive: () => void
    /** Khung chính tải lỗi. */
    onDidFailLoad: (details: DidFailLoadDetails) => void
}

/**
 * hardenWindow
 *
 * Chức năng chính: gắn toàn bộ guard điều hướng/quyền cho một cửa sổ.
 *
 * @param window Cửa sổ cần gia cố.
 */
export function hardenWindow(window: BrowserWindow): void {
    const contents = window.webContents

    contents.setWindowOpenHandler(() => ({ action: 'deny' }))
    contents.on('will-navigate', (event) => event.preventDefault())
    contents.on('will-redirect', (event) => event.preventDefault())
    contents.on('will-attach-webview', (event) => event.preventDefault())

    const session = contents.session
    session.setPermissionRequestHandler((_webContents, permission, callback) => {
        callback(isSessionPermissionAllowed(permission))
    })
    session.setPermissionCheckHandler((_webContents, permission) =>
        isSessionPermissionAllowed(permission)
    )
    session.setDevicePermissionHandler(() => false)
}

/**
 * createMainWindow
 *
 * Chức năng chính: tạo cửa sổ chính đã gia cố, nối sự kiện sự cố Renderer và nạp nội dung.
 *
 * @param options Bounds, theme, preload, loader và callback sự cố.
 * @returns Cửa sổ đã cấu hình.
 *
 * @example
 * ```ts
 * const window = createMainWindow({ bounds, isMaximized, backgroundColor, preloadPath, loadContent, ... })
 * ```
 */
export function createMainWindow(options: CreateMainWindowOptions): BrowserWindow {
    const { bounds } = options

    const window = new BrowserWindow({
        x: bounds.x,
        y: bounds.y,
        width: bounds.width,
        height: bounds.height,
        minWidth: WINDOW_MIN_WIDTH,
        minHeight: WINDOW_MIN_HEIGHT,
        show: false,
        autoHideMenuBar: true,
        backgroundColor: options.backgroundColor,
        icon: join(__dirname, '../../resources/dog-agent.png'),
        ...(process.platform === 'linux' && options.icon ? { icon: options.icon } : {}),
        webPreferences: createHardenedWebPreferences(options.preloadPath)
    })

    hardenWindow(window)

    window.once('ready-to-show', () => {
        if (options.isMaximized) window.maximize()
        window.show()
    })

    window.webContents.on('render-process-gone', (_event, details) => {
        options.onRenderProcessGone({ reason: String(details.reason) })
    })
    window.webContents.on('unresponsive', () => options.onUnresponsive())
    window.webContents.on('responsive', () => options.onResponsive())
    window.webContents.on(
        'did-fail-load',
        (_event, errorCode, _errorDescription, _url, isMainFrame) => {
            options.onDidFailLoad({ errorCode, isMainFrame })
        }
    )

    options.loadContent(window)

    return window
}
