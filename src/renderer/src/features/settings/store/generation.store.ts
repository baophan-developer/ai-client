import { create } from 'zustand'
import { GENERATION_DEFAULTS } from '@/shared/constants/generation.constants'
import type { GenerationSettings } from '@/shared/validators/generation.schema'

/**
 * State Generation settings của Renderer.
 *
 * BẤT BIẾN: store chỉ giữ bản trong bộ nhớ và là nguồn duy nhất màn hình Cài đặt ghi vào / feature
 * chat (F3+) đọc ra. Từ F4, bản này được nạp từ `preferences.json` lúc bootstrap và được ghi lại
 * qua `preferences:set`; nếu ghi lỗi thì giá trị trong store vẫn là bản chuẩn của phiên hiện tại.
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
