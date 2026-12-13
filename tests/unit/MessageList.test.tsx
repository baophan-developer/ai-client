import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { MessageList } from '@/features/chat/components/MessageList'
import { CHAT_MESSAGES } from '@/features/chat/chat.constants'
import type { StoredMessage } from '@/shared/validators/session.schema'

const SESSION_ID = '11111111-1111-4111-8111-111111111111'
const AT = '2026-01-02T03:04:05.000Z'

/** Tin nhắn mẫu. */
function message(id: string, role: StoredMessage['role'], content: string): StoredMessage {
    return { id, role, content, status: 'complete', createdAt: AT }
}

describe('MessageList', () => {
    afterEach(() => {
        delete (HTMLElement.prototype as unknown as { scrollTo?: unknown }).scrollTo
    })

    it('render đúng thứ tự, có nhãn log và aria-busy khi stream', () => {
        render(
            <MessageList
                sessionId={SESSION_ID}
                messages={[message('u1', 'user', 'Câu hỏi'), message('a1', 'assistant', 'Trả lời')]}
                isStreaming
                retryDisabled={false}
                historyTruncatedByMessage={{}}
                onRetry={() => undefined}
            />
        )

        const log = screen.getByRole('log', { name: CHAT_MESSAGES.messageListLabel })
        expect(log).toHaveAttribute('aria-busy', 'true')
        const texts = screen.getAllByText(/Câu hỏi|Trả lời/).map((element) => element.textContent)
        expect(texts).toEqual(['Câu hỏi', 'Trả lời'])
    })

    it('hiện nút cuộn xuống khi người dùng cuộn lên và cuộn lại khi bấm', async () => {
        const scrollTo = vi.fn()
        Object.defineProperty(HTMLElement.prototype, 'scrollTo', {
            configurable: true,
            value: scrollTo
        })

        render(
            <MessageList
                sessionId={SESSION_ID}
                messages={[message('u1', 'user', 'Câu hỏi'), message('a1', 'assistant', 'Trả lời')]}
                isStreaming={false}
                retryDisabled={false}
                historyTruncatedByMessage={{}}
                onRetry={() => undefined}
            />
        )

        const log = screen.getByRole('log')
        Object.defineProperty(log, 'scrollHeight', { configurable: true, value: 1_000 })
        Object.defineProperty(log, 'clientHeight', { configurable: true, value: 300 })
        log.scrollTop = 0
        scrollTo.mockClear()

        fireEvent.scroll(log)

        const button = await screen.findByRole('button', { name: CHAT_MESSAGES.scrollToLatest })
        const user = userEvent.setup()
        await user.click(button)

        expect(scrollTo).toHaveBeenCalled()
        await waitFor(() =>
            expect(
                screen.queryByRole('button', { name: CHAT_MESSAGES.scrollToLatest })
            ).not.toBeInTheDocument()
        )
    })

    it('không hiện nút cuộn khi đang bám đáy', () => {
        render(
            <MessageList
                sessionId={SESSION_ID}
                messages={[message('u1', 'user', 'Câu hỏi')]}
                isStreaming={false}
                retryDisabled={false}
                historyTruncatedByMessage={{}}
                onRetry={() => undefined}
            />
        )

        expect(
            screen.queryByRole('button', { name: CHAT_MESSAGES.scrollToLatest })
        ).not.toBeInTheDocument()
    })

    it('render hội thoại 300 tin nhắn trong thời gian chấp nhận được', () => {
        const messages = Array.from({ length: 300 }, (_, index) =>
            message(
                `m${index}`,
                index % 2 === 0 ? 'user' : 'assistant',
                `Nội dung tin nhắn số ${index}`
            )
        )

        const startedAt = performance.now()
        render(
            <MessageList
                sessionId={SESSION_ID}
                messages={messages}
                isStreaming={false}
                retryDisabled={false}
                historyTruncatedByMessage={{}}
                onRetry={() => undefined}
            />
        )
        const elapsed = performance.now() - startedAt

        expect(screen.getByText('Nội dung tin nhắn số 299')).toBeInTheDocument()
        // JSDOM chậm hơn trình duyệt thật; trần rộng để không flaky nhưng vẫn bắt hồi quy nặng.
        expect(elapsed).toBeLessThan(2_000)
    })
})
