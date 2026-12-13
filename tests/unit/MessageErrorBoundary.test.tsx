import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { MessageErrorBoundary } from '@/features/chat/components/MessageErrorBoundary'

/** Component luôn ném lỗi để kiểm tra boundary. */
function Broken(): never {
    throw new Error('boom nội dung tin nhắn bí mật')
}

/** Bọc một component ném lỗi. */
function renderBroken(text = 'Nội dung gốc nhạy cảm'): ReturnType<typeof render> {
    return render(
        <MessageErrorBoundary text={text}>
            <Broken />
        </MessageErrorBoundary>
    )
}

describe('MessageErrorBoundary', () => {
    it('dự phòng bằng văn bản gốc kèm ghi chú', () => {
        vi.spyOn(console, 'error').mockImplementation(() => undefined)

        renderBroken()

        expect(screen.getByText('Nội dung gốc nhạy cảm')).toBeInTheDocument()
        expect(
            screen.getByText('Không hiển thị được nội dung đã định dạng, đang hiện văn bản gốc.')
        ).toBeInTheDocument()
    })

    it('log chỉ loại lỗi, không log nội dung tin nhắn', () => {
        const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined)

        renderBroken('Nội dung gốc nhạy cảm')

        const logged = spy.mock.calls.flat().map((value) => String(value))
        const boundaryLine = logged.find((line) => line.includes('[chat.render]'))

        expect(boundaryLine).toBeDefined()
        expect(boundaryLine).not.toContain('Nội dung gốc nhạy cảm')
        expect(boundaryLine).not.toContain('bí mật')
    })
})
