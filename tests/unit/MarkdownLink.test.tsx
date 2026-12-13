import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { MarkdownLink } from '@/features/chat/components/MarkdownLink'

const open = vi.fn()

/** Gắn API tối thiểu mà `externalClient` cần. */
function stubApi(result: unknown = { ok: true, data: { opened: true } }): void {
    open.mockResolvedValue(result)
    Object.defineProperty(window, 'api', {
        value: { external: { open } },
        configurable: true
    })
}

describe('MarkdownLink', () => {
    beforeEach(() => {
        open.mockReset()
        stubApi()
    })

    it('liên kết an toàn render thành nút, không phải thẻ <a>', () => {
        const { container } = render(
            <MarkdownLink href="https://example.com" text="Ví dụ">
                Ví dụ
            </MarkdownLink>
        )

        expect(container.querySelector('a')).toBeNull()
        expect(screen.getByRole('button', { name: 'Ví dụ' })).toBeInTheDocument()
    })

    it('mở hộp thoại xác nhận với URL đầy đủ và tên miền', () => {
        render(
            <MarkdownLink href="https://example.com/a?b=1" text="Ví dụ">
                Ví dụ
            </MarkdownLink>
        )

        fireEvent.click(screen.getByRole('button', { name: 'Ví dụ' }))

        expect(screen.getByRole('dialog')).toBeInTheDocument()
        expect(screen.getByText('Mở liên kết ngoài?')).toBeInTheDocument()
        expect(screen.getByText('https://example.com/a?b=1')).toBeInTheDocument()
        expect(screen.getAllByText('example.com').length).toBeGreaterThan(0)
        expect(screen.getByRole('button', { name: /Mở trong trình duyệt/ })).toBeInTheDocument()
        expect(screen.getByRole('button', { name: 'Sao chép liên kết' })).toBeInTheDocument()
    })

    it('hủy hộp thoại không gọi IPC', () => {
        render(
            <MarkdownLink href="https://example.com" text="Ví dụ">
                Ví dụ
            </MarkdownLink>
        )

        fireEvent.click(screen.getByRole('button', { name: 'Ví dụ' }))
        fireEvent.click(screen.getByRole('button', { name: 'Hủy' }))

        expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
        expect(open).not.toHaveBeenCalled()
    })

    it('mở liên kết qua IPC đúng một lần với URL đã chuẩn hóa', async () => {
        render(
            <MarkdownLink href="https://example.com/a" text="Ví dụ">
                Ví dụ
            </MarkdownLink>
        )

        fireEvent.click(screen.getByRole('button', { name: 'Ví dụ' }))
        fireEvent.click(screen.getByRole('button', { name: /Mở trong trình duyệt/ }))

        await waitFor(() => expect(open).toHaveBeenCalledWith({ url: 'https://example.com/a' }))
        await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    })

    it('hiện lỗi và giữ hộp thoại khi Main từ chối mở', async () => {
        stubApi({
            ok: false,
            error: { code: 'EXTERNAL_OPEN_FAILED', message: 'Không mở được liên kết.' }
        })

        render(
            <MarkdownLink href="https://example.com" text="Ví dụ">
                Ví dụ
            </MarkdownLink>
        )

        fireEvent.click(screen.getByRole('button', { name: 'Ví dụ' }))
        fireEvent.click(screen.getByRole('button', { name: /Mở trong trình duyệt/ }))

        await waitFor(() =>
            expect(screen.getByRole('alert')).toHaveTextContent('Không mở được liên kết')
        )
        expect(screen.getByRole('dialog')).toBeInTheDocument()
    })

    it('liên kết scheme nguy hiểm chỉ còn văn bản', () => {
        const { container } = render(
            <MarkdownLink href="javascript:alert(1)" text="Xấu">
                Xấu
            </MarkdownLink>
        )

        expect(container.querySelector('button')).toBeNull()
        expect(container.querySelector('a')).toBeNull()
        expect(container.textContent).toBe('Xấu')
    })

    it('liên kết neo nội bộ cuộn tới đích và không điều hướng', () => {
        const scrollSpy = vi.spyOn(Element.prototype, 'scrollIntoView')
        render(
            <div>
                <div id="dich">đích</div>
                <MarkdownLink href="#dich" text="Tới đích">
                    Tới đích
                </MarkdownLink>
            </div>
        )

        const anchor = screen.getByRole('link', { name: 'Tới đích' })
        const event = new MouseEvent('click', { bubbles: true, cancelable: true })
        anchor.dispatchEvent(event)

        expect(event.defaultPrevented).toBe(true)
        expect(scrollSpy).toHaveBeenCalled()
        expect(open).not.toHaveBeenCalled()
    })

    it('ký tự bidi trong văn bản liên kết bị loại khi hiển thị', () => {
        render(
            <MarkdownLink href="https://example.com" text={'a\u202eb'}>
                {'a\u202eb'}
            </MarkdownLink>
        )

        fireEvent.click(screen.getByRole('button', { name: /ab/ }))

        const dialog = screen.getByRole('dialog')
        expect(dialog).toHaveTextContent('ab')
        expect(screen.getByRole('alert')).toHaveTextContent('ký tự ẩn')
    })
})
