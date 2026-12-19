/**
 * Điểm vào của Main process (F8 hoàn thiện F0–F7).
 *
 * Trách nhiệm:
 * - Danh tính app (Dog Agent / com.mintcode.agent) và tách dữ liệu dev/production.
 * - Single-instance lock trước khi chạm dữ liệu; cửa sổ đang mở được focus/khôi phục.
 * - Log file có xoay vòng, xử lý lỗi nghiêm trọng, guard Renderer crash/treo/tải lỗi.
 * - Đăng ký toàn bộ IPC (đã bỏ bề mặt `stream:*` không dùng từ F3) và menu/lệnh ứng dụng.
 * - Trình tự thoát duy nhất, có trần thời gian: abort stream → flush dữ liệu → window state.
 *
 * Thứ tự khởi động có chủ đích: tách userData (dev) → single-instance → logging → error handlers →
 * storage → IPC → menu → window. Không bước nào được tạo cửa sổ trước khi dữ liệu sẵn sàng.
 */
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { app, BrowserWindow, dialog, Menu, screen, shell } from 'electron'
import { electronApp, is, optimizer } from '@electron-toolkit/utils'
import dogIcon from '../../resources/dog-agent.png?asset'
import { showAboutDialog } from './app/about'
import {
    APP_ID,
    APP_MESSAGES,
    PRODUCT_NAME,
    QUIT_STEP_TIMEOUT_MS,
    WINDOW_STATE_SCHEMA_VERSION
} from './app/app.constants'
import { sendAppCommand } from './app/commands'
import {
    createFatalErrorHandler,
    createRejectionTracker,
    installProcessErrorHandlers,
    type FatalAction
} from './app/error-handling'
import { isExpectedProductionUserDataPath, resolveUserDataPath } from './app/identity'
import { installAppLogging, logStartupProfile } from './app/logging'
import { buildMenuTemplate } from './app/menu'
import { createQuitSequence, type QuitSequence } from './app/quit'
import { createErrorId, errorKindOf } from './app/redaction'
import {
    createRendererGuard,
    type CrashChoice,
    type UnresponsiveChoice
} from './app/renderer-guard'
import { createMainWindow, windowBackgroundColor } from './app/window'
import {
    createWindowStatePersistence,
    createWindowStateStore,
    resolveInitialWindowState,
    type WindowState,
    type WindowStateStore
} from './app/window-state'
import { registerAiIpc } from './ipc/ai.ipc'
import { registerAttachmentsIpc } from './ipc/attachments.ipc'
import { registerChatIpc } from './ipc/chat.ipc'
import { registerCredentialIpc } from './ipc/credential.ipc'
import { registerDiagnosticsIpc } from './ipc/diagnostics.ipc'
import { registerExternalIpc } from './ipc/external.ipc'
import { registerSessionIpc } from './ipc/session.ipc'
import { registerSettingsIpc } from './ipc/settings.ipc'
import { registerStorageIpc } from './ipc/storage.ipc'
import { registerWorkspaceIpc } from './ipc/workspace.ipc'
import { getStreamManager } from './services/ai/stream.provider'
import { getChatService, shutdownChatStreams } from './services/chat/chat.provider'
import {
    disposeAttachments,
    getAttachmentService,
    initializeAttachments
} from './services/attachments/attachment.provider'
import { logger } from './services/logger/logger.service'
import {
    flushStorage,
    initializeStorage,
    getStorageRuntime
} from './services/storage/storage.provider'
import {
    disposeWorkspace,
    getWorkspaceService,
    initializeWorkspace,
    selectWorkspaceWithDialog
} from './services/workspace/workspace.provider'

/** Cửa sổ chính hiện tại (một cửa sổ, F0). */
let mainWindow: BrowserWindow | null = null
/** Store trạng thái cửa sổ (F8). */
let windowStateStore: WindowStateStore | null = null
/** Trạng thái cửa sổ đã đọc lúc khởi động. */
let savedWindowState: WindowState | null = null
/** Chuỗi thoát duy nhất. */
let quitSequence: QuitSequence | null = null
/** Đang trong trình tự thoát. */
let isQuitting = false
/** Thư mục log do Main dựng (dùng cho menu Help). */
let logsDirectory = ''
/** Đã chạy xong bước khởi động (dùng để bỏ qua `activate` đến quá sớm). */
let hasStarted = false

