/**
 * AppErrorBoundary
 *
 * Chức năng chính: error boundary GỐC, nằm trên router để một lỗi render không làm trắng cả app
 * (F8, A2).
 *
 * Tính năng:
 * - Fallback `ErrorFallback` toàn màn hình: câu chữ tiếng Việt, mã lỗi ngắn, "Tải lại giao diện",
 *   "Sao chép mã lỗi".
 * - Không hiện stack/message; log chỉ loại lỗi + mã lỗi; báo Main qua callback `onError` (hook
 *   diagnostics của app).
 * - F7 vẫn giữ boundary cục bộ cho từng tin nhắn — boundary này chỉ bắt lỗi ngoài vùng đó.
 *
 * Cách dùng:
 * @example
 * ```tsx
 * <AppErrorBoundary onError={report}>
 *     <AppProviders><RouterProvider router={router} /></AppProviders>
 * </AppErrorBoundary>
 * ```
 */
import { Component, type ReactNode } from 'react'
import { createRendererErrorId } from '@/shared/utils/errorId'
import { ErrorFallback } from './ErrorFallback'

interface AppErrorBoundaryProps {
    /** Nội dung cần bọc. */
    children?: ReactNode
    /** Gọi với mã lỗi khi boundary bắt lỗi (app dùng để báo Main). */
    onError?: (errorId: string) => void
}

interface AppErrorBoundaryState {
    /** Mã lỗi đang hiển thị; `null` khi bình thường. */
    errorId: string | null
}

/**
 * AppErrorBoundary
 *
 * Chức năng chính: bọc toàn bộ UI và dự phòng khi render lỗi.
 *
 * @param props Nội dung và callback báo lỗi.
 * @returns Nội dung, hoặc fallback toàn màn hình khi lỗi.
 */
export class AppErrorBoundary extends Component<AppErrorBoundaryProps, AppErrorBoundaryState> {
    state: AppErrorBoundaryState = { errorId: null }

    /** Sinh mã lỗi và chuyển sang fallback. */
    static getDerivedStateFromError(): AppErrorBoundaryState {
        return { errorId: createRendererErrorId() }
    }

    /** Log chỉ loại lỗi + mã; báo cho app để gửi diagnostics. */
    componentDidCatch(error: Error): void {
        const errorId = this.state.errorId ?? createRendererErrorId()
        console.error('[app.render] boundary', error.name, errorId)
        this.props.onError?.(errorId)
    }

    /** Render nội dung hoặc fallback. */
    render(): ReactNode {
        if (this.state.errorId) {
            return (
                <ErrorFallback
                    scope="app"
                    errorId={this.state.errorId}
                    onReload={() => window.location.reload()}
                />
            )
        }

        return this.props.children
    }
}
