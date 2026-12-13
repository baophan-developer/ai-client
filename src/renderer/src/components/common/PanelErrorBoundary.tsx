/**
 * PanelErrorBoundary
 *
 * Chức năng chính: error boundary cho MỘT vùng nội dung (Chat hoặc Cài đặt) để phần còn lại của
 * shell vẫn dùng được (F8, A2).
 *
 * Tính năng:
 * - Fallback nhỏ gọn với mã lỗi và nút "Thử lại" (reset boundary, không tải lại cả app).
 * - Không hiện stack/message; có thể báo Main qua `onError`.
 *
 * Cách dùng:
 * @example
 * ```tsx
 * <PanelErrorBoundary onError={report}><SettingsPage /></PanelErrorBoundary>
 * ```
 */
import { Component, type ReactNode } from 'react'
import { createRendererErrorId } from '@/shared/utils/errorId'
import { ErrorFallback } from './ErrorFallback'

interface PanelErrorBoundaryProps {
    /** Nội dung vùng. */
    children?: ReactNode
    /** Gọi với mã lỗi khi boundary bắt lỗi. */
    onError?: (errorId: string) => void
}

interface PanelErrorBoundaryState {
    /** Mã lỗi đang hiển thị; `null` khi bình thường. */
    errorId: string | null
}

/**
 * PanelErrorBoundary
 *
 * Chức năng chính: cô lập lỗi của một vùng nội dung.
 *
 * @param props Nội dung và callback báo lỗi.
 * @returns Nội dung, hoặc fallback của vùng khi lỗi.
 */
export class PanelErrorBoundary extends Component<
    PanelErrorBoundaryProps,
    PanelErrorBoundaryState
> {
    state: PanelErrorBoundaryState = { errorId: null }

    /** Sinh mã lỗi và chuyển sang fallback. */
    static getDerivedStateFromError(): PanelErrorBoundaryState {
        return { errorId: createRendererErrorId() }
    }

    /** Log chỉ loại lỗi + mã; báo cho app để gửi diagnostics. */
    componentDidCatch(error: Error): void {
        const errorId = this.state.errorId ?? createRendererErrorId()
        console.error('[app.render] panel', error.name, errorId)
        this.props.onError?.(errorId)
    }

    /** Render nội dung hoặc fallback; "Thử lại" reset boundary. */
    render(): ReactNode {
        if (this.state.errorId) {
            return (
                <ErrorFallback
                    scope="panel"
                    errorId={this.state.errorId}
                    onReload={() => this.setState({ errorId: null })}
                />
            )
        }

        return this.props.children
    }
}
