import type { IpcMainInvokeEvent } from 'electron'
import { ipcMain } from 'electron'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { CredentialStatus } from '../../src/renderer/src/shared/types/credential'

vi.mock('electron', () => ({ ipcMain: { handle: vi.fn() } }))

const serviceMock = vi.hoisted(() => ({
    set: vi.fn(),
    getStatus: vi.fn(),
    clear: vi.fn(),
    getKeyForMainUse: vi.fn()
}))

vi.mock('@main/services/security/credential.provider', () => ({
    getCredentialService: () => serviceMock
}))

import {
    handleCredentialsClear,
    handleCredentialsSet,
    handleCredentialsStatus,
    registerCredentialIpc
} from '@main/ipc/credential.ipc'
import { IPC } from '@main/ipc/channels'

const API_KEY = 'nvapi-ipc-test-key-42'

const CONFIGURED: CredentialStatus = {
    configured: true,
    secureStorageAvailable: true,
    updatedAt: '2026-01-02T03:04:05.000Z'
}

const NOT_CONFIGURED: CredentialStatus = { configured: false, secureStorageAvailable: true }

/** Tạo `IpcMainInvokeEvent` tối thiểu: handler chỉ cần `senderFrame.url`. */
function createEvent(url: string | null): IpcMainInvokeEvent {
    return { senderFrame: url === null ? null : { url } } as unknown as IpcMainInvokeEvent
}

describe('credential IPC handlers', () => {
    const trustedEvent = createEvent('file:///D:/app/out/renderer/index.html')

    beforeEach(() => {
        vi.clearAllMocks()
    })

    it('lưu key hợp lệ và trả về trạng thái mới', async () => {
        serviceMock.set.mockResolvedValue({ ok: true, data: CONFIGURED })

        const result = await handleCredentialsSet(trustedEvent, { apiKey: API_KEY })

        expect(serviceMock.set).toHaveBeenCalledWith(API_KEY)
        expect(result).toEqual({ ok: true, data: CONFIGURED })
    })

    it('trim key trước khi chuyển cho service', async () => {
        serviceMock.set.mockResolvedValue({ ok: true, data: CONFIGURED })

        await handleCredentialsSet(trustedEvent, { apiKey: `  ${API_KEY}  ` })

        expect(serviceMock.set).toHaveBeenCalledWith(API_KEY)
    })

    it('từ chối payload rỗng, chỉ khoảng trắng, quá dài hoặc có field lạ', async () => {
        const payloads: unknown[] = [
            undefined,
            null,
            {},
            { apiKey: '' },
            { apiKey: '    ' },
            { apiKey: 'a'.repeat(600) },
            { apiKey: 'has space' },
            { apiKey: API_KEY, extra: true },
            'nvapi-raw-string'
        ]

        for (const payload of payloads) {
            const result = await handleCredentialsSet(trustedEvent, payload)
            expect(result.ok).toBe(false)
            if (result.ok) return
            expect(result.error.code).toBe('INVALID_INPUT')
        }

        expect(serviceMock.set).not.toHaveBeenCalled()
    })

    it('từ chối IPC đến từ frame không tin cậy', async () => {
        // Theo `rules/security.md` §3, chỉ `file://` (bản đóng gói) và `http://localhost:`
        // (dev server) được coi là tin cậy.
        for (const url of ['https://evil.example/', 'http://evil.example/', null]) {
            const result = await handleCredentialsSet(createEvent(url), { apiKey: API_KEY })
            expect(result.ok).toBe(false)
            if (result.ok) return
            expect(result.error.code).toBe('INVALID_INPUT')
        }

        expect(serviceMock.set).not.toHaveBeenCalled()
    })

    it('chấp nhận frame dev server http://localhost:', async () => {
        serviceMock.set.mockResolvedValue({ ok: true, data: CONFIGURED })

        const result = await handleCredentialsSet(createEvent('http://localhost:5173/'), {
            apiKey: API_KEY
        })

        expect(result.ok).toBe(true)
    })

    it('chuyển nguyên mã lỗi SECURE_STORAGE_UNAVAILABLE của service', async () => {
        serviceMock.set.mockResolvedValue({
            ok: false,
            error: { code: 'SECURE_STORAGE_UNAVAILABLE', message: 'không có kho mã hóa' }
        })

        const result = await handleCredentialsSet(trustedEvent, { apiKey: API_KEY })

        expect(result).toMatchObject({ ok: false, error: { code: 'SECURE_STORAGE_UNAVAILABLE' } })
    })

    it('map exception ngoài dự kiến thành UNKNOWN và không ghi log chứa key', async () => {
        const logSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined)
        serviceMock.set.mockRejectedValue(new Error(`hỏng bộ mã hóa với ${API_KEY}`))

        const result = await handleCredentialsSet(trustedEvent, { apiKey: API_KEY })

        expect(result).toMatchObject({ ok: false, error: { code: 'UNKNOWN' } })
        expect(JSON.stringify(logSpy.mock.calls)).not.toContain(API_KEY)
        logSpy.mockRestore()
    })

    it('trả trạng thái không nhạy cảm cho credentials:status', async () => {
        serviceMock.getStatus.mockResolvedValue(CONFIGURED)

        const result = await handleCredentialsStatus(trustedEvent)

        expect(result).toEqual({ ok: true, data: CONFIGURED })
    })

    it('map exception của credentials:status thành UNKNOWN', async () => {
        serviceMock.getStatus.mockRejectedValue(new Error('hỏng'))
        const logSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined)

        const result = await handleCredentialsStatus(trustedEvent)

        expect(result).toMatchObject({ ok: false, error: { code: 'UNKNOWN' } })
        logSpy.mockRestore()
    })

    it('xóa key và trả trạng thái chưa cấu hình', async () => {
        serviceMock.clear.mockResolvedValue({ ok: true, data: NOT_CONFIGURED })

        const result = await handleCredentialsClear(trustedEvent)

        expect(result).toEqual({ ok: true, data: NOT_CONFIGURED })
    })

    it('xóa key cũng yêu cầu nguồn gửi tin cậy', async () => {
        const result = await handleCredentialsClear(createEvent('https://evil.example/'))

        expect(result.ok).toBe(false)
        expect(serviceMock.clear).not.toHaveBeenCalled()
    })

    it('không response nào chứa key hoặc giá trị suy ra từ key', async () => {
        serviceMock.set.mockResolvedValue({ ok: true, data: CONFIGURED })
        serviceMock.getStatus.mockResolvedValue(CONFIGURED)
        serviceMock.clear.mockResolvedValue({ ok: true, data: NOT_CONFIGURED })

        const responses = [
            await handleCredentialsSet(trustedEvent, { apiKey: API_KEY }),
            await handleCredentialsStatus(trustedEvent),
            await handleCredentialsClear(trustedEvent)
        ]

        for (const response of responses) {
            const serialized = JSON.stringify(response)
            expect(serialized).not.toContain(API_KEY)
            // Không lộ cả một đoạn đầu của key (tiền tố/đoạn key bị che cũng không được phép).
            expect(serialized).not.toContain(API_KEY.slice(0, 10))
            expect(serialized).not.toContain('masked')
            expect(serialized).not.toContain('length')
        }
    })

    it('chỉ đăng ký đúng ba kênh, không có kênh đọc key', () => {
        registerCredentialIpc()

        const channels = vi.mocked(ipcMain.handle).mock.calls.map(([channel]) => channel)

        expect(channels).toEqual(['credentials:set', 'credentials:status', 'credentials:clear'])
        expect(channels).toContain(IPC.CREDENTIAL_SET)
        expect(channels).not.toContain('credentials:get')
    })
})
