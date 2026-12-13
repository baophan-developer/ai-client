import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import { ChatMessage } from '@/features/chat/components/ChatMessage'
import { CHAT_MESSAGES, chatErrorMessage } from '@/features/chat/chat.constants'
import type { StoredMessage } from '@/shared/validators/session.schema'

const AT = '2026-01-02T03:04:05.000Z'

/** Tạo tin nhắn cho test. */
function message(overrides: Partial<StoredMessage> = {}): StoredMessage {
    return {
        id: '11111111-1111-4111-8111-111111111111',
        role: 'assistant',
        content: 'Nội dung',
        status: 'complete',
        createdAt: AT,
        ...overrides
    }
}

/** Render message trong router (cho link Cài đặt). */
function renderMessage(
    overrides: Partial<StoredMessage> = {},
    props: Partial<Parameters<typeof ChatMessage>[0]> = {}
): ReturnType<typeof render> {
    return render(
        <MemoryRouter>
            <ChatMessage
                message={message(overrides)}
                isStreaming={false}
                isLast
                canRetry
                retryDisabled={false}
                historyTruncated={false}
                onRetry={() => undefined}
                {...props}
            />
        </MemoryRouter>
    )
}

describe('ChatMessage', () => {
    it('render tin nhắn user dạng văn bản thuần, giữ xuống dòng', () => {
        renderMessage({ role: 'user', content: 'Dòng một\nDòng hai' })

        expect(screen.getByText(/Dòng một/)).toBeInTheDocument()
        expect(screen.getByLabelText(CHAT_MESSAGES.userRole)).toBeInTheDocument()
    })

    it('render Markdown của AI thành định dạng đọc được, HTML thô chỉ hiện dạng văn bản', () => {
        const { container } = renderMessage({
            content: '**đậm**\n\n# Tiêu đề\n\n- một\n- hai\n\n`inline`\n\n<script>alert(1)</script>'
        })

        expect(screen.getByText('đậm').tagName).toBe('STRONG')
        // F7 (D10): tiêu đề bị hạ cấp để không tạo outline cạnh tranh.
        expect(screen.getByRole('heading', { level: 3, name: 'Tiêu đề' })).toBeInTheDocument()
        expect(screen.getAllByRole('listitem')).toHaveLength(2)
        expect(screen.getByText('inline').tagName).toBe('CODE')

        // F7 (D2): HTML thô hiện ra đúng ký tự, không bao giờ tạo thẻ thực thi.
        expect(container.querySelector('script')).toBeNull()
        expect(screen.getByText('<script>alert(1)</script>')).toBeInTheDocument()
    })

    it('tin nhắn người dùng vẫn là văn bản thuần, không render Markdown', () => {
        const { container } = renderMessage({
            role: 'user',
            content: '**không đậm**\n# không tiêu đề'
        })

        expect(screen.getByText(/không đậm/)).toBeInTheDocument()
        expect(container.querySelector('strong')).toBeNull()
        expect(container.querySelector('h1')).toBeNull()
    })

    it('reasoning render pipeline an toàn, HTML thô vẫn chỉ là văn bản', async () => {
        const user = userEvent.setup()
        const { container } = renderMessage({
            content: 'Trả lời',
            reasoning: '<script>alert(1)</script><img src=x onerror=alert(2)>'
        })

        await user.click(screen.getByRole('button', { name: CHAT_MESSAGES.thinkingToggle }))

        expect(
            screen.getByText('<script>alert(1)</script><img src=x onerror=alert(2)>')
        ).toBeInTheDocument()
        expect(container.querySelector('script')).toBeNull()
        expect(container.querySelector('img')).toBeNull()
    })

    it('hiện con trỏ/ba chấm khi đang stream và chưa có nội dung', () => {
        renderMessage({ content: '', status: 'streaming' }, { isStreaming: true })

        expect(screen.getByLabelText(CHAT_MESSAGES.streamingLabel)).toBeInTheDocument()
    })

    it('banner lỗi dùng câu chữ đã map và có link Cài đặt cho lỗi key', async () => {
        const user = userEvent.setup()
        const onRetry = vi.fn()
        renderMessage({ status: 'error', content: '', error: { code: 'AUTH_FAILED' } }, { onRetry })

        expect(screen.getByRole('alert')).toHaveTextContent(chatErrorMessage('AUTH_FAILED'))
        expect(screen.getByRole('link', { name: CHAT_MESSAGES.openSettings })).toHaveAttribute(
            'href',
            '/settings'
        )

        await user.click(screen.getByRole('button', { name: CHAT_MESSAGES.retry }))
        expect(onRetry).toHaveBeenCalledTimes(1)
    })

    it('không hiện nút thử lại khi không phải tin cuối', () => {
        renderMessage(
            { status: 'error', content: '', error: { code: 'NETWORK_ERROR' } },
            { isLast: false }
        )

        expect(screen.queryByRole('button', { name: CHAT_MESSAGES.retry })).not.toBeInTheDocument()
    })

    it('hiện trạng thái đã dừng và cho thử lại', () => {
        renderMessage({ status: 'interrupted', content: 'Một nửa' })

        expect(screen.getByText(CHAT_MESSAGES.interrupted)).toBeInTheDocument()
        expect(screen.getByRole('button', { name: CHAT_MESSAGES.retry })).toBeInTheDocument()
    })

    it('ghi chú câu trả lời rỗng khi complete nhưng không có nội dung', () => {
        renderMessage({ content: '', status: 'complete' }, { canRetry: false })

        expect(screen.getByText(CHAT_MESSAGES.emptyAnswerNote)).toBeInTheDocument()
    })

    it('đóng được ghi chú câu trả lời rỗng', async () => {
        const user = userEvent.setup()
        renderMessage({ content: '', status: 'complete' }, { canRetry: false })

        await user.click(screen.getByRole('button', { name: CHAT_MESSAGES.dismissNote }))
        expect(screen.queryByText(CHAT_MESSAGES.emptyAnswerNote)).not.toBeInTheDocument()
    })

    it('ghi chú lịch sử bị cắt và đóng được', async () => {
        const user = userEvent.setup()
        renderMessage({}, { historyTruncated: true })

        expect(screen.getByText(CHAT_MESSAGES.historyTruncatedNote)).toBeInTheDocument()
        await user.click(screen.getByRole('button', { name: CHAT_MESSAGES.dismissNote }))

        expect(screen.queryByText(CHAT_MESSAGES.historyTruncatedNote)).not.toBeInTheDocument()
    })

    it('Thinking mặc định đóng khi đã có nội dung, mở/đóng bằng bàn phím', async () => {
        const user = userEvent.setup()
        renderMessage({ content: 'Câu trả lời', reasoning: 'Suy luận chi tiết' })

        const toggle = screen.getByRole('button', { name: CHAT_MESSAGES.thinkingToggle })
        expect(toggle).toHaveAttribute('aria-expanded', 'false')
        expect(screen.queryByText('Suy luận chi tiết')).not.toBeInTheDocument()

        await user.click(toggle)
        expect(toggle).toHaveAttribute('aria-expanded', 'true')
        expect(screen.getByText('Suy luận chi tiết')).toBeInTheDocument()
    })

    it('Thinking tự mở khi đang suy nghĩ và tự đóng khi nội dung bắt đầu', () => {
        const { rerender } = renderMessage(
            { content: '', reasoning: 'Suy luận', status: 'streaming' },
            { isStreaming: true }
        )

        expect(screen.getByText('Suy luận')).toBeInTheDocument()

        rerender(
            <MemoryRouter>
                <ChatMessage
                    message={message({
                        content: 'Bắt đầu trả lời',
                        reasoning: 'Suy luận',
                        status: 'streaming'
                    })}
                    isStreaming
                    isLast
                    canRetry={false}
                    retryDisabled={false}
                    historyTruncated={false}
                    onRetry={() => undefined}
                />
            </MemoryRouter>
        )

        expect(screen.queryByText('Suy luận')).not.toBeInTheDocument()
    })
})
