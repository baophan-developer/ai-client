import { RouterProvider } from 'react-router-dom'
import { AppProviders } from './app/providers/AppProviders'
import { router } from './app/router'

/**
 * App
 *
 * Chức năng chính: gốc của Renderer — bọc router trong các provider toàn cục.
 *
 * Tính năng:
 * - `AppProviders` gắn `Toaster` (sonner) một lần cho cả app.
 * - `RouterProvider` render layout + page theo route.
 *
 * Cách dùng:
 * @example
 * ```tsx
 * createRoot(document.getElementById('root')!).render(<App />)
 * ```
 */
function App(): React.JSX.Element {
    return (
        <AppProviders>
            <RouterProvider router={router} />
        </AppProviders>
    )
}

export default App
