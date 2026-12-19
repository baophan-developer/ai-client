import { beforeEach, describe, expect, it, vi } from 'vitest'
import { toast } from 'sonner'
import type { ChatStreamEvent } from '@/shared/types/chat'
import type { StoredMessage, StoredSession } from '@/shared/validators/session.schema'
import {
    flushChatUpdatesForTests,
    resetChatForTests,
    useChatStore
} from '@/features/chat/store/chat.store'
import { useSessionActivityStore } from '@/shared/stores/sessionActivity.store'

const chatClientMock = vi.hoisted(() => ({
    submit: vi.fn(),
    abort: vi.fn(),
    retry: vi.fn(),
    getActive: vi.fn(),
    onEvent: vi.fn()
}))

const sessionClientMock = vi.hoisted(() => ({
    get: vi.fn()
}))

vi.mock('@/infrastructure/ai/chat.client', () => ({ chatClient: chatClientMock }))
vi.mock('@/infrastructure/storage/session.client', () => ({
    sessionClient: sessionClientMock
}))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

const SESSION_ID = '11111111-1111-4111-8111-111111111111'
const OTHER_SESSION_ID = '22222222-2222-4222-8222-222222222222'
const MESSAGE_ID = '33333333-3333-4333-8333-333333333333'
const AT = '2026-01-02T03:04:05.000Z'

/** Tạo tin nhắn. */
function message(
    id: string,
    role: StoredMessage['role'],
    content: string,
    status: StoredMessage['status'] = 'complete',
    overrides: Partial<StoredMessage> = {}
): StoredMessage {
    return { id, role, content, status, createdAt: AT, ...overrides }
}

/** Tạo session. */
function session(id: string, messages: StoredMessage[] = []): StoredSession {
    return {
        schemaVersion: 2,
        id,
        title: 'Hội thoại',
        createdAt: AT,
        updatedAt: AT,
        messages
    }
}

/** Sự kiện chat. */
function event(
    type: ChatStreamEvent['type'],
    overrides: Partial<ChatStreamEvent> = {}
): ChatStreamEvent {
    return {
        requestId: 'request-1',
        seq: 1,
        type,
        sessionId: SESSION_ID,
        messageId: MESSAGE_ID,
        ...overrides
    } as ChatStreamEvent
}

