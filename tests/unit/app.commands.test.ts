import { beforeEach, describe, expect, it, vi } from 'vitest'

const getFocusedWindow = vi.fn()

vi.mock('electron', () => ({
    BrowserWindow: { getFocusedWindow: () => getFocusedWindow() }
}))

import { sendAppCommand } from '@main/app/commands'

/** Cửa sổ giả tối thiểu. */
function fakeWindow(): {
    isDestroyed: () => boolean
    webContents: { send: ReturnType<typeof vi.fn> }
} {
    return {
        isDestroyed: () => false,
        webContents: { send: vi.fn() }
    }
}

describe('sendAppCommand (F8)', () => {
    beforeEach(() => {
        vi.clearAllMocks()
    })

    it('gửi đúng { id } tới cửa sổ đang focus', () => {
        const window = fakeWindow()

        expect(sendAppCommand('session.new', () => window as never)).toBe(true)
        expect(window.webContents.send).toHaveBeenCalledWith('app:command', { id: 'session.new' })
    })

    it('không gửi khi không có cửa sổ focus hoặc cửa sổ đã hủy', () => {
        expect(sendAppCommand('session.new', () => null)).toBe(false)

        const destroyed = { isDestroyed: () => true, webContents: { send: vi.fn() } }
        expect(sendAppCommand('session.new', () => destroyed as never)).toBe(false)
        expect(destroyed.webContents.send).not.toHaveBeenCalled()
    })

    it('bỏ qua id lạ (phòng lỗi lập trình)', () => {
        const window = fakeWindow()

        expect(sendAppCommand('khong-hop-le' as never, () => window as never)).toBe(false)
        expect(window.webContents.send).not.toHaveBeenCalled()
    })
})
