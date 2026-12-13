import { zodResolver } from '@hookform/resolvers/zod'
import { useForm, type Control } from 'react-hook-form'
import { toast } from 'sonner'
import { apiKeySchema, type ApiKeyFormValues } from '../schemas/apiKey.schema'
import { SETTINGS_MESSAGES } from '../settings.constants'
import { useCredentialStore } from '../store/credential.store'

/** Tùy chọn của `useApiKeyForm`. */
interface UseApiKeyFormOptions {
    /** Gọi sau khi lưu thành công, ví dụ để đóng hộp thoại. */
    onSaved?: () => void
}

/**
 * useApiKeyForm
 *
 * Chức năng chính: khởi tạo form nhập NVIDIA API Key và xử lý lưu key.
 *
 * - Validate bằng Zod (`apiKeySchema`, dùng chung luật với Main).
 * - Lưu qua store → service → Preload; báo kết quả bằng toast.
 * - Reset form ngay sau khi lưu thành công để key rời khỏi state của React và DOM.
 *
 * @param options.onSaved Gọi sau khi lưu thành công (ví dụ đóng dialog).
 * @returns `control` cho `Controller`, `onSubmit` gắn vào `<form>`, `isSubmitting`.
 *
 * @example
 * ```ts
 * const { control, onSubmit, isSubmitting } = useApiKeyForm()
 * ```
 */
export function useApiKeyForm({ onSaved }: UseApiKeyFormOptions = {}): {
    control: Control<ApiKeyFormValues>
    onSubmit: () => Promise<void>
    isSubmitting: boolean
} {
    const saveApiKey = useCredentialStore((state) => state.saveApiKey)

    const form = useForm<ApiKeyFormValues>({
        resolver: zodResolver(apiKeySchema),
        // Bắt buộc có defaultValues khi dùng Controller (tránh uncontrolled → controlled).
        defaultValues: { apiKey: '' }
    })

    const onSubmit = form.handleSubmit(async ({ apiKey }) => {
        const result = await saveApiKey(apiKey)
        if (!result.ok) {
            toast.error(result.error.message)
            return
        }

        // Xóa ngay giá trị khỏi React state và DOM; Renderer không được giữ key.
        form.reset()
        toast.success(SETTINGS_MESSAGES.saved)
        onSaved?.()
    })

    return {
        control: form.control,
        onSubmit,
        isSubmitting: form.formState.isSubmitting
    }
}
