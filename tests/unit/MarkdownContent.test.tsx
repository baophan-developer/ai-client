import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { MarkdownContent } from '@/features/chat/components/MarkdownContent'

/** Render Markdown và trả container. */
function renderMarkdown(markdown: string, streaming = false): HTMLElement {
    const { container } = render(<MarkdownContent text={markdown} streaming={streaming} />)
    return container
}

describe('MarkdownContent', () => {
    it('render tiêu đề, đậm, danh sách và liên kết theo token thiết kế', () => {
        const container = renderMarkdown(
            '# Tiêu đề\n\n**đậm** và *nghiêng*\n\n- một\n- hai\n\n[Trang](https://example.com)'
        )

        expect(screen.getByRole('heading', { level: 1, name: 'Tiêu đề' })).toBeInTheDocument()
        expect(screen.getByText('đậm').tagName).toBe('STRONG')
        expect(screen.getByText('nghiêng').tagName).toBe('EM')
        expect(screen.getAllByRole('listitem')).toHaveLength(2)

        const link = screen.getByRole('link', { name: 'Trang' })
        expect(link).toHaveAttribute('href', 'https://example.com')
        expect(link).toHaveAttribute('target', '_blank')
        expect(link).toHaveAttribute('rel', 'noreferrer noopener')
        expect(container.querySelector('strong')).not.toBeNull()
    })

    it('render khối mã và mã inline, không làm vỡ bố cục', () => {
        renderMarkdown('```ts\nconst x = 1\n```\n\nDùng `inlineCode` trong câu.')

        expect(screen.getByText('inlineCode').tagName).toBe('CODE')
        expect(screen.getByText('const x = 1')).toBeInTheDocument()
        expect(document.querySelector('pre')).not.toBeNull()
    })

    it('render bảng GFM với header và ô dữ liệu', () => {
        renderMarkdown('| Tên | Giá trị |\n| --- | --- |\n| A | 1 |')

        expect(screen.getByRole('table')).toBeInTheDocument()
        expect(screen.getByRole('columnheader', { name: 'Tên' })).toBeInTheDocument()
        expect(screen.getByRole('cell', { name: '1' })).toBeInTheDocument()
    })

    it('render task list GFM ở trạng thái chỉ đọc', () => {
        renderMarkdown('- [x] xong\n- [ ] chưa')

        const checkboxes = screen.getAllByRole('checkbox')
        expect(checkboxes).toHaveLength(2)
        expect(checkboxes[0]).toBeChecked()
        expect(checkboxes[1]).not.toBeChecked()
        expect(checkboxes[0]).toBeDisabled()
    })

    it('không render HTML/script/img từ Markdown', () => {
        const container = renderMarkdown(
            '<script>alert(1)</script>\n\n<img src=x onerror=alert(2)>\n\n![mô tả](https://evil.example/x.png)'
        )

        expect(container.querySelector('script')).toBeNull()
        expect(container.querySelector('img')).toBeNull()
        expect(screen.getByText(/\[Hình ảnh: mô tả\]/)).toBeInTheDocument()
        expect(container.textContent).not.toContain('alert(1)')
    })

    it('chặn link nguy hiểm, chỉ còn text', () => {
        const container = renderMarkdown(
            '[js](javascript:alert(1)) [file](file:///C:/bí-mật.txt) [mail](mailto:a@b.c)'
        )

        expect(container.querySelector('a')).toBeNull()
        expect(screen.getByText('js')).toBeInTheDocument()
        expect(screen.getByText('file')).toBeInTheDocument()
        expect(screen.getByText('mail')).toBeInTheDocument()
    })

    it('hiện con trỏ khi đang stream', () => {
        const container = renderMarkdown('Đang trả lời', true)

        expect(container.querySelector('[aria-hidden="true"]')).not.toBeNull()
    })

    it('không thêm khoảng trắng thừa khi Markdown rỗng', () => {
        const container = renderMarkdown('')

        expect(container.textContent).toBe('')
    })
})
