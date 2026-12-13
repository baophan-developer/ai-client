import type { IpcMainInvokeEvent } from 'electron'
import { ipcMain, shell } from 'electron'
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('electron', () => ({
    ipcMain: { handle: vi.fn() },
    shell: { openExternal: vi.fn() }
}))

import {
    handleExternalOpen,
    registerExternalIpc,
    validateExternalUrl
} from '@main/ipc/external.ipc'
import { IPC } from '@main/ipc/channels'

/** Tạo `IpcMainInvokeEvent` tối thiểu. */
function createEvent(url: string | null): IpcMainInvokeEvent {
    return { senderFrame: url === null ? null : { url } } as unknown as IpcMainInvokeEvent
}

const trustedEvent = createEvent('file:///D:/app/out/renderer/index.html')
const openExternal = vi.mocked(shell.openExternal)

describe('external:open IPC', () => {
    beforeEach(() => {
        vi.clearAllMocks()
        openExternal.mockResolvedValue(undefined)
    })

    it('mở https hợp lệ sau khi validate', async () => {
        const result = await handleExternalOpen(trustedEvent, { url: 'https://example.com/a' })

        expect(openExternal).toHaveBeenCalledWith('https://example.com/a')
        expect(result).toEqual({ ok: true, data: { opened: true } })
    })

    it('chấp nhận http và mailto', async () => {
        await handleExternalOpen(trustedEvent, { url: 'http://example.com' })
        await handleExternalOpen(trustedEvent, { url: 'mailto:a@b.c' })

        expect(openExternal).toHaveBeenNthCalledWith(1, 'http://example.com/')
        expect(openExternal).toHaveBeenNthCalledWith(2, 'mailto:a@b.c')
    })

    it('từ chối scheme nguy hiểm và không gọi openExternal', async () => {
        for (const url of [
            'javascript:alert(1)',
            'data:text/html,<script>x</script>',
            'file:///C:/secret.txt',
            'vbscript:msgbox(1)',
            '//evil.example',
            '/relative'
        ]) {
            const result = await handleExternalOpen(trustedEvent, { url })

            expect(result, url).toMatchObject({ ok: false })
            expect(openExternal, url).not.toHaveBeenCalled()
            vi.clearAllMocks()
        }
    })

    it('từ chối URL có thông tin đăng nhập', async () => {
        const result = await handleExternalOpen(trustedEvent, {
            url: 'https://user:pass@example.com/'
        })

        expect(result).toMatchObject({ ok: false })
        expect(openExternal).not.toHaveBeenCalled()
    })

    it('từ chối payload sai: thiếu url, field thừa, quá dài', async () => {
        const payloads: unknown[] = [
            undefined,
            null,
            {},
            { url: '' },
            { url: 'https://example.com', extra: 1 },
            { url: `https://example.com/${'a'.repeat(3_000)}` }
        ]

        for (const payload of payloads) {
            const result = await handleExternalOpen(trustedEvent, payload)
            expect(result).toMatchObject({ ok: false })
        }

        expect(openExternal).not.toHaveBeenCalled()
    })

    it('từ chối nguồn gửi không tin cậy', async () => {
        const result = await handleExternalOpen(createEvent('https://evil.example'), {
            url: 'https://example.com'
        })

        expect(result).toMatchObject({ ok: false, error: { code: 'INVALID_INPUT' } })
        expect(openExternal).not.toHaveBeenCalled()
    })

    it('map lỗi openExternal thành EXTERNAL_OPEN_FAILED', async () => {
        openExternal.mockRejectedValue(new Error('no browser'))

        const result = await handleExternalOpen(trustedEvent, { url: 'https://example.com' })

        expect(result).toMatchObject({ ok: false, error: { code: 'EXTERNAL_OPEN_FAILED' } })
    })

    it('đăng ký đúng một kênh external:open', () => {
        registerExternalIpc()

        expect(ipcMain.handle).toHaveBeenCalledTimes(1)
        expect(vi.mocked(ipcMain.handle).mock.calls[0][0]).toBe(IPC.EXTERNAL_OPEN)
    })

    it('validateExternalUrl chuẩn hóa URL trước khi mở', () => {
        expect(validateExternalUrl('  https://example.com  ')).toEqual({
            ok: true,
            url: 'https://example.com/'
        })
        expect(validateExternalUrl('javascript:alert(1)')).toEqual({
            ok: false,
            code: 'URL_SCHEME_NOT_ALLOWED'
        })
        expect(validateExternalUrl(':::')).toEqual({ ok: false, code: 'INVALID_URL' })
    })
})
