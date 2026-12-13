import { render } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { MarkdownRenderer } from '@/features/chat/components/MarkdownRenderer'

/** Nội dung từng block đã gọi render (để đếm block bị parse lại). */
const renderedBlocks: string[] = []

vi.mock('react-markdown', async (importOriginal) => {
    const actual = await importOriginal<typeof import('react-markdown')>()
    const MockMarkdown = (props: { children?: unknown }): React.ReactNode => {
        renderedBlocks.push(String(props.children ?? ''))
        const Actual = actual.default
        return Actual(props as never)
    }

    return { ...actual, default: MockMarkdown }
})

/** Tạo văn bản nhiều block, tổng trên 30k ký tự. */
function buildLongAnswer(): string {
    const blocks = Array.from(
        { length: 30 },
        (_unused, index) => `## Mục ${index}\n\n` + 'nội dung '.repeat(120)
    )
    return blocks.join('\n\n')
}

describe('streaming/memoization', () => {
    it('message 30k+ ký tự: chỉ block cuối được parse lại khi đuôi lớn lên', () => {
        const text = buildLongAnswer()
        expect(text.length).toBeGreaterThan(30_000)

        const view = render(<MarkdownRenderer text={text} streaming messageId="perf" />)
        const before = renderedBlocks.length
        expect(before).toBeGreaterThan(1)

        const afterFirstDelta = renderedBlocks.slice(before)
        view.rerender(<MarkdownRenderer text={`${text} thêm`} streaming messageId="perf" />)
        const grown = renderedBlocks.slice(before + afterFirstDelta.length)

        // Chỉ block cuối re-render; mọi block đã xong giữ nguyên (memo theo nội dung).
        expect(grown).toHaveLength(1)
        expect(grown[0]).toContain('thêm')
    })

    it('thêm block mới không parse lại các block cũ', () => {
        const text = 'Block một.\n\nBlock hai.'
        const view = render(<MarkdownRenderer text={text} streaming />)
        const before = renderedBlocks.length

        view.rerender(<MarkdownRenderer text={`${text}\n\nBlock ba.`} streaming />)
        const added = renderedBlocks.slice(before)

        // Block cuối cũ chuyển từ "đang stream" sang "đã xong" nên được render lại MỘT lần để
        // bật highlight; block đầu thì không bị parse lại.
        expect(added).toContain('Block ba.')
        expect(added).not.toContain('Block một.')
        expect(added.length).toBeLessThanOrEqual(2)
    })

    it('mọi prefix của một câu trả lời thực tế đều render không ném lỗi', () => {
        const text =
            '# Kết quả\n\nĐoạn văn **đậm** với `mã`.\n\n' +
            '| a | b |\n| - | - |\n| 1 | 2 |\n\n' +
            '```ts\nconst a = 1\n```\n\n' +
            '$$\nx = 1\n$$\n\n' +
            '[liên kết](https://example.com) và chú thích[^1]\n\n[^1]: nội dung'

        for (let length = 0; length <= text.length; length += 7) {
            const prefix = text.slice(0, length)
            const view = render(<MarkdownRenderer text={prefix} streaming />)
            view.unmount()
        }

        expect(true).toBe(true)
    })

    it('render 30k ký tự hoàn tất trong ngân sách thời gian hợp lý', () => {
        const text = buildLongAnswer()
        const started = Date.now()

        render(<MarkdownRenderer text={text} />)

        expect(Date.now() - started).toBeLessThan(2_000)
    })
})
