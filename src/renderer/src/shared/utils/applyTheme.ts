import type { AppTheme } from '../constants/preferences.constants'

/**
 * applyThemeToDocument
 *
 * Chức năng chính: gắn theme vào `<html data-theme="...">` và `color-scheme` một cách ĐỒNG BỘ.
 *
 * Dùng ở hai nơi và phải cùng một logic:
 * - `useApplyTheme` (khi người dùng đổi theme),
 * - bootstrap trước khi render UI chính (để không có frame nào sai theme).
 *
 * @param theme Theme cần áp dụng.
 *
 * @example
 * ```ts
 * applyThemeToDocument('navy')
 * ```
 */
export function applyThemeToDocument(theme: AppTheme): void {
    const root = document.documentElement
    root.dataset.theme = theme
    root.style.colorScheme = theme === 'navy' ? 'dark' : 'light'
}
