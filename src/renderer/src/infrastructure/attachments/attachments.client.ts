import type {
    AttachmentConsentStatus,
    AttachmentPrepareData,
    AttachmentPrepareRequest,
    AttachmentPreviewData
} from '@/shared/types/attachments'
import type { Result } from '@/shared/types/result'

/**
 * Cầu nối duy nhất từ Renderer tới Preload cho tệp đính kèm (F10).
 *
 * Chỉ năm thao tác tường minh; không có cách nào để Renderer cấp consent hay gửi nội dung tệp.
 */
export const attachmentsClient = {
    /** Chuẩn bị một tệp hoặc dải dòng (Main đọc/che/chụp). */
    prepare: (request: AttachmentPrepareRequest): Promise<Result<AttachmentPrepareData>> =>
        window.api.attachments.prepare(request),
    /** Lấy đúng văn bản sẽ gửi (có trần preview). */
    getPreview: (id: string): Promise<Result<AttachmentPreviewData>> =>
        window.api.attachments.getPreview({ id }),
    /** Bỏ một tệp đang chờ (idempotent). */
    discard: (id: string): Promise<Result<Record<string, never>>> =>
        window.api.attachments.discard({ id }),
    /** Đọc trạng thái đồng ý (chỉ đọc). */
    getConsentStatus: (): Promise<Result<AttachmentConsentStatus>> =>
        window.api.attachments.getConsentStatus(),
    /** Đặt lại bản ghi đồng ý (không cấp consent). */
    resetConsent: (): Promise<Result<Record<string, never>>> =>
        window.api.attachments.resetConsent()
}
