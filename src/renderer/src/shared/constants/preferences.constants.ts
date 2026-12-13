/**
 * Hằng số của preferences (tùy chọn người dùng) — nguồn duy nhất cho Renderer và Main.
 *
 * Theme id phải khớp với id mà app shell đã dùng (`<html data-theme="...">`): `light` và `navy`.
 */

/** Hai theme hiển thị mà app hỗ trợ, đúng id đang dùng trong `globals.css`. */
export const APP_THEMES = ['light', 'navy'] as const

/** Một theme hiển thị. */
export type AppTheme = (typeof APP_THEMES)[number]

/** Theme mặc định khi chưa có preferences hoặc preferences hỏng. */
export const DEFAULT_APP_THEME: AppTheme = 'light'