// ─────────────────────────── Tách dữ liệu dev/production ───────────────────────────
// Phải chạy TRƯỚC `app.ready` và trước mọi thao tác đọc/ghi dữ liệu.
const isDevProfile = !app.isPackaged
if (isDevProfile) {
    const devUserDataPath = resolveUserDataPath(app.getPath('userData'), false)
    try {
        mkdirSync(devUserDataPath, { recursive: true })
        app.setPath('userData', devUserDataPath)
    } catch {
        // Không tạo được thư mục dev: vẫn tiếp tục với đường dẫn mặc định, sẽ log sau khi bật logging.
    }
}

// ─────────────────────────── Single instance ───────────────────────────
if (!app.requestSingleInstanceLock()) {
    // Không có lock: thoát ngay, KHÔNG chạm dữ liệu, KHÔNG tạo cửa sổ.
    app.quit()
} else {
    bootstrap()
}

/** Đăng ký vòng đời và bắt đầu khi Electron sẵn sàng. */
function bootstrap(): void {
    app.on('second-instance', () => {
        if (!mainWindow || mainWindow.isDestroyed()) return
        if (mainWindow.isMinimized()) mainWindow.restore()
        mainWindow.show()
        mainWindow.focus()
    })

    app.on('activate', () => {
        if (hasStarted && BrowserWindow.getAllWindows().length === 0) createWindow()
    })

    app.on('window-all-closed', () => {
        // Windows/Linux: thoát khi cửa sổ cuối đóng. macOS: app tiếp tục sống (chuẩn nền tảng).
        if (process.platform !== 'darwin') app.quit()
    })

    app.on('before-quit', onBeforeQuit)

    if (is.dev) {
        process.on('SIGINT', () => app.quit())
        process.on('SIGTERM', () => app.quit())
    }

    void app
        .whenReady()
        .then(start)
        .catch((error: unknown) => {
            logger.error('app', 'startup_failed', { kind: errorKindOf(error) })
            app.exit(1)
        })
}

/** Chạy toàn bộ bước khởi động sau `ready`. */
async function start(): Promise<void> {
    const userDataPath = app.getPath('userData')

    // 1) Logging: file (mọi chế độ) + console (dev).
    logsDirectory = installAppLogging({ userDataPath, isPackaged: app.isPackaged }).logsDirectory

    // 2) Danh tính Windows.
    electronApp.setAppUserModelId(APP_ID)

    if (app.isPackaged && !isExpectedProductionUserDataPath(userDataPath)) {
        // Chỉ log loại: đổi tên sản phẩm sẽ làm mồ côi dữ liệu cũ.
        logger.warn('app', 'unexpected_user_data_name')
    }

    // 3) Trạng thái cửa sổ (file riêng, có schema riêng).
    windowStateStore = createWindowStateStore({
        persistence: createWindowStatePersistence(userDataPath, logger),
        logger
    })
    savedWindowState = await windowStateStore.load()

    // 4) Trình tự thoát duy nhất.
    quitSequence = createQuitSequence({
        logger,
        timeoutMs: QUIT_STEP_TIMEOUT_MS,
        steps: [
            { name: 'chat.shutdown', run: () => shutdownChatStreams() },
            { name: 'attachments.dispose', run: () => disposeAttachments() },
            { name: 'workspace.dispose', run: () => disposeWorkspace() },
            { name: 'storage.flush', run: () => flushStorage() },
            {
                name: 'window-state.flush',
                run: async () => {
                    persistWindowState()
                    await windowStateStore?.flush()
                }
            },
            { name: 'stream-manager.dispose', run: () => getStreamManager().dispose() }
        ]
    })

    // 5) Xử lý lỗi nghiêm trọng + unhandled rejection.
    installFatalHandling()

    // 6) Dữ liệu: phục hồi trước khi mở cửa sổ.
    try {
        await initializeStorage()
    } catch (error: unknown) {
        logger.error('app', 'storage_init_failed', { kind: errorKindOf(error) })
    }

    // 6b) Khôi phục workspace cuối trước khi Renderer hỏi (F9, D11).
    await initializeWorkspace()
    // 6c) Nạp hồ sơ đồng ý gửi nội dung tệp (F10).
    await initializeAttachments()

    // 7) IPC: chỉ các kênh còn dùng. Bề mặt `stream:*` của F3 đã bị bỏ (A7).
    registerCredentialIpc()
    registerAiIpc()
    registerSettingsIpc()
    registerStorageIpc()
    registerSessionIpc()
    registerChatIpc()
    registerExternalIpc()
    registerDiagnosticsIpc()
    registerWorkspaceIpc()
    registerAttachmentsIpc()
    getChatService()

    // 8) Menu + cửa sổ.
    installMenu()
    createWindow()

    logStartupProfile(logger, {
        isPackaged: app.isPackaged,
        isDevProfile,
        version: app.getVersion()
    })

    hasStarted = true
}

