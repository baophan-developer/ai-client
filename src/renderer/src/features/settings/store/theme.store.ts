import { create } from 'zustand'

/** Hai theme hiển thị mà app hỗ trợ. */
export type Theme = 'light' | 'navy'

/**
 * State theme của app.
 *
 * BẤT BIẾN: theme chỉ là tùy chọn UI không nhạy cảm, không chứa API Key. `.agent/rules/security.md`
 * và `architecture.md` chưa định nghĩa cơ chế lưu tùy chọn UI, nên store này CHỈ giữ theme trong
 * bộ nhớ: KHÔNG thêm IPC, không ghi localStorage, không tạo file. Việc lưu theme qua lần khởi động
 * lại được nêu thành câu hỏi mở (F4/F8) trong báo cáo.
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
