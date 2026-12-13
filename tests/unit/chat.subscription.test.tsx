import { act, renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { ChatStreamEvent } from '@/shared/types/chat'
import { useConversation } from '@/features/chat/hooks/useConversation'
import { resetChatForTests, useChatStore } from '@/features/chat/store/chat.store'
import {
    acquireChatSubscription,
    getChatSubscriptionCount,
    releaseChatSubscription,
    resetChatSubscriptionForTests
} from '@/features/chat/services/chat.subscription'

const chatClientMock = vi.hoisted(() => ({
    onEvent: vi.fn()
}))

vi.mock('@/infrastructure/ai/chat.client', () => ({ chatClient: chatClientMock }))

const SESSION_ID = '11111111-1111-4111-8111-111111111111'
const MESSAGE_ID = '22222222-2222-4222-8222-222222222222'
const AT = '2026-01-02T03:04:05.000Z'

/** Sự kiện chat tối thiểu. */
function event(overrides: Partial<ChatStreamEvent> = {}): ChatStreamEvent {
    return {
        requestId: 'request-1',
        seq: 1,
        type: 'delta',
        sessionId: SESSION_ID,
        messageId: MESSAGE_ID,
        content: 'Xin',
        ...overrides
    } as ChatStreamEvent
}

describe('chat subscription', () => {
    beforeEach(() => {
        vi.clearAllMocks()
        resetChatForTests()
        resetChatSubscriptionForTests()
    })

    it('chỉ đăng ký một listener khi nhiều nơi cùng dùng (ref-count)', () => {
        const unsubscribe = vi.fn()
        chatClientMock.onEvent.mockReturnValue(unsubscribe)

        acquireChatSubscription()
        acquireChatSubscription()

        expect(chatClientMock.onEvent).toHaveBeenCalledTimes(1)
        expect(getChatSubscriptionCount()).toBe(1)

        releaseChatSubscription()
        expect(unsubscribe).not.toHaveBeenCalled()

        releaseChatSubscription()
        expect(unsubscribe).toHaveBeenCalledTimes(1)
        expect(getChatSubscriptionCount()).toBe(0)
    })

    it('chuyển sự kiện vào store và bỏ qua sau khi gỡ listener', () => {
        let listener: ((payload: ChatStreamEvent) => void) | null = null
        const unsubscribe = vi.fn()
        chatClientMock.onEvent.mockImplementation(
            (callback: (payload: ChatStreamEvent) => void) => {
                listener = callback
                return unsubscribe
            }
        )
        const applyEvent = vi.spyOn(useChatStore.getState(), 'applyEvent')

        acquireChatSubscription()
        act(() => {
            listener?.(event())
        })

        expect(applyEvent).toHaveBeenCalledWith(event())
    })

    it('không tăng ref-count sau reset', () => {
        chatClientMock.onEvent.mockReturnValue(vi.fn())
        acquireChatSubscription()
        resetChatSubscriptionForTests()

        expect(getChatSubscriptionCount()).toBe(0)
        expect(chatClientMock.onEvent).toHaveBeenCalledTimes(1)
    })
})

describe('useConversation', () => {
    beforeEach(() => {
        resetChatForTests()
    })

    it('gộp buffer đang stream vào tin nhắn đã tải', () => {
        useChatStore.setState({
            messagesBySession: {
                [SESSION_ID]: [
                    {
                        id: MESSAGE_ID,
                        role: 'assistant',
                        content: '',
                        status: 'streaming',
                        createdAt: AT
                    }
                ]
            },
            liveBuffers: {
                [`${SESSION_ID}:${MESSAGE_ID}`]: {
                    sessionId: SESSION_ID,
                    messageId: MESSAGE_ID,
                    requestId: 'request-1',
                    content: 'Nội dung live',
                    reasoning: 'Nghĩ',
                    lastSeq: 2,
                    status: 'streaming'
                }
            }
        })

        const { result } = renderHook(() => useConversation(SESSION_ID))

        expect(result.current[0]).toMatchObject({
            content: 'Nội dung live',
            reasoning: 'Nghĩ',
            status: 'streaming'
        })
    })

    it('thêm tin nhắn tạm khi buffer chưa kịp có trong danh sách', () => {
        useChatStore.setState({
            messagesBySession: { [SESSION_ID]: [] },
            liveBuffers: {
                [`${SESSION_ID}:${MESSAGE_ID}`]: {
                    sessionId: SESSION_ID,
                    messageId: MESSAGE_ID,
                    requestId: 'request-1',
                    content: 'Chưa seed',
                    reasoning: '',
                    lastSeq: 1,
                    status: 'streaming'
                }
            }
        })

        const { result } = renderHook(() => useConversation(SESSION_ID))

        expect(result.current).toHaveLength(1)
        expect(result.current[0]).toMatchObject({
            id: MESSAGE_ID,
            role: 'assistant',
            content: 'Chưa seed'
        })
    })

    it('trả rỗng khi chưa chọn session', () => {
        const { result } = renderHook(() => useConversation(null))

        expect(result.current).toEqual([])
    })
})
