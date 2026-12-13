import { createRoot } from 'react-dom/client'
import App from './App'
import { AppSplash } from './app/AppSplash'
import { hydratePreferences } from './features/settings'
import '@fontsource-variable/manrope'
import '@fontsource-variable/geist-mono'
import './app/globals.css'

/**
 * Điểm vào của Renderer.
 *
 * Thứ tự có chủ đích:
 * 1. Render màn hình chờ trung tính (chưa gọi IPC, chưa áp theme).
 * 2. Nạp preferences đã lưu và áp theme lên `<html>` (có trần thời gian + fallback mặc định).
 * 3. Chỉ sau đó mới render UI chính, nên không có frame nào hiển thị sai theme.
 */
const container = document.getElementById('root')

if (container) {
    const root = createRoot(container)
    root.render(<AppSplash />)

    void hydratePreferences().finally(() => {
        root.render(<App />)
    })
}
