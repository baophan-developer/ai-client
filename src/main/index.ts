import { app, shell, BrowserWindow } from 'electron'
import { join } from 'path'
import { electronApp, optimizer, is } from '@electron-toolkit/utils'
import icon from '../../resources/icon.png?asset'
import { registerAiIpc } from './ipc/ai.ipc'
import { registerChatIpc } from './ipc/chat.ipc'
import { registerCredentialIpc } from './ipc/credential.ipc'
import { registerExternalIpc } from './ipc/external.ipc'
import { registerSessionIpc } from './ipc/session.ipc'
import { registerSettingsIpc } from './ipc/settings.ipc'
import { registerStorageIpc } from './ipc/storage.ipc'
import { registerStreamIpc } from './ipc/stream.ipc'
import { getStreamManager } from './services/ai/stream.provider'
import { getChatService, shutdownChatStreams } from './services/chat/chat.provider'
import { flushStorage, initializeStorage } from './services/storage/storage.provider'

function createWindow(): void {
    // Create the browser window.
    const mainWindow = new BrowserWindow({
        width: 1800,
        height: 1200,
        show: false,
        autoHideMenuBar: true,
        ...(process.platform === 'linux' ? { icon } : {}),
        webPreferences: {
            preload: join(__dirname, '../preload/index.js'),
            // Hardening bắt buộc theo `.agent/rules/security.md` §1. Preload chỉ dùng
            // `contextBridge` + `ipcRenderer` nên chạy được trong sandbox.
            contextIsolation: true,
            nodeIntegration: false,
            sandbox: true
        }
    })

    mainWindow.on('ready-to-show', () => {
        mainWindow.show()
    })

    // Chỉ link https mới được mở ra trình duyệt hệ thống; mọi cửa sổ khác bị từ chối.
    mainWindow.webContents.setWindowOpenHandler((details) => {
        if (details.url.startsWith('https://')) void shell.openExternal(details.url)
        return { action: 'deny' }
    })

    // Không cho Renderer điều hướng sang nội dung khác (kể cả nội dung do AI sinh ra ở F7).
    mainWindow.webContents.on('will-navigate', (event) => event.preventDefault())

    // HMR for renderer base on electron-vite cli.
    // Load the remote URL for development or the local html file for production.
    if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
        mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL'])
    } else {
        mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
    }
}

// This method will be called when Electron has finished
// initialization and is ready to create browser windows.
// Some APIs can only be used after this event occurs.
app.whenReady().then(async () => {
    // Set app user model id for windows
    electronApp.setAppUserModelId('com.electron')

    // Default open or close DevTools by F12 in development
    // and ignore CommandOrControl + R in production.
    // see https://github.com/alex8088/electron-toolkit/tree/master/packages/utils
    app.on('browser-window-created', (_, window) => {
        optimizer.watchWindowShortcuts(window)
    })

    // F4: phục hồi dữ liệu trên đĩa TRƯỚC khi mở cửa sổ để Renderer đọc được preferences/banner
    // ngay từ frame đầu tiên. Hàm này không bao giờ ném lỗi: lỗi lưu trữ quy về trạng thái an toàn.
    try {
        await initializeStorage()
    } catch (error: unknown) {
        // Phòng thủ cuối: lỗi lưu trữ không bao giờ được chặn việc mở cửa sổ.
        console.error(
            '[main] storage init failed:',
            error instanceof Error ? error.name : typeof error
        )
    }

    // Đăng ký handler credential một lần cho cả vòng đời app.
    registerCredentialIpc()
    // Đăng ký handler AI (chat không streaming + kiểm tra kết nối) một lần cho cả vòng đời app.
    registerAiIpc()
    // Đăng ký handler streaming: bắt đầu/hủy luồng; sự kiện đi qua `webContents.send`.
    registerStreamIpc()
    // Đăng ký handler preferences và trạng thái lưu trữ (F4).
    registerSettingsIpc()
    registerStorageIpc()
    // Đăng ký handler session: list/create/rename/delete/get + sự kiện thay đổi (F5).
    registerSessionIpc()
    // Đăng ký handler chat (F6) và tạo sớm orchestrator để hook xóa session được đăng ký trước.
    registerChatIpc()
    // Đăng ký DUY NHẤT kênh mở liên kết ngoài (F7): validate lại URL ở Main rồi mới openExternal.
    registerExternalIpc()
    getChatService()

    createWindow()

    app.on('activate', function () {
        // On macOS it's common to re-create a window in the app when the
        // dock icon is clicked and there are no other windows open.
        if (BrowserWindow.getAllWindows().length === 0) createWindow()
    })
})

/**
 * Chặn thoát một lần để kịp dọn dữ liệu.
 *
 * Thứ tự: hủy mọi luồng streaming (F3) → flush dữ liệu đang chờ có trần thời gian (F4) → thoát.
 * Nhờ cờ `isShuttingDown`, lần `app.quit()` thứ hai đi qua ngay và không tranh chấp với lần đầu.
 */
let isShuttingDown = false

app.on('before-quit', (event) => {
    if (isShuttingDown) return

    event.preventDefault()
    isShuttingDown = true

    void (async () => {
        // Thứ tự bắt buộc: hủy + ghi `interrupted` cho các luồng chat (F6) → đóng upstream còn lại
        // (F3) → flush dữ liệu đang chờ (F4) → thoát. Mọi bước đều có trần thời gian.
        try {
            await shutdownChatStreams()
        } catch {
            // Không được chặn thoát vì một luồng hỏng.
        }

        getStreamManager().dispose()

        await flushStorage().catch(() => 'failed' as const)
        app.quit()
    })()
})

// Quit when all windows are closed, except on macOS. There, it's common
// for applications and their menu bar to stay active until the user quits
// explicitly with Cmd + Q.
app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
        app.quit()
    }
})
