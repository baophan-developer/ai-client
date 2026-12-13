import { RouterProvider } from 'react-router-dom'
import { AppErrorBoundary } from './components/common/AppErrorBoundary'
import { AppProviders } from './app/providers/AppProviders'
import { ErrorReportingProvider } from './app/errorReporting.context'
import { useGlobalErrorReporting } from './app/hooks/useGlobalErrorReporting'
import { router } from './app/router'

/**
 * App
 *
 * Chức năng chính: gốc của Renderer — bọc router trong các provider toàn cục.
 *
 * Tính năng:
 * - `AppProviders` gắn `Toaster` (sonner) một lần cho cả app.
 * - `AppErrorBoundary` bọc toàn bộ UI (F8): lỗi render hiện fallback + mã lỗi thay vì trắng app.
 * - `RouterProvider` render layout + page theo route.
 *
 * Cách dùng:
 * @example
 * ```tsx
 * createRoot(document.getElementById('root')!).render(<App />)
 * ```
 */
function App(): React.JSX.Element {
    const report = useGlobalErrorReporting()

    return (
        <AppErrorBoundary onError={(errorId) => report('BOUNDARY_CAUGHT', errorId)}>
            <ErrorReportingProvider value={report}>
                <AppProviders>
                    <RouterProvider router={router} />
                </AppProviders>
            </ErrorReportingProvider>
        </AppErrorBoundary>
    )
}

export default App
