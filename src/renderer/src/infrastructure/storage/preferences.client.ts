import type { PreferencesData, PreferencesPatch } from '@/shared/validators/preferences.schema'
import type { Result } from '@/shared/types/result'

/**
 * Cầu nối duy nhất từ Renderer tới Preload API cho preferences.
 *
 * Component/hook không gọi `window.api` trực tiếp; mọi lời gọi đi qua đây để dễ mock và để chỉ có
 * một chỗ biết hình dạng payload.
 *
 * @example
 * ```ts
 * const result = await preferencesClient.get()
 * ```
 */
export const preferencesClient = {
    /** Đọc preferences đã lưu (Main validate lại khi đọc). */
    get: (): Promise<Result<PreferencesData>> => window.api.preferences.get(),
    /** Gửi một phần preferences cần cập nhật. */
    set: (patch: PreferencesPatch): Promise<Result<PreferencesData>> =>
        window.api.preferences.set(patch)
}
