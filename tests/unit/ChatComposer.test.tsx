import { useState } from 'react'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { toast } from 'sonner'
import { ChatComposer } from '@/features/chat/components/ChatComposer'
import { CHAT_MESSAGES } from '@/features/chat/chat.constants'
import { MAX_CHAT_MESSAGE_LENGTH } from '@/shared/constants/chat.constants'
import type { Result } from '@/shared/types/result'
import { fail, ok } from '@/shared/utils/result'

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

const SESSION_ID = '11111111-1111-4111-8111-111111111111'

interface ComposerOptions {
    initialDraft?: string
    onSend?: (text: string) => Promise<Result<void>>
    onStop?: () => Promise<Result<void>>
    isStreaming?: boolean
    disabled?: boolean
    disabledReason?: string | null
}

/** Render composer có state draft thật. */
function renderComposer(options: ComposerOptions = {}): {
    getDraft: () => string
    onSend: ReturnType<typeof vi.fn>
    onStop: ReturnType<typeof vi.fn>
} {
    const onSend = vi.fn(options.onSend ?? (async () => ok(undefined)))
    const onStop = vi.fn(options.onStop ?? (async () => ok(undefined)))

    function Harness(): React.JSX.Element {
        const [draft, setDraft] = useState(options.initialDraft ?? '')
        return (
            <ChatComposer
                sessionId={SESSION_ID}
                draft={draft}
                onDraftChange={setDraft}
                onSend={onSend}
                onStop={onStop}
                isStreaming={options.isStreaming ?? false}
                isSubmitting={false}
                isAborting={false}
                disabled={options.disabled ?? false}
                disabledReason={options.disabledReason ?? null}
            />
        )
    }

    render(<Harness />)
    return {
        getDraft: () =>
            (screen.getByLabelText(CHAT_MESSAGES.inputLabel) as HTMLTextAreaElement).value,
        onSend,
        onStop
    }
}

