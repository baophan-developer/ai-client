/**
 * Hook bắt lỗi nền của Renderer (F8, A2).
 *
 * - Bắt `window.error` và `unhandledrejection`; sinh mã lỗi ngắn, log chỉ kind + mã, báo Main qua
 *   `diagnostics:report` (rate-limited ở Main).
 * - Toast nhắc người dùng tối đa MỘT lần cho mỗi loại lỗi trong `ERROR_TOAST_WINDOW_MS` để một vòng
 *   lặp lỗi không làm spam UI.
 * - KHÔNG hiển thị hay gửi message/stack/nội dung.
 */
import { useCallback, useEffect, useRef } from 'react'
import { toast } from 'sonner'
import { diagnosticsClient } from '@/infrastructure/diagnostics/diagnostics.client'
import { ERROR_MESSAGES, ERROR_TOAST_WINDOW_MS } from '@/shared/constants/error.constants'
import type { DiagnosticsErrorKind } from '@/shared/types/diagnostics'
import { createRendererErrorId } from '@/shared/utils/errorId'

/** Hàm báo lỗi trả về cho boundary. */
export type ReportRendererError = (kind: DiagnosticsErrorKind, errorId: string) => void

/**
 * useGlobalErrorReporting
 *
 * Chức năng chính: gắn listener lỗi toàn cục và trả hàm báo lỗi dùng cho boundary.
 *
 * @returns Hàm báo lỗi đã khử nội dung.
 *
 * @example
 * ```ts
 * const report = useGlobalErrorReporting()
 * <AppErrorBoundary onError={(errorId) => report('BOUNDARY_CAUGHT', errorId)} />
 * ```
 */
export function useGlobalErrorReporting(): ReportRendererError {
    const lastToastAt = useRef<Record<string, number>>({})

    const report = useCallback<ReportRendererError>((kind, errorId) => {
        // Lỗi mạng ở diagnostics không được làm hỏng app.
        void diagnosticsClient.report({ kind, errorId }).catch(() => undefined)
    }, [])

    useEffect(() => {
        const notify = (kind: DiagnosticsErrorKind, errorId: string): void => {
            const now = Date.now()
            const last = lastToastAt.current[kind] ?? 0
            if (now - last < ERROR_TOAST_WINDOW_MS) return
            lastToastAt.current[kind] = now
            toast.error(ERROR_MESSAGES.genericToast(errorId))
        }

        const onError = (): void => {
            const errorId = createRendererErrorId()
            console.error('[renderer] RENDER_ERROR', errorId)
            report('RENDER_ERROR', errorId)
            notify('RENDER_ERROR', errorId)
        }

        const onRejection = (): void => {
            const errorId = createRendererErrorId()
            console.error('[renderer] UNHANDLED_REJECTION', errorId)
            report('UNHANDLED_REJECTION', errorId)
            notify('UNHANDLED_REJECTION', errorId)
        }

        window.addEventListener('error', onError)
        window.addEventListener('unhandledrejection', onRejection)

        return () => {
            window.removeEventListener('error', onError)
            window.removeEventListener('unhandledrejection', onRejection)
        }
    }, [report])

    return report
}
