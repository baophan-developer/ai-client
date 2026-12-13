import { fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AppErrorBoundary } from '@/components/common/AppErrorBoundary'
import { PanelErrorBoundary } from '@/components/common/PanelErrorBoundary'

/** Component luôn ném lỗi (kèm sentinel để kiểm tra không lộ nội dung). */
function Boom(): never {
    throw new Error('boom-secret-nội-dung')
}

afterEach(() => {
    vi.restoreAllMocks()
})

describe('AppErrorBoundary (F8)', () => {
    it('hiện fallback + mã lỗi, không hiện message/stack', () => {
        vi.spyOn(console, 'error').mockImplementation(() => undefined)
        const onError = vi.fn()
        const { container } = render(
            <AppErrorBoundary onError={onError}>
                <Boom />
            </AppErrorBoundary>
        )

        expect(screen.getByRole('alert')).toBeInTheDocument()
        expect(screen.getByText('Ứng dụng gặp lỗi')).toBeInTheDocument()
        expect(container.textContent).not.toContain('boom-secret')
        expect(screen.getByRole('button', { name: 'Tải lại giao diện' })).toBeInTheDocument()
        expect(screen.getByRole('button', { name: /Sao chép mã lỗi/ })).toBeInTheDocument()
        expect(container.textContent).toMatch(/err_[0-9a-f]{8}/)
        expect(onError).toHaveBeenCalledWith(expect.stringMatching(/^err_[0-9a-f]{8}$/))
    })

    it('hiện nội dung bình thường khi không có lỗi', () => {
        render(
            <AppErrorBoundary>
                <p>Nội dung bình thường</p>
            </AppErrorBoundary>
        )

        expect(screen.getByText('Nội dung bình thường')).toBeInTheDocument()
    })
})

describe('PanelErrorBoundary (F8)', () => {
    it('chỉ thay vùng lỗi và "Thử lại" phục hồi được', () => {
        vi.spyOn(console, 'error').mockImplementation(() => undefined)
        let shouldThrow = true

        function Flaky(): React.JSX.Element {
            if (shouldThrow) throw new Error('panel-secret')
            return <p>Nội dung đã hồi phục</p>
        }

        const { container } = render(
            <PanelErrorBoundary>
                <Flaky />
            </PanelErrorBoundary>
        )

        expect(screen.getByText('Không hiển thị được phần này')).toBeInTheDocument()
        expect(container.textContent).not.toContain('panel-secret')

        shouldThrow = false
        fireEvent.click(screen.getByRole('button', { name: 'Thử lại' }))

        expect(screen.getByText('Nội dung đã hồi phục')).toBeInTheDocument()
    })
})
