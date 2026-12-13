import type { IpcMainInvokeEvent } from 'electron'
import { ipcMain } from 'electron'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { StreamStartRequest } from '@/shared/types/stream'

vi.mock('electron', () => ({ ipcMain: { handle: vi.fn() } }))

const credentialMock = vi.hoisted(() => ({
    getStatus: vi.fn()
}))

vi.mock('@main/services/security/credential.provider', () => ({
    getCredentialService: () => credentialMock
}))

const targetMock = vi.hoisted(() => ({ id: 7 }))

const managerMock = vi.hoisted(() => ({
    start: vi.fn(),
    abort: vi.fn(),
    dispose: vi.fn(),
    activeStreamCount: vi.fn(() => 0)
}))

vi.mock('@main/services/ai/stream.provider', () => ({
    getStreamManager: () => managerMock,
    createWebContentsTarget: () => targetMock
}))

import { handleStreamAbort, handleStreamStart, registerStreamIpc } from '@main/ipc/stream.ipc'
import { IPC } from '@main/ipc/channels'

const VALID_UUID = '3fa85f64-5717-4562-b3fc-2c963f66afa6'

/** Payload hợp lệ tối thiểu; mỗi test tạo bản mới để tránh mutate chéo. */
function validPayload(): StreamStartRequest {
    return {
        messages: [{ role: 'user', content: 'Xin chào' }],
        settings: { thinkingMode: 'on', temperature: 1, topP: 0.95, maxTokens: 1024 }
    }
}

/** `IpcMainInvokeEvent` tối thiểu: handler cần `senderFrame.url` và `sender.id`. */
function createEvent(
    url: string | null = 'file:///D:/app/out/renderer/index.html'
): IpcMainInvokeEvent {
    return {
        senderFrame: url === null ? null : { url },
        sender: { id: 7 }
    } as unknown as IpcMainInvokeEvent
}

/** Trạng thái credential đã cấu hình bình thường. */
function configuredStatus(): {
    configured: boolean
    secureStorageAvailable: boolean
} {
    return { configured: true, secureStorageAvailable: true }
}

