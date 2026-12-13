/**
 * Hợp đồng báo lỗi Renderer → Main (F8, A2).
 *
 * CHỈ một loại lỗi (enum), một error id ngắn do Renderer sinh; KHÔNG có free text, stack, nội dung
 * tin nhắn, URL hay tên file. Main validate lại, giới hạn tần suất và chỉ ghi log dạng mã.
 */

/** Loại lỗi Renderer được phép báo. */
export const DIAGNOSTICS_ERROR_KINDS = [
    'RENDER_ERROR',
    'UNHANDLED_REJECTION',
    'BOUNDARY_CAUGHT'
] as const

/** Loại lỗi Renderer. */
export type DiagnosticsErrorKind = (typeof DIAGNOSTICS_ERROR_KINDS)[number]

/** Yêu cầu báo lỗi Renderer. */
export type DiagnosticsReportRequest = {
    /** Loại lỗi. */
    kind: DiagnosticsErrorKind
    /** Mã lỗi ngắn do Renderer sinh để đối chiếu với UI. */
    errorId: string
}

/** Kết quả Main trả về. */
export type DiagnosticsReportData = {
    /** `false` khi bị giới hạn tần suất. */
    accepted: boolean
}
