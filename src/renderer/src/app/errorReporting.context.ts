/**
 * Ngữ cảnh báo lỗi Renderer (F8, A2).
 *
 * Cho phép error boundary ở tầng route gọi cùng một hàm báo lỗi của app (root hook) mà không phải
 * nhét `window.api` vào component. Giá trị mặc định là hàm rỗng để test/standalone render không lỗi.
 */
import { createContext, useContext } from 'react'
import type { DiagnosticsErrorKind } from '@/shared/types/diagnostics'

/** Hàm báo một lỗi đã khử nội dung. */
export type ReportRendererError = (kind: DiagnosticsErrorKind, errorId: string) => void

/** Ngữ cảnh. */
const ErrorReportingContext = createContext<ReportRendererError>(() => undefined)

/** Provider dùng ở gốc app. */
export const ErrorReportingProvider = ErrorReportingContext.Provider

/**
 * useReportRendererError
 *
 * Chức năng chính: lấy hàm báo lỗi hiện hành.
 *
 * @returns Hàm báo lỗi (mặc định no-op).
 */
export function useReportRendererError(): ReportRendererError {
    return useContext(ErrorReportingContext)
}
