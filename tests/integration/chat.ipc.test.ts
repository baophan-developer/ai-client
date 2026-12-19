import type { IpcMainInvokeEvent } from 'electron'
import { ipcMain } from 'electron'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { ChatStreamEvent } from '../../src/renderer/src/shared/types/chat'

vi.mock('electron', () => ({ ipcMain: { handle: vi.fn() } }))

const serviceMock = vi.hoisted(() => ({
    submit: vi.fn(),
    abort: vi.fn(),
    retry: vi.fn(),
    getActive: vi.fn(),
    abortSessionAndWait: vi.fn(),
    shutdown: vi.fn(),
    activeCount: vi.fn()
}))

vi.mock('@main/services/chat/chat.provider', () => ({
    getChatService: () => serviceMock
}))

import {
    handleChatAbort,
    handleChatGetActive,
    handleChatRetry,
    handleChatSubmit,
    registerChatIpc
} from '@main/ipc/chat.ipc'
import { IPC } from '@main/ipc/channels'

const SESSION_ID = '11111111-1111-4111-8111-111111111111'
const MESSAGE_ID = '22222222-2222-4222-8222-222222222222'
const AT = '2026-01-02T03:04:05.000Z'

/** webContents giả đủ cho `createWebContentsTarget` và gửi sự kiện. */
function createWebContents(): {
    id: number
    isDestroyed: () => boolean
    send: ReturnType<typeof vi.fn>
    once: ReturnType<typeof vi.fn>
    on: ReturnType<typeof vi.fn>
    removeListener: ReturnType<typeof vi.fn>
} {
    return {
        id: 42,
        isDestroyed: () => false,
        send: vi.fn(),
        once: vi.fn(),
        on: vi.fn(),
        removeListener: vi.fn()
    }
}

/** IpcMainInvokeEvent tối thiểu cho chat handlers. */
function createEvent(url: string | null, webContents = createWebContents()): IpcMainInvokeEvent {
    return {
        senderFrame: url === null ? null : { url },
        sender: webContents
    } as unknown as IpcMainInvokeEvent
}

const SUBMIT_DATA = {
    userMessage: {
        id: MESSAGE_ID,
        role: 'user' as const,
        content: 'Xin chào',
        status: 'complete' as const,
        createdAt: AT
    },
    assistantMessage: {
        id: SESSION_ID,
        role: 'assistant' as const,
        content: '',
        status: 'streaming' as const,
        createdAt: AT
    },
    requestId: 'request-1',
    historyTruncated: false
}