describe('stream IPC handlers', () => {
    const trustedEvent = createEvent()

    beforeEach(() => {
        vi.clearAllMocks()
        credentialMock.getStatus.mockResolvedValue(configuredStatus())
        managerMock.start.mockReturnValue({ ok: true, data: { requestId: VALID_UUID } })
    })

    describe('ai:stream:start', () => {
        it('chuyển payload đã validate cho manager và trả requestId', async () => {
            const result = await handleStreamStart(trustedEvent, validPayload())

            expect(result).toEqual({ ok: true, data: { requestId: VALID_UUID } })
            expect(managerMock.start).toHaveBeenCalledWith({
                request: validPayload(),
                target: targetMock
            })
        })

        it('trim nội dung tin nhắn trước khi chuyển cho manager', async () => {
            const payload = validPayload()
            payload.messages = [{ role: 'user', content: '  Xin chào  ' }]

            await handleStreamStart(trustedEvent, payload)

            expect(managerMock.start).toHaveBeenCalledWith({
                request: {
                    messages: [{ role: 'user', content: 'Xin chào' }],
                    settings: payload.settings
                },
                target: targetMock
            })
        })

        it('chuyển nguyên lỗi giới hạn luồng của manager', async () => {
            managerMock.start.mockReturnValue({
                ok: false,
                error: { code: 'TOO_MANY_STREAMS', message: 'Quá nhiều câu trả lời.' }
            })

            const result = await handleStreamStart(trustedEvent, validPayload())

            expect(result).toMatchObject({ ok: false, error: { code: 'TOO_MANY_STREAMS' } })
        })

        it('từ chối payload sai và không chạm credential hay manager', async () => {
            const payloads: unknown[] = [
                undefined,
                null,
                {},
                { messages: [] },
                { messages: [{ role: 'user', content: '' }] },
                {
                    messages: [
                        { role: 'user', content: 'a' },
                        { role: 'assistant', content: 'b' }
                    ],
                    settings: validPayload().settings
                },
                {
                    messages: [{ role: 'user', content: 'a' }],
                    settings: { ...validPayload().settings, temperature: 0 }
                },
                {
                    messages: [{ role: 'user', content: 'a' }],
                    settings: validPayload().settings,
                    apiKey: 'nvapi-lậu'
                },
                {
                    messages: [{ role: 'user', content: 'a' }],
                    settings: validPayload().settings,
                    model: 'model-khác'
                },
                {
                    messages: [{ role: 'user', content: 'a' }],
                    settings: validPayload().settings,
                    stream: true
                }
            ]

            for (const payload of payloads) {
                const result = await handleStreamStart(trustedEvent, payload)
                expect(result.ok).toBe(false)
                if (result.ok) return
                expect(result.error.code).toBe('INVALID_INPUT')
            }

            expect(credentialMock.getStatus).not.toHaveBeenCalled()
            expect(managerMock.start).not.toHaveBeenCalled()
        })

        it('từ chối frame không tin cậy', async () => {
            for (const url of ['https://evil.example/', 'http://evil.example/', null]) {
                const result = await handleStreamStart(createEvent(url), validPayload())
                expect(result.ok).toBe(false)
                if (result.ok) return
                expect(result.error.code).toBe('INVALID_INPUT')
            }

            expect(managerMock.start).not.toHaveBeenCalled()
        })

        it('trả NOT_CONFIGURED trước khi đăng ký stream khi chưa có key', async () => {
            credentialMock.getStatus.mockResolvedValue({
                configured: false,
                secureStorageAvailable: true
            })

            const result = await handleStreamStart(trustedEvent, validPayload())

            expect(result).toMatchObject({ ok: false, error: { code: 'NOT_CONFIGURED' } })
            expect(managerMock.start).not.toHaveBeenCalled()
        })

        it('trả SECURE_STORAGE_UNAVAILABLE khi OS không có kho mã hóa', async () => {
            credentialMock.getStatus.mockResolvedValue({
                configured: false,
                secureStorageAvailable: false
            })

            const result = await handleStreamStart(trustedEvent, validPayload())

            expect(result).toMatchObject({
                ok: false,
                error: { code: 'SECURE_STORAGE_UNAVAILABLE' }
            })
            expect(managerMock.start).not.toHaveBeenCalled()
        })

        it('map exception ngoài dự kiến thành UNKNOWN và không log dữ liệu nhạy cảm', async () => {
            const logSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined)
            const secretMessage = 'Nội dung riêng tư của người dùng'
            credentialMock.getStatus.mockRejectedValue(
                new Error(`hỏng với ${secretMessage} và Bearer nvapi-key`)
            )

            const result = await handleStreamStart(trustedEvent, validPayload())

            expect(result).toMatchObject({ ok: false, error: { code: 'UNKNOWN' } })
            const logged = JSON.stringify(logSpy.mock.calls)
            expect(logged).not.toContain(secretMessage)
            expect(logged).not.toContain('nvapi-key')
            logSpy.mockRestore()
        })

        it('không phản hồi nội dung tin nhắn hay secret', async () => {
            const message = 'Nội dung tin nhắn bí mật'
            const payload = validPayload()
            payload.messages = [{ role: 'user', content: message }]

            const response = await handleStreamStart(trustedEvent, payload)

            const serialized = JSON.stringify(response)
            expect(serialized).not.toContain(message)
            expect(serialized).not.toContain('Bearer')
            expect(serialized).not.toContain('Authorization')
        })
    })

    describe('ai:stream:abort', () => {
        it('hủy bằng requestId hợp lệ và chuyển đúng requesterId', () => {
            const result = handleStreamAbort(trustedEvent, { requestId: VALID_UUID })

            expect(result).toEqual({ ok: true, data: undefined })
            expect(managerMock.abort).toHaveBeenCalledWith({
                requestId: VALID_UUID,
                requesterId: 7
            })
        })

        it('idempotent: manager không báo lỗi với id đã kết thúc', () => {
            managerMock.abort.mockReturnValue(undefined)

            expect(handleStreamAbort(trustedEvent, { requestId: VALID_UUID })).toEqual({
                ok: true,
                data: undefined
            })
        })

        it('từ chối payload sai mà không gọi manager', () => {
            const payloads: unknown[] = [
                undefined,
                null,
                {},
                VALID_UUID,
                { requestId: 'không-phải-uuid' },
                { requestId: VALID_UUID, extra: true }
            ]

            for (const payload of payloads) {
                const result = handleStreamAbort(trustedEvent, payload)
                expect(result.ok).toBe(false)
                if (result.ok) return
                expect(result.error.code).toBe('INVALID_INPUT')
            }

            expect(managerMock.abort).not.toHaveBeenCalled()
        })

        it('từ chối frame không tin cậy', () => {
            const result = handleStreamAbort(createEvent('https://evil.example/'), {
                requestId: VALID_UUID
            })

            expect(result.ok).toBe(false)
            expect(managerMock.abort).not.toHaveBeenCalled()
        })

        it('map exception ngoài dự kiến thành UNKNOWN', () => {
            const logSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined)
            managerMock.abort.mockImplementation(() => {
                throw new Error('hỏng')
            })

            const result = handleStreamAbort(trustedEvent, { requestId: VALID_UUID })

            expect(result).toMatchObject({ ok: false, error: { code: 'UNKNOWN' } })
            logSpy.mockRestore()
        })
    })

    describe('đăng ký kênh', () => {
        it('chỉ đăng ký đúng hai kênh streaming', () => {
            registerStreamIpc()

            const channels = vi.mocked(ipcMain.handle).mock.calls.map(([channel]) => channel)

            expect(channels).toEqual(['ai:stream:start', 'ai:stream:abort'])
            expect(channels).toContain(IPC.AI_STREAM_START)
            expect(channels).toContain(IPC.AI_STREAM_ABORT)
        })
    })
})
