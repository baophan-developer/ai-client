import { create } from 'zustand'
import { GENERATION_DEFAULTS } from '@/shared/constants/generation.constants'
import type { GenerationSettings } from '@/shared/validators/generation.schema'

/**
 * State Generation settings của Renderer.
 *
 * BẤT BIẾN: chỉ nằm trong bộ nhớ, KHÔNG persist ở F2 (việc lưu xuống đĩa do F4/F8 quyết định). Đây
 * là nguồn duy nhất mà màn hình Cài đặt ghi vào và feature chat (F3+) đọc ra, nên form và lời gọi
 * API không bao giờ lệch nhau.
 */
interface GenerationSettingsState {
    /** Thiết lập hiện tại; khởi tạo bằng giá trị mặc định của model. */
    settings: GenerationSettings
    /** Ghi đè toàn bộ thiết lập (đã validate ở form và ở Main). */
    setSettings: (settings: GenerationSettings) => void
    /** Trả thiết lập về giá trị mặc định. */
    resetSettings: () => void
}

/**
 * useGenerationStore
 *
 * Chức năng chính: giữ Generation settings trong bộ nhớ Renderer và cung cấp action ghi/khôi phục.
 *
 * @example
 * ```ts
 * const settings = useGenerationStore(selectGenerationSettings)
 * useGenerationStore.getState().setSettings(next)
 * ```
 */
export const useGenerationStore = create<GenerationSettingsState>((set) => ({
    settings: { ...GENERATION_DEFAULTS },
    setSettings: (settings) => set({ settings: { ...settings } }),
    resetSettings: () => set({ settings: { ...GENERATION_DEFAULTS } })
}))

/** Chọn thiết lập sinh nội dung hiện tại (dùng trong component). */
export const selectGenerationSettings = (state: GenerationSettingsState): GenerationSettings =>
    state.settings

/**
 * getGenerationSettings
 *
 * Chức năng chính: accessor có kiểu cho feature chat (F3+) đọc thiết lập ngay tại thời điểm gửi,
 * không cần subscribe vào store.
 *
 * @returns Bản sao thiết lập hiện tại.
 *
 * @example
 * ```ts
 * const settings = getGenerationSettings()
 * await aiClient.send({ messages, settings })
 * ```
 */
export function getGenerationSettings(): GenerationSettings {
    return { ...useGenerationStore.getState().settings }
}
