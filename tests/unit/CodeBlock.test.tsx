import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { CodeBlock } from '@/features/chat/components/CodeBlock'
import { MarkdownRenderer } from '@/features/chat/components/MarkdownRenderer'
import {
    ANSWER_RENDERING_LIMITS,
    COPY_FEEDBACK_MS,
    REASONING_RENDERING_LIMITS
} from '@/features/chat/rendering.constants'

const highlightCodeMock = vi.hoisted(() => vi.fn())

vi.mock('@/features/chat/services/highlighter.service', () => ({
    highlightCode: highlightCodeMock
}))

/** Clipboard giả để assert nội dung sao chép. */
const writeText = vi.fn()

/** Render CodeBlock với mặc định câu trả lời. */
function renderCodeBlock(
    props: Partial<Parameters<typeof CodeBlock>[0]> = {}
): ReturnType<typeof render> {
    return render(
        <CodeBlock
            code="const a = 1"
            language="typescript"
            isStreaming={false}
            variant="answer"
            limits={ANSWER_RENDERING_LIMITS}
            {...props}
        />
    )
}

describe('CodeBlock', () => {
    beforeEach(() => {
        highlightCodeMock.mockReset()
        highlightCodeMock.mockResolvedValue([[{ content: 'const', color: '#ff0000' }]])
        writeText.mockReset()
        writeText.mockResolvedValue(undefined)
        Object.defineProperty(navigator, 'clipboard', {
            value: { writeText },
            configurable: true
        })
    })

    afterEach(() => {
        vi.useRealTimers()
    })

    it('hiển thị mã thuần trước, sau đó token màu do React render (không innerHTML)', async () => {
        const { container } = renderCodeBlock()

        expect(container.querySelector('pre')?.textContent).toBe('const a = 1')

        await waitFor(() =>
            expect(highlightCodeMock).toHaveBeenCalledWith('typescript', 'const a = 1')
        )
        await waitFor(() => expect(container.querySelector('pre span[style]')).not.toBeNull())
        expect(container.querySelector('pre span[style]')?.textContent).toBe('const')
    })

    it('không highlight khi khối mã đang mở (đang stream)', () => {
        renderCodeBlock({ isStreaming: true })

        expect(highlightCodeMock).not.toHaveBeenCalled()
    })

    it('ngôn ngữ không xác định được hiển thị nhãn "mã" và mã thuần', () => {
        const { container } = renderCodeBlock({ language: null })

        expect(container.textContent).toContain('mã')
        expect(highlightCodeMock).not.toHaveBeenCalled()
    })

    it('không highlight khối mã quá lớn hoặc có dòng quá dài', () => {
        renderCodeBlock({
            code: 'x'.repeat(ANSWER_RENDERING_LIMITS.maxCodeCharsForHighlight + 1)
        })
        renderCodeBlock({ code: 'y'.repeat(ANSWER_RENDERING_LIMITS.maxCodeLineChars + 1) })

        expect(highlightCodeMock).not.toHaveBeenCalled()
    })

    it('sao chép đúng văn bản thô (giữ tab, dòng trống và xuống dòng cuối)', async () => {
        const raw = 'const a = 1\n\tconsole.log(a)\n'
        renderCodeBlock({ code: raw })

        fireEvent.click(screen.getByRole('button', { name: /Sao chép mã TypeScript/ }))

        await waitFor(() => expect(writeText).toHaveBeenCalledWith(raw))
    })

    it('sao chép mã từ Markdown bỏ đúng một xuống dòng cuối do Markdown thêm', async () => {
        render(<MarkdownRenderer text={'```ts\nconst a = 1\n```'} />)

        fireEvent.click(screen.getByRole('button', { name: /Sao chép mã TypeScript/ }))

        await waitFor(() => expect(writeText).toHaveBeenCalledWith('const a = 1'))
    })

    it('hiện phản hồi "Đã sao chép" rồi tự tắt sau thời gian quy định', async () => {
        vi.useFakeTimers()
        renderCodeBlock()

        await act(async () => {
            fireEvent.click(screen.getByRole('button', { name: /Sao chép mã TypeScript/ }))
            await Promise.resolve()
        })

        expect(screen.getByText('Đã sao chép')).toBeInTheDocument()
        expect(screen.getByText('Đã sao chép').getAttribute('aria-live')).toBe('polite')

        act(() => {
            vi.advanceTimersByTime(COPY_FEEDBACK_MS)
        })

        expect(screen.queryByText('Đã sao chép')).not.toBeInTheDocument()
    })

    it('hiện lỗi khi clipboard không khả dụng', async () => {
        writeText.mockRejectedValue(new Error('denied'))
        Object.defineProperty(document, 'execCommand', { value: undefined, configurable: true })
        renderCodeBlock()

        await act(async () => {
            fireEvent.click(screen.getByRole('button', { name: /Sao chép mã TypeScript/ }))
            await Promise.resolve()
        })

        await waitFor(() => expect(screen.getByText('Không sao chép được')).toBeInTheDocument())
    })

    it('không highlight lại khi re-render cùng nội dung (đổi theme không đổi token)', async () => {
        const view = renderCodeBlock()
        await waitFor(() => expect(highlightCodeMock).toHaveBeenCalledTimes(1))

        view.rerender(
            <CodeBlock
                code="const a = 1"
                language="typescript"
                isStreaming={false}
                variant="answer"
                limits={ANSWER_RENDERING_LIMITS}
            />
        )

        expect(highlightCodeMock).toHaveBeenCalledTimes(1)
    })

    it('vùng mã có nhãn và focus được bằng bàn phím', () => {
        const { container } = renderCodeBlock()

        const pre = container.querySelector('pre')
        expect(pre?.getAttribute('tabindex')).toBe('0')
        expect(pre?.getAttribute('aria-label')).toBe('Mã nguồn TypeScript')
    })

    it('variant reasoning dùng mã thuần, không highlight', () => {
        const { container } = renderCodeBlock({
            variant: 'reasoning',
            limits: REASONING_RENDERING_LIMITS
        })

        expect(container.querySelector('pre')?.textContent).toBe('const a = 1')
        expect(highlightCodeMock).not.toHaveBeenCalled()
    })
})
