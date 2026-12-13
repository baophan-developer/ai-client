import { useState } from 'react'
import { toast } from 'sonner'
import { SETTINGS_MESSAGES } from '../settings.constants'
import { useCredentialStore } from '../store/credential.store'

/**
 * useClearApiKey
 *
 * Chức năng chính: xử lý việc thu hồi API Key đã lưu.
 *
 * Gọi store → service → Preload, rồi báo kết quả bằng toast. Component chỉ cần gọi `clear()`
 * (thường từ nút xác nhận trong `AlertDialog`).
 *
 * @returns `clear` (hàm async) và `isClearing`.
 *
 * @example
 * ```ts
 * const { clear, isClearing } = useClearApiKey()
 * <AlertDialogAction onClick={() => void clear()} disabled={isClearing}>Thu hồi</AlertDialogAction>
 * ```
 */
export function useClearApiKey(): { clear: () => Promise<void>; isClearing: boolean } {
    const clearApiKey = useCredentialStore((state) => state.clearApiKey)
    const [isClearing, setIsClearing] = useState(false)

    const clear = async (): Promise<void> => {
        setIsClearing(true)
        const result = await clearApiKey()
        setIsClearing(false)

        if (!result.ok) {
            toast.error(result.error.message)
            return
        }

        toast.success(SETTINGS_MESSAGES.cleared)
    }

    return { clear, isClearing }
}
