import { describe, expect, it, vi } from 'vitest'
import type { MenuItemConstructorOptions } from 'electron'
import { buildMenuTemplate, type MenuState } from '@main/app/menu'
import { APP_COMMAND_SHORTCUTS } from '../../src/renderer/src/shared/constants/appCommand.constants'

/** Menu state cho test. */
function createState(overrides: Partial<MenuState> = {}): MenuState {
    return {
        platform: 'win32',
        isPackaged: true,
        appName: 'MintCode Agent',
        onCommand: vi.fn(),
        onOpenLogs: vi.fn(),
        onAbout: vi.fn(),
        onOpenWorkspace: vi.fn(),
        onCloseWorkspace: vi.fn(),
        ...overrides
    }
}

/** Thu toàn bộ role/accelerator/label của template (đệ quy). */
function flatten(items: readonly MenuItemConstructorOptions[]): MenuItemConstructorOptions[] {
    const result: MenuItemConstructorOptions[] = []
    for (const item of items) {
        result.push(item)
        if (Array.isArray(item.submenu)) result.push(...flatten(item.submenu))
    }
    return result
}

describe('buildMenuTemplate (F8)', () => {
    it('Windows: có Tệp/Sửa/Hiển thị/Cửa sổ/Trợ giúp, không có menu app kiểu macOS', () => {
        const labels = buildMenuTemplate(createState()).map((item) => item.label)

        expect(labels).toEqual(['Tệp', 'Sửa', 'Hiển thị', 'Cửa sổ', 'Trợ giúp'])
    })

    it('macOS: menu app đứng đầu và có role quit', () => {
        const template = buildMenuTemplate(createState({ platform: 'darwin' }))

        expect(template[0].label).toBe('MintCode Agent')
        expect(flatten(template).some((item) => item.role === 'quit')).toBe(true)
        expect(flatten(template).some((item) => item.role === 'copy')).toBe(true)
    })

    it('lệnh menu dùng đúng accelerator và phát đúng id', () => {
        const onCommand = vi.fn()
        const template = buildMenuTemplate(createState({ onCommand }))
        const items = flatten(template)

        const newSession = items.find(
            (item) => item.accelerator === APP_COMMAND_SHORTCUTS['session.new']
        )
        expect(newSession?.label).toBe('Session mới')
        newSession?.click?.(undefined as never, undefined, undefined as never)
        expect(onCommand).toHaveBeenCalledWith('session.new')

        const stop = items.find((item) => item.accelerator === APP_COMMAND_SHORTCUTS['chat.stop'])
        stop?.click?.(undefined as never, undefined, undefined as never)
        expect(onCommand).toHaveBeenCalledWith('chat.stop')

        expect(
            items.filter((item) => item.accelerator === APP_COMMAND_SHORTCUTS['settings.open'])
        ).toHaveLength(1)
    })

    it('Reload/DevTools chỉ có ở dev', () => {
        const packagedRoles = flatten(buildMenuTemplate(createState({ isPackaged: true }))).map(
            (item) => item.role
        )
        const devRoles = flatten(buildMenuTemplate(createState({ isPackaged: false }))).map(
            (item) => item.role
        )

        expect(packagedRoles).not.toContain('reload')
        expect(packagedRoles).not.toContain('toggleDevTools')
        expect(devRoles).toContain('reload')
        expect(devRoles).toContain('toggleDevTools')
    })

    it('Trợ giúp mở log qua callback Main-constructed và mở About', () => {
        const onOpenLogs = vi.fn()
        const onAbout = vi.fn()
        const items = flatten(buildMenuTemplate(createState({ onOpenLogs, onAbout })))

        items
            .find((item) => item.label === 'Mở thư mục nhật ký')
            ?.click?.(undefined as never, undefined, undefined as never)
        items
            .find((item) => item.label === 'Giới thiệu MintCode Agent')
            ?.click?.(undefined as never, undefined, undefined as never)

        expect(onOpenLogs).toHaveBeenCalledTimes(1)
        expect(onAbout).toHaveBeenCalledTimes(1)
    })

    it('Tệp có mở/đóng thư mục làm việc, phím tắt không trùng lệnh F8', () => {
        const onOpenWorkspace = vi.fn()
        const onCloseWorkspace = vi.fn()
        const template = buildMenuTemplate(createState({ onOpenWorkspace, onCloseWorkspace }))
        const items = flatten(template)
        const openItem = items.find((item) => item.label === 'Mở thư mục làm việc…')
        const closeItem = items.find((item) => item.label === 'Đóng thư mục làm việc')

        expect(openItem?.accelerator).toBe('CmdOrCtrl+O')
        expect(closeItem).toBeTruthy()
        expect(items.filter((item) => item.accelerator === 'CmdOrCtrl+O')).toHaveLength(1)
        expect(Object.values(APP_COMMAND_SHORTCUTS).includes('CmdOrCtrl+O')).toBe(false)

        openItem?.click?.(undefined as never, undefined, undefined as never)
        closeItem?.click?.(undefined as never, undefined, undefined as never)
        expect(onOpenWorkspace).toHaveBeenCalledTimes(1)
        expect(onCloseWorkspace).toHaveBeenCalledTimes(1)
    })
})
