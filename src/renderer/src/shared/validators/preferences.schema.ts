import { z } from 'zod'
import { DEFAULT_APP_THEME, APP_THEMES } from '../constants/preferences.constants'
import { GENERATION_DEFAULTS } from '../constants/generation.constants'
import { generationSettingsSchema } from './generation.schema'

/**
 * Schema Zod của file `preferences.json` và payload IPC tương ứng.
 *
 * `generationSettings` dùng lại đúng schema của F2 (`generation.schema.ts`) nên khoảng giá trị
 * trong Main luôn khớp với form ở Renderer; không định nghĩa lại luật validate.
 */

/** Phiên bản schema của `preferences.json`. */
export const PREFERENCES_SCHEMA_VERSION = 1

/** Nội dung được lưu của `preferences.json` (có `schemaVersion`). */
export const storedPreferencesSchema = z.strictObject({
    schemaVersion: z.literal(PREFERENCES_SCHEMA_VERSION),
    generationSettings: generationSettingsSchema,
    theme: z.enum(APP_THEMES, { error: 'Theme không hợp lệ.' })
})

/**
 * Phần dữ liệu preferences trả qua IPC (không cần `schemaVersion`).
 *
 * Renderer không cần biết phiên bản file; chỉ Main quan tâm migration.
 */
export const preferencesDataSchema = z.strictObject({
    generationSettings: generationSettingsSchema,
    theme: z.enum(APP_THEMES, { error: 'Theme không hợp lệ.' })
})

/** Payload của `preferences:set`: partial, mỗi field có mặt thì phải hợp lệ đầy đủ. */
export const preferencesPatchSchema = z.strictObject({
    generationSettings: generationSettingsSchema.optional(),
    theme: z.enum(APP_THEMES, { error: 'Theme không hợp lệ.' }).optional()
})

/** Nội dung file preferences (đã validate, gồm version). */
export type StoredPreferences = z.infer<typeof storedPreferencesSchema>

/** Preferences như Renderer nhìn thấy (không có version). */
export type PreferencesData = z.infer<typeof preferencesDataSchema>

/** Payload cập nhật preferences từ Renderer. */
export type PreferencesPatch = z.infer<typeof preferencesPatchSchema>

/**
 * createDefaultPreferences
 *
 * Chức năng chính: tạo bộ preferences mặc định (Generation settings lấy từ hằng số của F2, theme
 * sáng). Dùng khi chưa có file hoặc file hỏng.
 *
 * @returns Bản preferences mới, độc lập với mọi store.
 *
 * @example
 * ```ts
 * const preferences = createDefaultPreferences()
 * ```
 */
export function createDefaultPreferences(): PreferencesData {
    return { generationSettings: { ...GENERATION_DEFAULTS }, theme: DEFAULT_APP_THEME }
}
