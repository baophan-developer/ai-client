/**
 * Hook sao chép văn bản thuần vào clipboard (D11).
 *
 * Ưu tiên `navigator.clipboard.writeText` (có trong Renderer Electron với `file://` và dev server vì
 * đều là secure context). Chỉ khi API không có mới dùng textarea ẩn + `execCommand('copy')`.
 * KHÔNG thêm IPC clipboard nào.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { COPY_FEEDBACK_MS } from '../rendering.constants'

/** Trạng thái phản hồi của lần sao chép. */
export type CopyStatus = 'idle' | 'copied' | 'failed'

/** Giá trị `useCopyToClipboard` trả về. */
export interface CopyToClipboardResult {
    /** Trạng thái phản hồi hiện tại. */
    status: CopyStatus
    /** Sao chép `text` và cập nhật phản hồi trong {@link COPY_FEEDBACK_MS}. */
    copy: (text: string) => Promise<void>
}

/** Sao chép bằng textarea ẩn (fallback khi không có Clipboard API). */
function copyWithTextarea(text: string): boolean {
    if (typeof document === 'undefined') return false

    const textarea = document.createElement('textarea')
    textarea.value = text
    textarea.setAttribute('readonly', '')
    textarea.style.position = 'fixed'
    textarea.style.opacity = '0'
    textarea.style.pointerEvents = 'none'
    document.body.appendChild(textarea)

    try {
        textarea.select()
        return document.execCommand('copy')
    } catch {
        return false
    } finally {
        textarea.remove()
    }
}

/**
 * useCopyToClipboard
 *
 * Chức năng chính: sao chép văn bản và giữ phản hồi "Đã sao chép" trong thời gian ngắn.
 *
 * Tính năng:
 * - Tự xóa timer khi unmount hoặc khi gọi lại (không rò rỉ timer).
 * - Trả `failed` khi cả hai cách đều lỗi, để UI hiển thị lỗi.
 *
 * @returns Trạng thái và hàm `copy`.
 *
 * @example
 * ```ts
 * const { status, copy } = useCopyToClipboard()
 * await copy('const a = 1')
 * ```
 */
export function useCopyToClipboard(): CopyToClipboardResult {
    const [status, setStatus] = useState<CopyStatus>('idle')
    const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

    const clearTimer = useCallback((): void => {
        if (timerRef.current !== null) {
            clearTimeout(timerRef.current)
            timerRef.current = null
        }
    }, [])

    useEffect(() => clearTimer, [clearTimer])

    const copy = useCallback(
        async (text: string): Promise<void> => {
            clearTimer()

            let succeeded = false
            try {
                if (navigator.clipboard?.writeText) {
                    await navigator.clipboard.writeText(text)
                    succeeded = true
                }
            } catch {
                succeeded = false
            }

            if (!succeeded) succeeded = copyWithTextarea(text)

            setStatus(succeeded ? 'copied' : 'failed')
            timerRef.current = setTimeout(() => {
                timerRef.current = null
                setStatus('idle')
            }, COPY_FEEDBACK_MS)
        },
        [clearTimer]
    )

    return { status, copy }
}
