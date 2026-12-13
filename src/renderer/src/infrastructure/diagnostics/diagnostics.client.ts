/**
 * Cầu nối duy nhất từ Renderer tới Preload cho báo cáo lỗi (F8, A2).
 *
 * Chỉ gửi `kind` + `errorId`; không có text/message/stack. Main validate và giới hạn tần suất.
 */
import type { DiagnosticsReportData, DiagnosticsReportRequest } from '@/shared/types/diagnostics'
import type { Result } from '@/shared/types/result'

/**
 * diagnosticsClient
 *
 * Chức năng chính: gửi báo cáo lỗi Renderer đã khử nội dung.
 *
 * @example
 * ```ts
 * void diagnosticsClient.report({ kind: 'RENDER_ERROR', errorId: 'err_1a2b3c4d' })
 * ```
 */
export const diagnosticsClient = {
    /** Gửi một báo cáo lỗi tối thiểu. */
    report: (request: DiagnosticsReportRequest): Promise<Result<DiagnosticsReportData>> =>
        window.api.diagnostics.report(request)
}
