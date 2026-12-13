import { create } from 'zustand'
import type { AppTheme } from '@/shared/constants/preferences.constants'

/** Hai theme hiển thị mà app hỗ trợ (alias của `AppTheme` để nơi khác không phải đổi import). */
export type Theme = AppTheme

/**
 * State theme của app.
 *
 * BẤT BIẾN: theme chỉ là tùy chọn UI không nhạy cảm. Từ F4, giá trị này được nạp từ
 * `preferences.json` lúc bootstrap (`preferences.service.ts`) và mỗi lần đổi được ghi lại qua
 * `preferences:set`; store chỉ giữ bản trong bộ nhớ và không bao giờ chứa API Key.
 */
interface ThemeState {
    /** Theme đang dùng; mặc định là nền sáng. */
    theme: Theme
    /** Đổi theme hiện tại. */
    setTheme: (theme: Theme) => void
}

/**
 * useThemeStore
 *
 * Chức năng chính: giữ theme UI đang chọn và cho phép đổi theme từ trang Cài đặt.
 *
 * @example
 * ```ts
 * const theme = useThemeStore((state) => state.theme)
 * useThemeStore.getState().setTheme('navy')
 * ```
 */
export const useThemeStore = create<ThemeState>((set) => ({
    theme: 'light',
    setTheme: (theme) => set({ theme })
}))

/** Chọn theme hiện tại. */
export const selectTheme = (state: ThemeState): Theme => state.theme
