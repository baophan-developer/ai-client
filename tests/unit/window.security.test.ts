import { describe, expect, it, vi } from 'vitest'
import {
    createMainWindow,
    createHardenedWebPreferences,
    isSessionPermissionAllowed
} from '@main/app/window'

interface MockWebContentsLike {
    id: number
    handlers: Record<string, (event: unknown, ...args: unknown[]) => void>
    session: {
        requestHandler:
            | ((contents: unknown, permission: string, callback: (ok: boolean) => void) => void)
            | null
        checkHandler: ((contents: unknown, permission: string) => boolean) | null
        deviceHandler: (() => boolean) | null
    }
    setWindowOpenHandler: (handler: () => { action: string }) => void
    openHandler: (() => { action: string }) | null
    on: (event: string, handler: (event: unknown, ...args: unknown[]) => void) => void
}

const mocks = vi.hoisted(() => ({ windows: [] as unknown[] }))

vi.mock('electron', () => {
    class MockSession {
        requestHandler: MockWebContentsLike['session']['requestHandler'] = null
        checkHandler: MockWebContentsLike['session']['checkHandler'] = null
        deviceHandler: MockWebContentsLike['session']['deviceHandler'] = null
        setPermissionRequestHandler = vi.fn(
            (handler: NonNullable<MockWebContentsLike['session']['requestHandler']>) => {
                this.requestHandler = handler
            }
        )
        setPermissionCheckHandler = vi.fn(
            (handler: NonNullable<MockWebContentsLike['session']['checkHandler']>) => {
                this.checkHandler = handler
            }
        )
        setDevicePermissionHandler = vi.fn(
            (handler: NonNullable<MockWebContentsLike['session']['deviceHandler']>) => {
                this.deviceHandler = handler
            }
        )
    }

    class MockWebContents {
        id = 1
        handlers: MockWebContentsLike['handlers'] = {}
        session = new MockSession()
        openHandler: MockWebContentsLike['openHandler'] = null
        setWindowOpenHandler = vi.fn((handler: () => { action: string }) => {
            this.openHandler = handler
        })
        on = vi.fn((event: string, handler: (event: unknown, ...args: unknown[]) => void) => {
            this.handlers[event] = handler
        })
    }

    class MockBrowserWindow {
        static instances: unknown[] = mocks.windows
        webContents = new MockWebContents()
        options: Record<string, unknown>
        onceHandlers: Record<string, () => void> = {}
        handlers: Record<string, () => void> = {}
        show = vi.fn()
        maximize = vi.fn()
        loadURL = vi.fn()
        loadFile = vi.fn()
        isDestroyed = vi.fn(() => false)
        on = vi.fn((event: string, handler: () => void) => {
            this.handlers[event] = handler
        })
        once = vi.fn((event: string, handler: () => void) => {
            this.onceHandlers[event] = handler
        })
        constructor(options: Record<string, unknown>) {
            this.options = options
            mocks.windows.push(this)
        }
    }

    return { BrowserWindow: MockBrowserWindow }
})

/** Tạo cửa sổ với callback rỗng. */
function createWindow(): {
    options: Record<string, unknown>
    contents: MockWebContentsLike
    window: {
        onceHandlers: Record<string, () => void>
        show: ReturnType<typeof vi.fn>
        maximize: ReturnType<typeof vi.fn>
    }
} {
    const loadContent = vi.fn()
    const created = createMainWindow({
        bounds: { x: 10, y: 20, width: 1280, height: 820 },
        isMaximized: false,
        backgroundColor: '#f8f9ff',
        preloadPath: '/app/preload/index.js',
        loadContent,
        onRenderProcessGone: vi.fn(),
        onUnresponsive: vi.fn(),
        onResponsive: vi.fn(),
        onDidFailLoad: vi.fn()
    })

    expect(loadContent).toHaveBeenCalledWith(created)
    const window = created as unknown as {
        options: Record<string, unknown>
        webContents: MockWebContentsLike
        onceHandlers: Record<string, () => void>
        show: ReturnType<typeof vi.fn>
        maximize: ReturnType<typeof vi.fn>
    }

    return { options: window.options, contents: window.webContents, window }
}

describe('cửa sổ chính đã gia cố (F8)', () => {
    it('webPreferences đúng hardening bắt buộc', () => {
        const preferences = createHardenedWebPreferences('/app/preload/index.js')

        expect(preferences).toMatchObject({
            preload: '/app/preload/index.js',
            contextIsolation: true,
            sandbox: true,
            nodeIntegration: false,
            nodeIntegrationInWorker: false,
            nodeIntegrationInSubFrames: false,
            webSecurity: true,
            allowRunningInsecureContent: false,
            webviewTag: false,
            experimentalFeatures: false
        })
    })

    it('cửa sổ ẩn tới ready-to-show, có kích thước tối thiểu và nền theo theme', () => {
        const { options, window } = createWindow()

        expect(options).toMatchObject({
            show: false,
            minWidth: 960,
            minHeight: 600,
            backgroundColor: '#f8f9ff',
            x: 10,
            y: 20,
            width: 1280,
            height: 820
        })

        window.onceHandlers['ready-to-show']?.()

        expect(window.show).toHaveBeenCalledTimes(1)
        expect(window.maximize).not.toHaveBeenCalled()
    })

    it('mọi cửa sổ mới bị từ chối và điều hướng bị chặn', () => {
        const { contents } = createWindow()

        expect(contents.openHandler?.()).toEqual({ action: 'deny' })

        for (const eventName of ['will-navigate', 'will-redirect', 'will-attach-webview']) {
            const event = { preventDefault: vi.fn() }
            contents.handlers[eventName]?.(event)
            expect(event.preventDefault, eventName).toHaveBeenCalled()
        }
    })

    it('permission: chỉ cho clipboard-sanitized-write, còn lại từ chối', () => {
        const { contents } = createWindow()
        const session = contents.session

        expect(isSessionPermissionAllowed('clipboard-sanitized-write')).toBe(true)
        expect(isSessionPermissionAllowed('media')).toBe(false)

        const requestCallback = vi.fn()
        session.requestHandler?.(null, 'clipboard-sanitized-write', requestCallback)
        expect(requestCallback).toHaveBeenLastCalledWith(true)

        session.requestHandler?.(null, 'media', requestCallback)
        expect(requestCallback).toHaveBeenLastCalledWith(false)

        expect(session.checkHandler?.(null, 'clipboard-sanitized-write')).toBe(true)
        expect(session.checkHandler?.(null, 'geolocation')).toBe(false)
        expect(session.deviceHandler?.()).toBe(false)
    })

    it('gắn handler sự cố Renderer vào webContents', () => {
        const { contents } = createWindow()

        expect(contents.handlers['render-process-gone']).toBeDefined()
        expect(contents.handlers['unresponsive']).toBeDefined()
        expect(contents.handlers['responsive']).toBeDefined()
        expect(contents.handlers['did-fail-load']).toBeDefined()
    })
})