describe('chat IPC', () => {
    beforeEach(() => {
        vi.clearAllMocks()
        serviceMock.submit.mockResolvedValue({ ok: true, data: SUBMIT_DATA })
        serviceMock.abort.mockResolvedValue({ ok: true, data: { aborted: true } })
        serviceMock.retry.mockResolvedValue({
            ok: true,
            data: {
                assistantMessage: SUBMIT_DATA.assistantMessage,
                requestId: 'request-2',
                historyTruncated: false
            }
        })
        serviceMock.getActive.mockReturnValue({ streams: [] })
    })

    it('chuyển sessionId/tek cho service và tạo target từ đúng cửa sổ', async () => {
        const webContents = createWebContents()
        const event = createEvent('file:///D:/app/out/renderer/index.html', webContents)

        const result = await handleChatSubmit(event, { sessionId: SESSION_ID, text: 'Xin chào' })

        expect(result).toEqual({ ok: true, data: SUBMIT_DATA })
        expect(serviceMock.submit).toHaveBeenCalledWith({
            sessionId: SESSION_ID,
            text: 'Xin chào',
            target: expect.objectContaining({ id: 42 })
        })
    })

    it('target chỉ gửi sự kiện chat tới cửa sổ khởi tạo, đúng kênh', async () => {
        const webContents = createWebContents()
        const event = createEvent('file:///D:/app/out/renderer/index.html', webContents)
        serviceMock.submit.mockImplementation(
            async (input: { target: { send: (e: ChatStreamEvent) => void } }) => {
                input.target.send({
                    requestId: 'request-1',
                    seq: 0,
                    type: 'started',
                    sessionId: SESSION_ID,
                    messageId: MESSAGE_ID
                })
                return { ok: true, data: SUBMIT_DATA }
            }
        )

        await handleChatSubmit(event, { sessionId: SESSION_ID, text: 'Xin chào' })

        expect(webContents.send).toHaveBeenCalledWith('chat:stream:event', {
            requestId: 'request-1',
            seq: 0,
            type: 'started',
            sessionId: SESSION_ID,
            messageId: MESSAGE_ID
        })
    })

    it('từ chối payload submit sai trước khi chạm service', async () => {
        const invalid: unknown[] = [
            undefined,
            null,
            {},
            { sessionId: 'bad', text: 'x' },
            { sessionId: '../traversal', text: 'x' },
            { sessionId: SESSION_ID },
            { sessionId: SESSION_ID, text: 42 },
            { sessionId: SESSION_ID, text: 'x', extra: true },
            { sessionId: SESSION_ID, text: 'x'.repeat(600_001) }
        ]

        for (const payload of invalid) {
            const result = await handleChatSubmit(createEvent('file:///app'), payload)
            expect(result).toMatchObject({ ok: false, error: { code: 'INVALID_INPUT' } })
        }

        expect(serviceMock.submit).not.toHaveBeenCalled()
    })

    it('xử lý abort/retry với payload hợp lệ', async () => {
        await handleChatAbort(createEvent('file:///app'), { sessionId: SESSION_ID })
        await handleChatRetry(createEvent('file:///app'), { sessionId: SESSION_ID })

        expect(serviceMock.abort).toHaveBeenCalledWith(SESSION_ID)
        expect(serviceMock.retry).toHaveBeenCalledWith({
            sessionId: SESSION_ID,
            target: expect.objectContaining({ id: 42 })
        })
    })

    it('từ chối abort/retry với payload sai', async () => {
        for (const payload of [
            undefined,
            {},
            { sessionId: 'bad' },
            { sessionId: SESSION_ID, x: 1 }
        ]) {
            expect(await handleChatAbort(createEvent('file:///app'), payload)).toMatchObject({
                ok: false,
                error: { code: 'INVALID_INPUT' }
            })
            expect(await handleChatRetry(createEvent('file:///app'), payload)).toMatchObject({
                ok: false,
                error: { code: 'INVALID_INPUT' }
            })
        }

        expect(serviceMock.abort).not.toHaveBeenCalled()
        expect(serviceMock.retry).not.toHaveBeenCalled()
    })

    it('trả ảnh chụp getActive', async () => {
        serviceMock.getActive.mockReturnValue({
            streams: [
                {
                    sessionId: SESSION_ID,
                    messageId: MESSAGE_ID,
                    requestId: 'request-1',
                    content: 'Xin',
                    reasoning: 'Nghĩ',
                    lastSeq: 3
                }
            ]
        })

        const result = await handleChatGetActive(createEvent('file:///app'))

        expect(result).toEqual({
            ok: true,
            data: {
                streams: [
                    {
                        sessionId: SESSION_ID,
                        messageId: MESSAGE_ID,
                        requestId: 'request-1',
                        content: 'Xin',
                        reasoning: 'Nghĩ',
                        lastSeq: 3
                    }
                ]
            }
        })
    })

    it('từ chối mọi handler khi frame không tin cậy', async () => {
        const event = createEvent('https://evil.example/')

        expect(await handleChatSubmit(event, { sessionId: SESSION_ID, text: 'x' })).toMatchObject({
            ok: false
        })
        expect(await handleChatAbort(event, { sessionId: SESSION_ID })).toMatchObject({ ok: false })
        expect(await handleChatRetry(event, { sessionId: SESSION_ID })).toMatchObject({ ok: false })
        expect(await handleChatGetActive(event)).toMatchObject({ ok: false })

        expect(serviceMock.submit).not.toHaveBeenCalled()
        expect(serviceMock.abort).not.toHaveBeenCalled()
        expect(serviceMock.retry).not.toHaveBeenCalled()
        expect(serviceMock.getActive).not.toHaveBeenCalled()
    })

    it('map exception ngoài dự kiến thành UNKNOWN và không log nội dung', async () => {
        const logSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined)
        serviceMock.submit.mockRejectedValue(new Error('hỏng với nội dung bí mật'))

        const result = await handleChatSubmit(createEvent('file:///app'), {
            sessionId: SESSION_ID,
            text: 'nội dung bí mật'
        })

        expect(result).toMatchObject({ ok: false, error: { code: 'UNKNOWN' } })
        expect(JSON.stringify(logSpy.mock.calls)).not.toContain('nội dung bí mật')
        logSpy.mockRestore()
    })

    it('đăng ký đúng bốn kênh chat', () => {
        registerChatIpc()

        const channels = vi.mocked(ipcMain.handle).mock.calls.map(([channel]) => channel)

        expect(channels).toEqual(['chat:submit', 'chat:abort', 'chat:retry', 'chat:get-active'])
        expect(channels).toContain(IPC.CHAT_SUBMIT)
        expect(channels).not.toContain('chat:stream:event')
    })
})
