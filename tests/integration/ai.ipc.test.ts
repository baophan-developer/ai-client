import type { IpcMainInvokeEvent } from 'electron'
import { ipcMain } from 'electron'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { ChatSendRequest } from '@/shared/validators/chat.schema'

vi.mock('electron', () => ({ ipcMain: { handle: vi.fn() } }))

const providerMock = vi.hoisted(() => ({
    id: 'nvidia',
    send: vi.fn(),
    checkConnection: vi.fn()
}))

vi.mock('@main/services/ai/ai.provider', () => ({
    getChatProvider: () => providerMock
}))

import { handleChatSend, handleConnectionCheck, registerAiIpc } from '@main/ipc/ai.ipc'
import { IPC } from '@main/ipc/channels'

/** Payload hợp lệ tối thiểu; mỗi test tạo bản mới để không bị mutate chéo. */
function validPayload(): ChatSendRequest {
    return {
        messages: [{ role: 'user', content: 'Xin chào' }],
        settings: { thinkingMode: 'on', temperature: 1, topP: 0.95, maxTokens: 1024 }
    }
}

/** Tạo `IpcMainInvokeEvent` tối thiểu: handler chỉ cần `senderFrame.url`. */
function createEvent(url: string | null): IpcMainInvokeEvent {
    return { senderFrame: url === null ? null : { url } } as unknown as IpcMainInvokeEvent
}

