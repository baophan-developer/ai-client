import type { IpcMainInvokeEvent } from 'electron'
import { ipcMain } from 'electron'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { GENERATION_DEFAULTS } from '../../src/renderer/src/shared/constants/generation.constants'

vi.mock('electron', () => ({ ipcMain: { handle: vi.fn() } }))

const runtimeMock = vi.hoisted(() => ({
    preferences: {
        get: vi.fn(),
        update: vi.fn()
    }
}))

vi.mock('@main/services/storage/storage.provider', () => ({
    getStorageRuntime: () => runtimeMock
}))

import {
    handlePreferencesGet,
    handlePreferencesSet,
    registerSettingsIpc
} from '@main/ipc/settings.ipc'
import { IPC } from '@main/ipc/channels'

const DEFAULT_PREFERENCES = {
    generationSettings: { ...GENERATION_DEFAULTS },
    theme: 'light' as const
}

/** Tạo `IpcMainInvokeEvent` tối thiểu: handler chỉ cần `senderFrame.url`. */
function createEvent(url: string | null): IpcMainInvokeEvent {
    return { senderFrame: url === null ? null : { url } } as unknown as IpcMainInvokeEvent
}

describe('preferences IPC', () => {
    const trustedEvent = createEvent('file:///D:/app/out/renderer/index.html')

    beforeEach(() => {
        vi.clearAllMocks()
        runtimeMock.preferences.get.mockReturnValue(DEFAULT_PREFERENCES)
        runtimeMock.preferences.update.mockResolvedValue({ ok: true, data: DEFAULT_PREFERENCES })
    })

    it('trả preferences hiện tại cho preferences:get', async () => {
        const result = await handlePreferencesGet(trustedEvent)

        expect(result).toEqual({ ok: true, data: DEFAULT_PREFERENCES })
    })

    it('từ chối preferences:get từ frame không tin cậy', async () => {
        for (const url of ['https://evil.example/', 'http://evil.example/', null]) {
            const result = await handlePreferencesGet(createEvent(url))
            expect(result).toMatchObject({ ok: false, error: { code: 'INVALID_INPUT' } })
        }

        expect(runtimeMock.preferences.get).not.toHaveBeenCalled()
    })

    it('chuyển patch hợp lệ cho service', async () => {
        await handlePreferencesSet(trustedEvent, { theme: 'navy' })
        await handlePreferencesSet(trustedEvent, { generationSettings: { ...GENERATION_DEFAULTS } })
        await handlePreferencesSet(trustedEvent, {})

        expect(runtimeMock.preferences.update.mock.calls[0][0]).toEqual({ theme: 'navy' })
        expect(runtimeMock.preferences.update.mock.calls[2][0]).toEqual({})
    })

    it('từ chối payload sai và không gọi service (không chạm đĩa)', async () => {
        const invalidPayloads: unknown[] = [
            undefined,
            null,
            'theme',
            { theme: 'purple' },
            { theme: 'navy', extra: true },
            { generationSettings: { ...GENERATION_DEFAULTS, temperature: 5 } },
            { generationSettings: { ...GENERATION_DEFAULTS, maxTokens: 0 } },
            { generationSettings: { thinkingMode: 'on' } },
            { schemaVersion: 99, theme: 'navy' }
        ]

        for (const payload of invalidPayloads) {
            const result = await handlePreferencesSet(trustedEvent, payload)
            expect(result).toMatchObject({ ok: false, error: { code: 'INVALID_INPUT' } })
        }

        expect(runtimeMock.preferences.update).not.toHaveBeenCalled()
    })

    it('từ chối preferences:set từ frame không tin cậy', async () => {
        const result = await handlePreferencesSet(createEvent('https://evil.example/'), {
            theme: 'navy'
        })

        expect(result).toMatchObject({ ok: false, error: { code: 'INVALID_INPUT' } })
        expect(runtimeMock.preferences.update).not.toHaveBeenCalled()
    })

    it('giữ nguyên mã lỗi của service (ví dụ STORAGE_WRITE_FAILED)', async () => {
        runtimeMock.preferences.update.mockResolvedValue({
            ok: false,
            error: { code: 'STORAGE_WRITE_FAILED', message: 'không ghi được' }
        })

        const result = await handlePreferencesSet(trustedEvent, { theme: 'navy' })

        expect(result).toMatchObject({ ok: false, error: { code: 'STORAGE_WRITE_FAILED' } })
    })

    it('map exception ngoài dự kiến thành UNKNOWN và không log dữ liệu payload', async () => {
        const logSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined)
        runtimeMock.preferences.update.mockRejectedValue(new Error('hỏng với theme navy'))

        const result = await handlePreferencesSet(trustedEvent, { theme: 'navy' })

        expect(result).toMatchObject({ ok: false, error: { code: 'UNKNOWN' } })
        expect(JSON.stringify(logSpy.mock.calls)).not.toContain('navy')
        logSpy.mockRestore()
    })

    it('response không chứa schemaVersion, đường dẫn file hay dữ liệu nhạy cảm', async () => {
        const result = await handlePreferencesSet(trustedEvent, { theme: 'navy' })
        const serialized = JSON.stringify(result)

        expect(serialized).not.toContain('schemaVersion')
        expect(serialized).not.toContain('preferences.json')
        expect(serialized).not.toContain('data/')
        expect(serialized).not.toContain('apiKey')
    })

    it('chỉ đăng ký đúng hai kênh preferences', () => {
        registerSettingsIpc()

        const channels = vi.mocked(ipcMain.handle).mock.calls.map(([channel]) => channel)

        expect(channels).toEqual(['preferences:get', 'preferences:set'])
        expect(channels).toContain(IPC.PREFERENCES_GET)
        expect(channels).toContain(IPC.PREFERENCES_SET)
    })
})
