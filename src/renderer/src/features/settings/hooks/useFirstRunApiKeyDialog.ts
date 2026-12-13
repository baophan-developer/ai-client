import { useState } from 'react'
import { useCredentialStatus } from './useCredentialStatus'

/** Giá trị `useFirstRunApiKeyDialog` trả về. */
interface UseFirstRunApiKeyDialogResult {
    /** `true` khi cần mở hộp thoại thiết lập lần đầu. */
    open: boolean
    /** Đóng hộp thoại cho phiên hiện tại (không lưu trạng thái "đã bỏ qua"). */
    dismiss: () => void
}

/**
 * useFirstRunApiKeyDialog
 *
 * Chức năng chính: quyết định có mở hộp thoại nhập API Key lần đầu hay không.
 *
 * - Chỉ mở sau khi đọc xong trạng thái, khi chưa có key và kho mã hóa khả dụng.
 * - Không mở khi lần đọc trạng thái lỗi (người dùng cần thấy Cài đặt thay vì hộp thoại).
 * - "Bỏ qua" chỉ có hiệu lực trong phiên hiện tại; lần khởi động sau sẽ nhắc lại cho tới khi có key.
 *
 * @param enabled `false` khi đang ở route không nên hiện hộp thoại (ví dụ Cài đặt). Vẫn giữ
 * trạng thái "đã bỏ qua" khi component được mount lại.
 * @returns `open` và `dismiss`.
 *
 * @example
 * ```ts
 * const { open, dismiss } = useFirstRunApiKeyDialog()
 * ```
 */
export function useFirstRunApiKeyDialog(enabled = true): UseFirstRunApiKeyDialogResult {
    const { status, isLoading, error } = useCredentialStatus()
    const [dismissed, setDismissed] = useState(false)

    const open =
        enabled &&
        !dismissed &&
        !isLoading &&
        !error &&
        status !== null &&
        !status.configured &&
        status.secureStorageAvailable

    return {
        open,
        dismiss: () => setDismissed(true)
    }
}