/** Cài handler lỗi nghiêm trọng và unhandled rejection cho toàn tiến trình. */
function installFatalHandling(): void {
    const fatal = createFatalErrorHandler({
        logger,
        cleanupTimeoutMs: QUIT_STEP_TIMEOUT_MS,
        cleanup: async () => {
            persistWindowState()
            await shutdownChatStreams()
            await disposeAttachments()
            await disposeWorkspace()
            await flushStorage()
            await windowStateStore?.flush()
        },
        promptFatal: async (errorId: string): Promise<FatalAction> => {
            const { response } = await dialog.showMessageBox({
                type: 'error',
                title: APP_MESSAGES.fatalTitle,
                message: APP_MESSAGES.fatalMessage,
                detail: `Mã lỗi: ${errorId}`,
                buttons: [APP_MESSAGES.restart, APP_MESSAGES.quit],
                defaultId: 0,
                cancelId: 1,
                noLink: true
            })
            return response === 0 ? 'restart' : 'quit'
        },
        exit: (action: FatalAction) => {
            if (action === 'restart') app.relaunch()
            app.exit(1)
        }
    })

    installProcessErrorHandlers({
        fatal,
        logger,
        tracker: createRejectionTracker({}),
        onRejected: () => showRepeatedErrorNotice()
    })
}

/** Nhắc người dùng khi lỗi nền lặp lại nhiều lần (không chặn app). */
function showRepeatedErrorNotice(): void {
    void dialog
        .showMessageBox({
            type: 'warning',
            title: APP_MESSAGES.repeatedErrorTitle,
            message: APP_MESSAGES.repeatedErrorMessage,
            buttons: [APP_MESSAGES.dismiss, APP_MESSAGES.openLogs],
            defaultId: 0,
            cancelId: 0,
            noLink: true
        })
        .then(({ response }) => {
            if (response === 1) void shell.openPath(logsDirectory)
        })
        .catch(() => undefined)
}

/** Dựng menu ứng dụng (template thuần + callback Main). */
function installMenu(): void {
    const template = buildMenuTemplate({
        platform: process.platform,
        isPackaged: app.isPackaged,
        appName: PRODUCT_NAME,
        onCommand: (id) => {
            sendAppCommand(id)
        },
        onOpenLogs: () => {
            void shell.openPath(logsDirectory)
        },
        onAbout: () => {
            void showAboutDialog(dialog, {
                appName: PRODUCT_NAME,
                version: app.getVersion(),
                electron: process.versions.electron,
                chrome: process.versions.chrome,
                node: process.versions.node,
                isPackaged: app.isPackaged
            })
        },
        onOpenWorkspace: () => {
            void selectWorkspaceWithDialog()
        },
        onCloseWorkspace: () => {
            void getWorkspaceService().close()
        }
    })

    Menu.setApplicationMenu(Menu.buildFromTemplate(template))
}

/** Ảnh chụp trạng thái cửa sổ hiện tại (không log gì). */
function captureWindowState(): WindowState | null {
    if (!mainWindow || mainWindow.isDestroyed() || mainWindow.isMinimized()) return null

    const isMaximized = mainWindow.isMaximized()
    const bounds = isMaximized ? mainWindow.getNormalBounds() : mainWindow.getBounds()

    return {
        schemaVersion: WINDOW_STATE_SCHEMA_VERSION,
        bounds,
        isMaximized
    }
}