describe('ChatComposer', () => {
    beforeEach(() => {
        vi.clearAllMocks()
    })

    it('Enter gửi tin nhắn và giữ nguyên draft do store quyết định', async () => {
        const user = userEvent.setup()
        const harness = renderComposer({ initialDraft: 'Xin chào' })

        await user.click(screen.getByLabelText(CHAT_MESSAGES.inputLabel))
        await user.keyboard('{Enter}')

        expect(harness.onSend).toHaveBeenCalledWith('Xin chào')
    })

    it('Shift+Enter xuống dòng, không gửi', async () => {
        const user = userEvent.setup()
        const harness = renderComposer({ initialDraft: 'Dòng một' })

        const textarea = screen.getByLabelText(CHAT_MESSAGES.inputLabel)
        await user.click(textarea)
        await user.keyboard('{Shift>}{Enter}{/Shift}')

        expect(harness.onSend).not.toHaveBeenCalled()
        expect(harness.getDraft()).toContain('\n')
    })

    it('Enter trong lúc IME tổ hợp không gửi', () => {
        const harness = renderComposer({ initialDraft: 'tiếng việt' })

        fireEvent.keyDown(screen.getByLabelText(CHAT_MESSAGES.inputLabel), {
            key: 'Enter',
            code: 'Enter',
            keyCode: 229
        })

        expect(harness.onSend).not.toHaveBeenCalled()
    })

    it('nút gửi bật khi có nội dung và gọi onSend', async () => {
        const user = userEvent.setup()
        const harness = renderComposer()

        await user.type(screen.getByLabelText(CHAT_MESSAGES.inputLabel), 'Xin chào')
        await user.click(screen.getByRole('button', { name: CHAT_MESSAGES.send }))

        expect(harness.onSend).toHaveBeenCalledWith('Xin chào')
    })

    it('không gửi khi draft rỗng hoặc chỉ khoảng trắng', () => {
        const harness = renderComposer({ initialDraft: '   ' })

        fireEvent.keyDown(screen.getByLabelText(CHAT_MESSAGES.inputLabel), { key: 'Enter' })

        expect(harness.onSend).not.toHaveBeenCalled()
    })

    it('báo lỗi và không gửi khi vượt giới hạn ký tự', async () => {
        const user = userEvent.setup()
        const harness = renderComposer({ initialDraft: 'x'.repeat(MAX_CHAT_MESSAGE_LENGTH + 1) })

        expect(screen.getByRole('button', { name: CHAT_MESSAGES.send })).toBeDisabled()
        expect(
            screen.getByText(
                CHAT_MESSAGES.lengthCounter(MAX_CHAT_MESSAGE_LENGTH + 1, MAX_CHAT_MESSAGE_LENGTH)
            )
        ).toBeInTheDocument()

        await user.click(screen.getByLabelText(CHAT_MESSAGES.inputLabel))
        await user.keyboard('{Enter}')

        expect(harness.onSend).not.toHaveBeenCalled()
        expect(screen.getByRole('alert')).toHaveTextContent(
            CHAT_MESSAGES.tooLong(MAX_CHAT_MESSAGE_LENGTH)
        )
    })

    it('khi đang stream hiện nút Dừng và gọi onStop', async () => {
        const user = userEvent.setup()
        const harness = renderComposer({ isStreaming: true, initialDraft: 'nháp' })

        expect(screen.queryByRole('button', { name: CHAT_MESSAGES.send })).not.toBeInTheDocument()
        await user.click(screen.getByRole('button', { name: CHAT_MESSAGES.stop }))

        expect(harness.onStop).toHaveBeenCalledTimes(1)
    })

    it('hiện lý do khóa và disable ô nhập', () => {
        renderComposer({
            disabled: true,
            disabledReason: CHAT_MESSAGES.readOnlyNote
        })

        expect(screen.getByLabelText(CHAT_MESSAGES.inputLabel)).toBeDisabled()
        expect(screen.getByText(CHAT_MESSAGES.readOnlyNote)).toBeInTheDocument()
        expect(screen.getByRole('button', { name: CHAT_MESSAGES.send })).toBeDisabled()
    })

    it('lỗi gửi: hiện lỗi dưới ô nhập và toast, giữ draft', async () => {
        const user = userEvent.setup()
        const error: Result<void> = fail('NETWORK_ERROR', 'Không kết nối được NVIDIA API.')
        if (error.ok) throw new Error('fixture phải là lỗi')
        renderComposer({
            initialDraft: 'Xin chào',
            onSend: async () => error
        })

        await user.click(screen.getByRole('button', { name: CHAT_MESSAGES.send }))

        expect(await screen.findByRole('alert')).toHaveTextContent(error.error.message)
        expect(toast.error).toHaveBeenCalledWith(error.error.message)
        expect(screen.getByLabelText(CHAT_MESSAGES.inputLabel)).toHaveValue('Xin chào')
    })

    it('focus vào ô nhập sau khi gửi thành công', async () => {
        const user = userEvent.setup()
        renderComposer({ initialDraft: 'Xin chào' })

        await user.click(screen.getByRole('button', { name: CHAT_MESSAGES.send }))
        expect(await screen.findByLabelText(CHAT_MESSAGES.inputLabel)).toHaveFocus()
    })

    it('không hiện bộ đếm khi còn xa giới hạn', () => {
        renderComposer({ initialDraft: 'ngắn' })

        expect(screen.queryByText(/ký tự/)).not.toBeInTheDocument()
    })

    it('focus ô nhập khi mở session', async () => {
        renderComposer()

        await waitFor(() => expect(screen.getByLabelText(CHAT_MESSAGES.inputLabel)).toHaveFocus())
    })

    it('không cướp focus khi người dùng đang gõ ở ô nhập khác', async () => {
        const user = userEvent.setup()

        function Harness({ sessionId }: { sessionId: string }): React.JSX.Element {
            const [draft, setDraft] = useState('')

            return (
                <>
                    <input aria-label="Ô khác" />
                    <ChatComposer
                        sessionId={sessionId}
                        draft={draft}
                        onDraftChange={setDraft}
                        onSend={async () => ok(undefined)}
                        onStop={async () => ok(undefined)}
                        isStreaming={false}
                        isSubmitting={false}
                        isAborting={false}
                        disabled={false}
                        disabledReason={null}
                    />
                </>
            )
        }

        const { rerender } = render(<Harness sessionId={SESSION_ID} />)
        const otherInput = screen.getByLabelText('Ô khác')
        await user.click(otherInput)
        expect(otherInput).toHaveFocus()

        // Đổi session bằng prop (không phải click, để focus không bị chuyển bởi nút).
        act(() => {
            rerender(<Harness sessionId="other-session" />)
        })

        await new Promise((resolve) => setTimeout(resolve, 10))
        expect(otherInput).toHaveFocus()
    })
})
