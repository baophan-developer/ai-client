import { useCallback } from 'react'
import { zodResolver } from '@hookform/resolvers/zod'
import { useForm, type Control } from 'react-hook-form'
import { toast } from 'sonner'
import { GENERATION_DEFAULTS } from '@/shared/constants/generation.constants'
import {
    generationSettingsSchema,
    type GenerationSettings
} from '@/shared/validators/generation.schema'
import { SETTINGS_MESSAGES } from '../settings.constants'
import { queuePreferencesSave } from '../services/preferences.service'
import { selectGenerationSettings, useGenerationStore } from '../store/generation.store'

/** Giá trị `useGenerationSettingsForm` trả về. */
interface UseGenerationSettingsFormResult {
    /** `control` cho các `Controlled*` field. */
    control: Control<GenerationSettings>
    /** Gắn vào `<form onSubmit>`; validate rồi ghi vào store. */
    onSubmit: () => Promise<void>
    /** Đang chạy submit. */
    isSubmitting: boolean
    /** Đưa các ô nhập về giá trị mặc định (chưa ghi vào store cho tới khi bấm lưu). */
    resetToDefaults: () => void
}

/**
 * useGenerationSettingsForm
 *
 * Chức năng chính: khởi tạo form Generation settings và xử lý lưu.
 *
 * - Validate bằng Zod (`generationSettingsSchema`, dùng chung luật với Main).
 * - "Khôi phục mặc định" chỉ đổi giá trị trong form; store chỉ được ghi khi người dùng bấm lưu,
 *   nên không có chuyện cấu hình đang chạy bị đổi ngoài ý muốn.
 * - Form khởi tạo từ store để lần vào trang Cài đặt nào cũng thấy đúng thiết lập hiện tại.
 * - Lưu xong thì ghi lại preferences qua IPC (debounced); giá trị trong store đã là bản chuẩn nên
 *   nếu ghi đĩa lỗi, cấu hình của phiên này vẫn giữ nguyên và người dùng nhận toast lỗi.
 *
 * @returns `control`, `onSubmit`, `isSubmitting`, `resetToDefaults`.
 *
 * @example
 * ```ts
 * const { control, onSubmit, resetToDefaults } = useGenerationSettingsForm()
 * ```
 */
export function useGenerationSettingsForm(): UseGenerationSettingsFormResult {
    const settings = useGenerationStore(selectGenerationSettings)
    const setSettings = useGenerationStore((state) => state.setSettings)

    const form = useForm<GenerationSettings>({
        resolver: zodResolver(generationSettingsSchema),
        // Bắt buộc có defaultValues khi dùng Controller (tránh uncontrolled → controlled).
        defaultValues: settings
    })

    const onSubmit = form.handleSubmit(async (values) => {
        setSettings(values)
        queuePreferencesSave({ generationSettings: values })
        toast.success(SETTINGS_MESSAGES.generationSaved)
    })

    const resetToDefaults = useCallback((): void => {
        form.reset({ ...GENERATION_DEFAULTS })
    }, [form])

    return {
        control: form.control,
        onSubmit,
        isSubmitting: form.formState.isSubmitting,
        resetToDefaults
    }
}