/** Ghi trạng thái cửa sổ (debounce trong store). */
function persistWindowState(): void {
    const state = captureWindowState()
    if (state) windowStateStore?.save(state)
}

/** Câu trả lời cho dialog khi Renderer sự cố. */
async function confirmCrash(): Promise<CrashChoice> {
    const { response } = await dialog.showMessageBox({
        type: 'error',
        title: APP_MESSAGES.rendererCrashTitle,
        message: APP_MESSAGES.rendererCrashMessage,
        buttons: [APP_MESSAGES.reload, APP_MESSAGES.quit],
        defaultId: 0,
        cancelId: 1,
        noLink: true
    })
    return response === 0 ? 'reload' : 'quit'
}

/** Câu trả lời cho dialog khi Renderer treo. */
async function confirmUnresponsive(): Promise<UnresponsiveChoice> {
    const { response } = await dialog.showMessageBox({
        type: 'warning',
        title: APP_MESSAGES.unresponsiveTitle,
        message: APP_MESSAGES.unresponsiveMessage,
        buttons: [APP_MESSAGES.wait, APP_MESSAGES.reload],
        defaultId: 0,
        cancelId: 0,
        noLink: true
    })
    return response === 1 ? 'reload' : 'wait'
}

/** Tạo cửa sổ chính với trạng thái đã lưu, theme hiện tại và guard Renderer. */
function createWindow(): void {
    const initial = resolveInitialWindowState(savedWindowState, screen.getAllDisplays())
    const backgroundColor = windowBackgroundColor(getStorageRuntime().preferences.get().theme)

    const guard = createRendererGuard({
        logger,
        reload: () => {
            if (mainWindow && !mainWindow.isDestroyed()) mainWindow.reload()
        },
        exit: () => app.quit(),
        confirmCrash,
        confirmUnresponsive
    })

    const window = createMainWindow({
        bounds: initial.bounds,
        isMaximized: initial.isMaximized,
        backgroundColor,
        preloadPath: join(__dirname, '../preload/index.js'),
        ...(process.platform === 'linux' ? { dogIcon } : {}),
        loadContent: (target) => {
            if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
                void target.loadURL(process.env['ELECTRON_RENDERER_URL'])
            } else {
                void target.loadFile(join(__dirname, '../renderer/index.html'))
            }
        },
        onRenderProcessGone: guard.handleRenderProcessGone,
        onUnresponsive: guard.handleUnresponsive,
        onResponsive: guard.handleResponsive,
        onDidFailLoad: guard.handleDidFailLoad
    })

    mainWindow = window

    // Chỉ lưu bounds/maximize; debounce nằm trong store.
    window.on('resize', persistWindowState)
    window.on('move', persistWindowState)
    window.on('maximize', persistWindowState)
    window.on('unmaximize', persistWindowState)
    window.on('close', persistWindowState)
    const senderId = window.webContents.id
    window.on('closed', () => {
        // F10: cửa sổ đóng → mọi tệp đính kèm đang chờ của cửa sổ đó bị bỏ.
        getAttachmentService().invalidateWindow(senderId)
        mainWindow = null
    })

    // Dev: F12 mở DevTools; production: không có shortcut reload/devtools của toolkit.
    optimizer.watchWindowShortcuts(window)
}

/**
 * Trình tự thoát duy nhất.
 *
 * `before-quit` bị chặn một lần, chạy chuỗi bước có trần thời gian rồi mới `app.exit(0)`.
 * Gọi lại trong lúc đang dọn dẹp chỉ preventDefault, không mở chuỗi thứ hai.
 */
function onBeforeQuit(event: Electron.Event): void {
    // Luôn chặn quit mặc định: chỉ `app.exit(0)` sau khi chuỗi dọn dẹp xong mới được thoát.
    event.preventDefault()

    if (isQuitting) return

    if (quitSequence?.isRunning()) return

    isQuitting = true

    if (!quitSequence) {
        app.exit(0)
        return
    }

    void quitSequence
        .run('before-quit')
        .catch(() => {
            logger.error('app', 'quit_failed', { errorId: createErrorId() })
        })
        .finally(() => {
            app.exit(0)
        })
}
