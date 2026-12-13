import { useCallback, useRef, useState } from 'react'
import { toast } from 'sonner'
import { aiClient } from '@/infrastructure/ai/ai.client'
import type { AppError } from '@/shared/types/result'
import { formatLatency } from '@/shared/utils/formatLatency'
import { SETTINGS_MESSAGES } from '../settings.constants'

/** Trạng thái của nút "Kiểm tra". */
export type ConnectionCheckState =
    | { status: 'idle' }
    | { status: 'checking' }
    | { status: 'success'; latencyMs: number }
    | { status: 'error'; error: AppError }

/** Giá trị `useConnectionCheck` trả về. */
interface UseConnectionCheckResult {
    /** Trạng thái mới nhất để component hiển thị. */
    state: ConnectionCheckState
    /** `true` khi đang có một lần kiểm tra chạy. */
    isChecking: boolean
    /** Chạy kiểm tra; bỏ qua nếu đã có lần khác đang chạy. */
    check: () => Promise<void>
}

/**
 * useConnectionCheck
 *
 * Chức năng chính: điều khiển nút "Kiểm tra" trên thẻ API Key.
 *
 * Tính năng:
 * - Bốn trạng thái: idle, checking, success (kèm độ trễ) và error (kèm lỗi đã chuẩn hóa).
 * - Chặn bấm hai lần bằng một khóa đồng bộ (`useRef`), nên không bao giờ có hai lần kiểm tra chạy
 *   song song dù người dùng bấm nhanh.
 * - Thông báo kết quả bằng sonner; lỗi hiển thị đúng message tiếng Việt do Main viết sẵn.
 * - Không đọc, không ghi, không log API Key.
 *
 * @returns `state`, `isChecking`, `check`.
 *
 * @example
 * ```ts
 * const { state, isChecking, check } = useConnectionCheck()
 * <Button onClick={() => void check()} disabled={isChecking}>Kiểm tra</Button>
 * ```
 */
export function useConnectionCheck(): UseConnectionCheckResult {
    const [state, setState] = useState<ConnectionCheckState>({ status: 'idle' })
    const inFlight = useRef(false)

    const check = useCallback(async (): Promise<void> => {
        if (inFlight.current) return
        inFlight.current = true
        setState({ status: 'checking' })

        try {
            const result = await aiClient.checkConnection()

            if (!result.ok) {
                setState({ status: 'error', error: result.error })
                toast.error(result.error.message)
                return
            }

            setState({ status: 'success', latencyMs: result.data.latencyMs })
            toast.success(
                SETTINGS_MESSAGES.checkConnectionSuccess(formatLatency(result.data.latencyMs))
            )
        } catch {
            // Preload/IPC hỏng (ví dụ `window.api` không tồn tại): vẫn phải trả về trạng thái lỗi,
            // không được để nút kẹt ở "Đang kiểm tra…".
            const error: AppError = {
                code: 'UNKNOWN',
                message: SETTINGS_MESSAGES.checkConnectionFailed
            }
            setState({ status: 'error', error })
            toast.error(error.message)
        } finally {
            inFlight.current = false
        }
    }, [])

    return { state, isChecking: state.status === 'checking', check }
}
