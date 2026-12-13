import { describe, expect, it } from 'vitest'
import { formatShortcut, isMacPlatform } from '@/shared/utils/formatShortcut'

describe('formatShortcut', () => {
    it('đổi CmdOrCtrl theo nền tảng', () => {
        expect(formatShortcut('CmdOrCtrl+N', false)).toBe('Ctrl+N')
        expect(formatShortcut('CmdOrCtrl+N', true)).toBe('⌘+N')
    })

    it('đổi mũi tên cho dễ đọc', () => {
        expect(formatShortcut('CmdOrCtrl+Alt+ArrowUp', false)).toBe('Ctrl+Alt+↑')
        expect(formatShortcut('CmdOrCtrl+Alt+ArrowDown', true)).toBe('⌘+Alt+↓')
    })

    it('nhận diện macOS từ navigator.platform', () => {
        expect(isMacPlatform('MacIntel')).toBe(true)
        expect(isMacPlatform('Win32')).toBe(false)
        expect(isMacPlatform('')).toBe(false)
    })
})
