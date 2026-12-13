import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { MessageContent } from '@/features/chat/components/MessageContent'
import { REASONING_RENDERING_LIMITS } from '@/features/chat/rendering.constants'

describe('MessageContent', () => {
    it('văn bản thuần (tin nhắn người dùng) giữ nguyên xuống dòng và không render Markdown', () => {
        const { container } = render(<MessageContent text={'**không đậm**\nDòng hai'} />)

        expect(container.querySelector('strong')).toBeNull()
        expect(container.textContent).toContain('**không đậm**')
        expect(container.querySelector('p')?.className).toContain('whitespace-pre-wrap')
    })

    it('prop markdown bật pipeline Markdown an toàn', () => {
        const { container } = render(<MessageContent text={'**đậm**'} markdown />)

        expect(container.querySelector('strong')?.textContent).toBe('đậm')
        expect(container.querySelector('[data-variant="answer"]')).not.toBeNull()
    })

    it('variant reasoning dùng pipeline Markdown với typography dịu hơn', () => {
        const { container } = render(<MessageContent text={'**suy luận**'} variant="reasoning" />)

        const root = container.querySelector('[data-variant="reasoning"]')
        expect(root).not.toBeNull()
        expect(root?.className).toContain('text-on-surface-variant')
        expect(container.querySelector('strong')?.textContent).toBe('suy luận')
    })

    it('prop isStreaming ưu tiên hơn streaming và hiện con trỏ', () => {
        const { container } = render(
            <MessageContent text="Đang viết" markdown isStreaming streaming={false} />
        )

        expect(container.querySelector('[aria-hidden="true"]')).not.toBeNull()
    })

    it('nội dung quá dài dùng văn bản thuần kèm ghi chú, không cắt dữ liệu', () => {
        const text = 'a'.repeat(REASONING_RENDERING_LIMITS.maxFullRenderChars + 1)
        const { container } = render(<MessageContent text={text} variant="reasoning" />)

        expect(container.querySelector('[data-plain-fallback]')).not.toBeNull()
        expect(container.textContent).toContain('chỉ hiển thị dạng văn bản thuần')
        expect(container.textContent?.length).toBeGreaterThanOrEqual(text.length)
    })

    it('nội dung dưới trần vẫn render Markdown', () => {
        const { container } = render(<MessageContent text={'**ok**'} variant="reasoning" />)

        expect(container.querySelector('[data-plain-fallback]')).toBeNull()
        expect(container.querySelector('strong')).not.toBeNull()
    })
})

describe('MessageErrorBoundary (qua MessageContent)', () => {
    it('dự phòng bằng văn bản thuần và chỉ log loại lỗi', () => {
        // MessageContent dùng boundary; ném lỗi từ chính nội dung không khả thi nên test boundary
        // được thực hiện ở file riêng. Ở đây kiểm tra nội dung bình thường không rơi vào dự phòng.
        const { container } = render(<MessageContent text="Bình thường" markdown />)

        expect(container.querySelector('[data-plain-fallback]')).toBeNull()
        expect(screen.getByText('Bình thường')).toBeInTheDocument()
    })
})
