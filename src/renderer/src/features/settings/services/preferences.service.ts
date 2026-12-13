import { toast } from 'sonner'
import { STORAGE_LIMITS } from '@/shared/constants/storage.constants'
import type { Result } from '@/shared/types/result'
import { applyThemeToDocument } from '@/shared/utils/applyTheme'
import { createDebouncedTask } from '@/shared/utils/debouncedTask'
import {
    createDefaultPreferences,
    type PreferencesData,
    type PreferencesPatch
} from '@/shared/validators/preferences.schema'
import { preferencesClient } from '@/infrastructure/storage/preferences.client'
import { SETTINGS_MESSAGES } from '../settings.constants'
import { useGenerationStore } from '../store/generation.store'
import { useThemeStore } from '../store/theme.store'

/**
 * Service preferences của Renderer.
 *
 * Trách nhiệm:
 * - Nạp preferences một lần lúc bootstrap (có trần thời gian) rồi ghi vào store Generation settings
 *   và theme; áp theme lên `<html>` NGAY trước khi render UI chính (không có frame sai theme).
 * - Gộp các thay đổi theme/setting và ghi xuống Main theo debounce; lỗi ghi chỉ báo toast, giá trị
 *   trong bộ nhớ vẫn là bản chuẩn.
 */

/** Gộp nhiều patch liên tiếp thành một patch duy nhất (patch sau thắng từng field). */
function mergePatches(current: PreferencesPatch, next: PreferencesPatch): PreferencesPatch {
    return {
        generationSettings: next.generationSettings ?? current.generationSettings,
        theme: next.theme ?? current.theme
    }
}

/** Patch đang chờ gửi xuống Main. */
let pendingPatch: PreferencesPatch = {}

/** Gộp và ghi preferences; lỗi ghi được báo bằng toast, không hoàn tác store. */
const saveTask = createDebouncedTask({
    delayMs: STORAGE_LIMITS.preferencesSaveDebounceMs,
    maxWaitMs: STORAGE_LIMITS.preferencesSaveMaxWaitMs,
    run: async () => {
        const patch = pendingPatch
        pendingPatch = {}

        // Chỉ gửi đúng field đã đổi: payload IPC không bao giờ chứa key `undefined`.
        const payload: PreferencesPatch = {}
        if (patch.generationSettings !== undefined) {
            payload.generationSettings = patch.generationSettings
        }
        if (patch.theme !== undefined) {
            payload.theme = patch.theme
        }
        if (payload.generationSettings === undefined && payload.theme === undefined) return

        const result = await preferencesClient.set(payload)
        if (!result.ok) toast.error(SETTINGS_MESSAGES.preferencesSaveFailed)
    }
})

/**
 * applyPreferences
 *
 * Chức năng chính: ghi preferences đã đọc vào các store và áp theme lên document.
 *
 * @param preferences Dữ liệu đã validate.
 *
 * @example
 * ```ts
 * applyPreferences({ generationSettings, theme })
 * ```
 */
export function applyPreferences(preferences: PreferencesData): void {
    useGenerationStore.getState().setSettings(preferences.generationSettings)
    useThemeStore.getState().setTheme(preferences.theme)
    applyThemeToDocument(preferences.theme)
}

/**
 * hydratePreferences
 *
 * Chức năng chính: nạp preferences trước khi render UI chính, có trần thời gian và fallback mặc
 * định. Không bao giờ ném lỗi.
 *
 * @returns Preferences đã áp dụng (hoặc giá trị mặc định khi lỗi/timeout).
 *
 * @example
 * ```tsx
 * root.render(<AppSplash />)
 * void hydratePreferences().then(() => root.render(<App />))
 * ```
 */
export async function hydratePreferences(): Promise<PreferencesData> {
    let timer: ReturnType<typeof setTimeout> | null = null

    try {
        const timeout = new Promise<Result<PreferencesData>>((resolve) => {
            timer = setTimeout(
                () =>
                    resolve({
                        ok: false,
                        error: {
                            code: 'TIMEOUT',
                            message: 'Hết thời gian chờ nạp cài đặt đã lưu.'
                        }
                    }),
                STORAGE_LIMITS.preferencesLoadTimeoutMs
            )
        })

        const result = await Promise.race([preferencesClient.get(), timeout])
        const preferences = result.ok ? result.data : createDefaultPreferences()
        applyPreferences(preferences)
        return preferences
    } catch {
        // Không có Preload (ví dụ test render riêng component): dùng mặc định thay vì chặn UI.
        const preferences = createDefaultPreferences()
        applyPreferences(preferences)
        return preferences
    } finally {
        if (timer !== null) clearTimeout(timer)
    }
}

/**
 * queuePreferencesSave
 *
 * Chức năng chính: gộp thay đổi preferences và ghi xuống Main sau debounce.
 *
 * Không chờ kết quả: giá trị trong store vẫn là bản chuẩn nếu ghi lỗi (toast sẽ báo).
 *
 * @param patch Phần preferences vừa thay đổi.
 *
 * @example
 * ```ts
 * queuePreferencesSave({ theme: 'navy' })
 * ```
 */
export function queuePreferencesSave(patch: PreferencesPatch): void {
    pendingPatch = mergePatches(pendingPatch, patch)
    saveTask.schedule()
}

/**
 * flushPreferencesSave
 *
 * Chức năng chính: ghi ngay phần đang chờ (dùng khi cần chắc chắn đã lưu, ví dụ trước khi đóng).
 *
 * @returns Promise hoàn tất khi lần ghi đã xong.
 */
export async function flushPreferencesSave(): Promise<void> {
    await saveTask.flush()
}

/**
 * cancelPendingPreferencesSave
 *
 * Chức năng chính: hủy phần đang chờ (dùng trong test để không còn timer treo giữa các ca).
 */
export function cancelPendingPreferencesSave(): void {
    saveTask.cancel()
    pendingPatch = {}
}