describe('AI IPC handlers', () => {
    const trustedEvent = createEvent('file:///D:/app/out/renderer/index.html')

    beforeEach(() => {
        vi.clearAllMocks()
    })

    describe('chat:send', () => {
        it('chuyển payload đã validate cho provider và trả kết quả', async () => {
            providerMock.send.mockResolvedValue({
                ok: true,
                data: { content: 'Chào bạn', finishReason: 'stop' }
            })

            const result = await handleChatSend(trustedEvent, validPayload())

            expect(providerMock.send).toHaveBeenCalledWith(validPayload())
            expect(result).toEqual({
                ok: true,
                data: { content: 'Chào bạn', finishReason: 'stop' }
            })
        })

        it('trim nội dung tin nhắn trước khi chuyển cho provider', async () => {
            providerMock.send.mockResolvedValue({ ok: true, data: { content: 'x' } })

            const payload = validPayload()
            payload.messages = [{ role: 'user', content: '  Xin chào  ' }]
            await handleChatSend(trustedEvent, payload)

            expect(providerMock.send).toHaveBeenCalledWith({
                messages: [{ role: 'user', content: 'Xin chào' }],
                settings: payload.settings
            })
        })

        it('từ chối payload sai và không gọi provider', async () => {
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
                    settings: { ...validPayload().settings, maxTokens: 32769 }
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
                }
            ]

            for (const payload of payloads) {
                const result = await handleChatSend(trustedEvent, payload)
                expect(result.ok).toBe(false)
                if (result.ok) return
                expect(result.error.code).toBe('INVALID_INPUT')
            }

            expect(providerMock.send).not.toHaveBeenCalled()
        })

        it('chấp nhận các giá trị biên của thiết lập sinh nội dung', async () => {
            providerMock.send.mockResolvedValue({ ok: true, data: { content: 'x' } })

            const payload = validPayload()
            payload.settings = { thinkingMode: 'off', temperature: 1, topP: 1, maxTokens: 32_768 }

            const result = await handleChatSend(trustedEvent, payload)

            expect(result.ok).toBe(true)
        })

        it('từ chối IPC đến từ frame không tin cậy', async () => {
            for (const url of ['https://evil.example/', 'http://evil.example/', null]) {
                const result = await handleChatSend(createEvent(url), validPayload())
                expect(result.ok).toBe(false)
                if (result.ok) return
                expect(result.error.code).toBe('INVALID_INPUT')
            }

            expect(providerMock.send).not.toHaveBeenCalled()
        })

        it('chấp nhận frame dev server http://localhost:', async () => {
            providerMock.send.mockResolvedValue({ ok: true, data: { content: 'x' } })

            const result = await handleChatSend(
                createEvent('http://localhost:5173/'),
                validPayload()
            )

            expect(result.ok).toBe(true)
        })

        it('chuyển nguyên mã lỗi đã chuẩn hóa của provider', async () => {
            providerMock.send.mockResolvedValue({
                ok: false,
                error: { code: 'NOT_CONFIGURED', message: 'Chưa cấu hình NVIDIA API Key.' }
            })

            const result = await handleChatSend(trustedEvent, validPayload())

            expect(result).toMatchObject({ ok: false, error: { code: 'NOT_CONFIGURED' } })
        })

        it('map exception ngoài dự kiến thành UNKNOWN và không ghi log chứa dữ liệu nhạy cảm', async () => {
            const logSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined)
            const secretMessage = 'Nội dung riêng tư của người dùng'
            const payload = validPayload()
            payload.messages = [{ role: 'user', content: secretMessage }]
            providerMock.send.mockRejectedValue(
                new Error(`hỏng với ${secretMessage} và Bearer nvapi-key`)
            )

            const result = await handleChatSend(trustedEvent, payload)

            expect(result).toMatchObject({ ok: false, error: { code: 'UNKNOWN' } })
            const logged = JSON.stringify(logSpy.mock.calls)
            expect(logged).not.toContain(secretMessage)
            expect(logged).not.toContain('nvapi-key')
            logSpy.mockRestore()
        })
    })

    describe('connection:check', () => {
        it('trả độ trễ khi kiểm tra thành công', async () => {
            providerMock.checkConnection.mockResolvedValue({
                ok: true,
                data: { latencyMs: 850 }
            })

            const result = await handleConnectionCheck(trustedEvent)

            expect(result).toEqual({ ok: true, data: { latencyMs: 850 } })
        })

        it('chuyển nguyên lỗi RATE_LIMITED (không phải key sai)', async () => {
            providerMock.checkConnection.mockResolvedValue({
                ok: false,
                error: { code: 'RATE_LIMITED', message: 'Đã chạm giới hạn số yêu cầu.' }
            })

            const result = await handleConnectionCheck(trustedEvent)

            expect(result).toMatchObject({ ok: false, error: { code: 'RATE_LIMITED' } })
        })

        it('từ chối frame không tin cậy và không gọi provider', async () => {
            const result = await handleConnectionCheck(createEvent('https://evil.example/'))

            expect(result.ok).toBe(false)
            expect(providerMock.checkConnection).not.toHaveBeenCalled()
        })

        it('map exception ngoài dự kiến thành UNKNOWN', async () => {
            const logSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined)
            providerMock.checkConnection.mockRejectedValue(new Error('hỏng'))

            const result = await handleConnectionCheck(trustedEvent)

            expect(result).toMatchObject({ ok: false, error: { code: 'UNKNOWN' } })
            logSpy.mockRestore()
        })
    })

    describe('đăng ký kênh', () => {
        it('chỉ đăng ký đúng hai kênh AI', () => {
            registerAiIpc()

            const channels = vi.mocked(ipcMain.handle).mock.calls.map(([channel]) => channel)

            expect(channels).toEqual(['chat:send', 'connection:check'])
            expect(channels).toContain(IPC.CHAT_SEND)
            expect(channels).toContain(IPC.CONNECTION_CHECK)
        })
    })

    describe('không rò rỉ secret', () => {
        it('không phản hồi nào chứa key, header hay nội dung tin nhắn', async () => {
            const message = 'Nội dung tin nhắn bí mật'
            providerMock.send.mockResolvedValue({
                ok: false,
                error: { code: 'AUTH_FAILED', message: 'Key không hợp lệ.' }
            })
            providerMock.checkConnection.mockResolvedValue({
                ok: false,
                error: { code: 'NETWORK_ERROR', message: 'Không kết nối được.' }
            })

            const payload = validPayload()
            payload.messages = [{ role: 'user', content: message }]

            const responses = [
                await handleChatSend(trustedEvent, payload),
                await handleConnectionCheck(trustedEvent)
            ]

            for (const response of responses) {
                const serialized = JSON.stringify(response)
                expect(serialized).not.toContain(message)
                expect(serialized).not.toContain('Bearer')
                expect(serialized).not.toContain('Authorization')
                expect(serialized).not.toContain('nvapi-')
            }
        })
    })
})