describe('chat store', () => {
    beforeEach(() => {
        vi.clearAllMocks()
        resetChatForTests()
        sessionClientMock.get.mockResolvedValue({
            ok: true,
            data: { session: session(SESSION_ID) }
        })
        chatClientMock.getActive.mockResolvedValue({ ok: true, data: { streams: [] } })
        chatClientMock.abort.mockResolvedValue({ ok: true, data: { aborted: true } })
    })

    it('tải tin nhắn, đánh dấu ready và chọn session', async () => {
        sessionClientMock.get.mockResolvedValue({
            ok: true,
            data: {
                session: session(SESSION_ID, [
                    message('a', 'user', 'Câu hỏi'),
                    message('b', 'assistant', 'Trả lời')
                ])
            }
        })

        await useChatStore.getState().loadSession(SESSION_ID)

        const state = useChatStore.getState()
        expect(state.loadStatusBySession[SESSION_ID]).toBe('ready')
        expect(state.messagesBySession[SESSION_ID]).toHaveLength(2)
        expect(chatClientMock.getActive).toHaveBeenCalledTimes(1)
    })

    it('đồng bộ luồng đang chạy vào buffer và activity khi tải lại', async () => {
        chatClientMock.getActive.mockResolvedValue({
            ok: true,
            data: {
                streams: [
                    {
                        sessionId: SESSION_ID,
                        messageId: MESSAGE_ID,
                        requestId: 'request-1',
                        content: 'Dở',
                        reasoning: 'Nghĩ',
                        lastSeq: 5
                    }
                ]
            }
        })
        sessionClientMock.get.mockResolvedValue({
            ok: true,
            data: {
                session: session(SESSION_ID, [
                    message('a', 'user', 'Câu hỏi'),
                    message(MESSAGE_ID, 'assistant', 'Dở', 'streaming')
                ])
            }
        })

        await useChatStore.getState().loadSession(SESSION_ID)

        expect(useChatStore.getState().liveBuffers[`${SESSION_ID}:${MESSAGE_ID}`]).toMatchObject({
            content: 'Dở',
            reasoning: 'Nghĩ',
            lastSeq: 5,
            status: 'streaming'
        })
        expect(useChatStore.getState().activeStreamBySession[SESSION_ID]).toEqual({
            requestId: 'request-1',
            messageId: MESSAGE_ID
        })
        expect(useSessionActivityStore.getState().generatingSessionIds[SESSION_ID]).toBe(true)
    })

    it('map lỗi tải và giữ trạng thái error', async () => {
        sessionClientMock.get.mockResolvedValue({
            ok: false,
            error: { code: 'SESSION_NOT_FOUND', message: 'mất' }
        })

        await useChatStore.getState().loadSession(SESSION_ID)

        expect(useChatStore.getState().loadStatusBySession[SESSION_ID]).toBe('error')
        expect(useChatStore.getState().loadErrorBySession[SESSION_ID]?.code).toBe(
            'SESSION_NOT_FOUND'
        )
    })

    it('giới hạn số session giữ tin nhắn trong bộ nhớ', async () => {
        sessionClientMock.get.mockImplementation(async (id: string) => ({
            ok: true,
            data: { session: session(id, [message(`${id}-m`, 'user', 'x')]) }
        }))

        const ids = Array.from(
            { length: 7 },
            (_, index) => `0000000${index}-0000-4000-8000-000000000000`
        )
        for (const id of ids) await useChatStore.getState().loadSession(id)

        expect(Object.keys(useChatStore.getState().messagesBySession)).toHaveLength(5)
        expect(useChatStore.getState().messagesBySession[ids[0]]).toBeUndefined()
        expect(useChatStore.getState().messagesBySession[ids[6]]).toBeDefined()
    })

    it('submit thành công: thêm user + assistant, đặt active, xóa draft và bật activity', async () => {
        await useChatStore.getState().loadSession(SESSION_ID)
        useChatStore.getState().setDraft(SESSION_ID, 'Xin chào')
        chatClientMock.submit.mockResolvedValue({
            ok: true,
            data: {
                userMessage: message('u1', 'user', 'Xin chào'),
                assistantMessage: message(MESSAGE_ID, 'assistant', '', 'streaming'),
                requestId: 'request-1',
                historyTruncated: false
            }
        })

        const result = await useChatStore.getState().submit(SESSION_ID, 'Xin chào')

        expect(result).toEqual({ ok: true, data: undefined })
        const state = useChatStore.getState()
        expect(state.messagesBySession[SESSION_ID].map((item) => item.id)).toEqual([
            'u1',
            MESSAGE_ID
        ])
        expect(state.activeStreamBySession[SESSION_ID]).toEqual({
            requestId: 'request-1',
            messageId: MESSAGE_ID
        })
        expect(state.draftsBySession[SESSION_ID]).toBe('')
        expect(useSessionActivityStore.getState().generatingSessionIds[SESSION_ID]).toBe(true)
    })

    it('submit lỗi: giữ draft, tải lại dữ liệu và trả câu chữ đã map', async () => {
        await useChatStore.getState().loadSession(SESSION_ID)
        useChatStore.getState().setDraft(SESSION_ID, 'Giữ nguyên')
        chatClientMock.submit.mockResolvedValue({
            ok: false,
            error: { code: 'AUTH_FAILED', message: 'raw' }
        })

        const result = await useChatStore.getState().submit(SESSION_ID, 'Giữ nguyên')

        expect(result).toMatchObject({
            ok: false,
            error: { code: 'AUTH_FAILED', message: expect.stringContaining('API Key') }
        })
        expect(useChatStore.getState().draftsBySession[SESSION_ID]).toBe('Giữ nguyên')
        expect(sessionClientMock.get).toHaveBeenCalledTimes(2)
    })

    it('không gửi IPC khi văn bản rỗng hoặc quá dài', async () => {
        await useChatStore.getState().loadSession(SESSION_ID)

        expect(await useChatStore.getState().submit(SESSION_ID, '   ')).toMatchObject({
            ok: false,
            error: { code: 'INVALID_INPUT' }
        })
        expect(await useChatStore.getState().submit(SESSION_ID, 'x'.repeat(300_001))).toMatchObject(
            {
                ok: false,
                error: { code: 'INVALID_INPUT' }
            }
        )

        expect(chatClientMock.submit).not.toHaveBeenCalled()
    })

    it('gộp delta vào buffer theo nhịp throttled và bỏ qua seq cũ', () => {
        useChatStore.getState().applyEvent(event('delta', { seq: 2, content: 'Xin' }))
        useChatStore.getState().applyEvent(event('delta', { seq: 1, content: 'Cũ' }))

        // Chưa tới nhịp flush: state chưa đổi, nhưng sau flush có nội dung mới nhất.
        expect(useChatStore.getState().liveBuffers).toEqual({})

        return flushChatUpdatesForTests().then(() => {
            expect(
                useChatStore.getState().liveBuffers[`${SESSION_ID}:${MESSAGE_ID}`]
            ).toMatchObject({ content: 'Xin', lastSeq: 2 })
        })
    })

    it('burst 1.000 delta vẫn giữ đúng thứ tự và gộp cập nhật', async () => {
        for (let index = 0; index < 1_000; index += 1) {
            useChatStore
                .getState()
                .applyEvent(event('delta', { seq: index, content: String(index % 10) }))
        }

        await flushChatUpdatesForTests()

        const buffer = useChatStore.getState().liveBuffers[`${SESSION_ID}:${MESSAGE_ID}`]
        const expected = Array.from({ length: 1_000 }, (_, index) => String(index % 10)).join('')
        expect(buffer.content).toBe(expected)
        expect(buffer.lastSeq).toBe(999)
    })

    it('terminal gộp nội dung vào tin nhắn đã tải, xóa buffer và tắt activity', async () => {
        sessionClientMock.get.mockResolvedValue({
            ok: true,
            data: {
                session: session(SESSION_ID, [
                    message('u1', 'user', 'Câu hỏi'),
                    message(MESSAGE_ID, 'assistant', '', 'streaming')
                ])
            }
        })
        await useChatStore.getState().loadSession(SESSION_ID)

        useChatStore.getState().applyEvent(event('delta', { seq: 1, content: 'Trả lời' }))
        useChatStore.getState().applyEvent(event('done', { seq: 2, finishReason: 'stop' }))

        const state = useChatStore.getState()
        expect(state.messagesBySession[SESSION_ID][1]).toMatchObject({
            content: 'Trả lời',
            status: 'complete',
            finishReason: 'stop'
        })
        expect(state.liveBuffers[`${SESSION_ID}:${MESSAGE_ID}`]).toBeUndefined()
        expect(state.activeStreamBySession[SESSION_ID]).toBeUndefined()
        expect(useSessionActivityStore.getState().generatingSessionIds[SESSION_ID]).toBeUndefined()
    })

    it('terminal lỗi ghi mã lỗi vào tin nhắn', async () => {
        sessionClientMock.get.mockResolvedValue({
            ok: true,
            data: {
                session: session(SESSION_ID, [message(MESSAGE_ID, 'assistant', '', 'streaming')])
            }
        })
        await useChatStore.getState().loadSession(SESSION_ID)

        useChatStore.getState().applyEvent(
            event('error', {
                seq: 1,
                error: { code: 'NETWORK_ERROR', message: 'mất mạng' },
                partial: true
            } as Partial<ChatStreamEvent>)
        )

        expect(useChatStore.getState().messagesBySession[SESSION_ID][0]).toMatchObject({
            status: 'error',
            error: { code: 'NETWORK_ERROR' }
        })
    })

    it('terminal cho session không hiển thị: bỏ buffer nhưng dữ liệu cuối do Main đã lưu', () => {
        useChatStore
            .getState()
            .applyEvent(event('delta', { sessionId: OTHER_SESSION_ID, seq: 1, content: 'x' }))
        useChatStore.getState().applyEvent(event('done', { sessionId: OTHER_SESSION_ID, seq: 2 }))

        expect(
            useChatStore.getState().liveBuffers[`${OTHER_SESSION_ID}:${MESSAGE_ID}`]
        ).toBeUndefined()
        expect(
            useSessionActivityStore.getState().generatingSessionIds[OTHER_SESSION_ID]
        ).toBeUndefined()
    })

    it('stop gọi abort và aborted chuyển tin nhắn sang interrupted', async () => {
        sessionClientMock.get.mockResolvedValue({
            ok: true,
            data: {
                session: session(SESSION_ID, [message(MESSAGE_ID, 'assistant', '', 'streaming')])
            }
        })
        await useChatStore.getState().loadSession(SESSION_ID)
        useChatStore.getState().applyEvent(event('delta', { seq: 1, content: 'dở' }))

        const stop = useChatStore.getState().stop(SESSION_ID)
        useChatStore.getState().applyEvent(event('aborted', { seq: 2 }))
        await stop

        expect(chatClientMock.abort).toHaveBeenCalledWith(SESSION_ID)
        expect(useChatStore.getState().messagesBySession[SESSION_ID][0]).toMatchObject({
            status: 'interrupted',
            content: 'dở'
        })
    })

    it('retry reset tin nhắn lỗi, tạo buffer mới và đặt active', async () => {
        sessionClientMock.get.mockResolvedValue({
            ok: true,
            data: {
                session: session(SESSION_ID, [
                    message('u1', 'user', 'Câu hỏi'),
                    message(MESSAGE_ID, 'assistant', 'dở', 'error', {
                        error: { code: 'NETWORK_ERROR' }
                    })
                ])
            }
        })
        await useChatStore.getState().loadSession(SESSION_ID)
        chatClientMock.retry.mockResolvedValue({
            ok: true,
            data: {
                assistantMessage: message(MESSAGE_ID, 'assistant', '', 'streaming'),
                requestId: 'request-2',
                historyTruncated: false
            }
        })

        const result = await useChatStore.getState().retry(SESSION_ID)

        expect(result).toEqual({ ok: true, data: undefined })
        const state = useChatStore.getState()
        expect(state.messagesBySession[SESSION_ID][1]).toMatchObject({
            content: '',
            status: 'streaming'
        })
        expect(state.activeStreamBySession[SESSION_ID]).toEqual({
            requestId: 'request-2',
            messageId: MESSAGE_ID
        })
        expect(state.liveBuffers[`${SESSION_ID}:${MESSAGE_ID}`]).toMatchObject({
            requestId: 'request-2',
            status: 'streaming'
        })
        expect(useSessionActivityStore.getState().generatingSessionIds[SESSION_ID]).toBe(true)
    })

    it('draft được giữ riêng theo session', () => {
        useChatStore.getState().setDraft(SESSION_ID, 'một')
        useChatStore.getState().setDraft(OTHER_SESSION_ID, 'hai')

        expect(useChatStore.getState().draftsBySession[SESSION_ID]).toBe('một')
        expect(useChatStore.getState().draftsBySession[OTHER_SESSION_ID]).toBe('hai')
    })

    it('không tự gửi/hiện toast khi abort lỗi nhưng vẫn trả lỗi đã map', async () => {
        useChatStore.getState().applyEvent(event('delta', { seq: 1, content: 'x' }))
        chatClientMock.abort.mockResolvedValue({
            ok: false,
            error: { code: 'UNKNOWN', message: 'raw' }
        })

        const result = await useChatStore.getState().stop(SESSION_ID)

        expect(result).toMatchObject({ ok: false, error: { code: 'UNKNOWN' } })
        expect(toast.error).not.toHaveBeenCalled()
    })
})
