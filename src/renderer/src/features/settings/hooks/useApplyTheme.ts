import { useEffect } from 'react'
import { applyThemeToDocument } from '@/shared/utils/applyTheme'
import { selectTheme, useThemeStore } from '../store/theme.store'

/**
 * useApplyTheme
 *
 * Chức năng chính: giữ `<html data-theme="...">` đồng bộ với theme trong store để toàn bộ token
 * Tailwind (kể cả portal của dialog/toast) đổi theo.
 *
 * Bootstrap đã áp theme một lần trước khi render UI chính; hook này chỉ duy trì đồng bộ sau đó.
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
        applyThemeToDocument(theme)
    }, [theme])
}
