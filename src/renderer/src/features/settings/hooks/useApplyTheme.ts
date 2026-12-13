import { useEffect } from 'react'
import { selectTheme, useThemeStore } from '../store/theme.store'

/**
 * useApplyTheme
 *
 * Chức năng chính: gắn theme đang chọn vào `<html data-theme="...">` để toàn bộ token Tailwind
 * của app đổi theo, kể cả portal (dialog, toast) nằm ngoài cây React.
 *
 * Chỉ tác động lên DOM attribute, không lưu trữ và không gọi IPC.
 *
 * @example
 * ```tsx
 * // Gọi một lần trong AppProviders
 * useApplyTheme()
 * ```
 */
export function useApplyTheme(): void {
    const theme = useThemeStore(selectTheme)

    useEffect(() => {
        const root = document.documentElement
        root.dataset.theme = theme
        root.style.colorScheme = theme === 'navy' ? 'dark' : 'light'
    }, [theme])
}
