import { useCallback } from 'react'
import { selectTheme as selectThemeValue, useThemeStore, type Theme } from '../store/theme.store'
import { queuePreferencesSave } from '../services/preferences.service'

/** Giá trị `useThemeSelection` trả về. */
interface UseThemeSelectionResult {
    /** Theme đang chọn. */
    theme: Theme
    /** Đổi theme và ghi lại preference (debounced). */
    selectTheme: (theme: Theme) => void
}

/**
 * useThemeSelection
 *
 * Chức năng chính: đọc theme hiện tại và đổi theme kèm lưu preferences.
 *
 * - Đổi theme trong store ngay (UI phản hồi tức thì, không chờ đĩa).
 * - Ghi preference qua `preferences:set` theo debounce để gộp các lần bấm liên tiếp.
 *
 * @returns `theme` và `selectTheme`.
 *
 * @example
 * ```ts
 * const { theme, selectTheme } = useThemeSelection()
 * ```
 */
export function useThemeSelection(): UseThemeSelectionResult {
    const theme = useThemeStore(selectThemeValue)

    const selectTheme = useCallback((next: Theme): void => {
        useThemeStore.getState().setTheme(next)
        queuePreferencesSave({ theme: next })
    }, [])

    return { theme, selectTheme }
}
