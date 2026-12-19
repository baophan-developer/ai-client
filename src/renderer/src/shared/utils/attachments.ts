import { ATTACHMENT_MESSAGES } from '../constants/attachments.constants'
import type { AttachmentRange, RedactionSummary, SecretType } from '../types/attachments'

/** Định dạng kích thước byte cho UI (không dùng cho tính toán bảo mật). */
export function formatByteSize(bytes: number): string {
    if (bytes < 1024) return `${bytes} B`
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KiB`
    return `${(bytes / (1024 * 1024)).toFixed(1)} MiB`
}

/** Nhãn dải dòng tiếng Việt cho chip/hộp thoại. */
export function attachmentRangeText(range: AttachmentRange, totalLines: number): string {
    if (range) return ATTACHMENT_MESSAGES.selectedRangeSummary(range.startLine, range.endLine)
    return totalLines === 0 ? 'Tệp rỗng' : ATTACHMENT_MESSAGES.wholeFileRange
}

/** Chuyển `{ types: SecretType[] }` thành danh sách `{ type, count }`?
 *  Tóm tắt hiện chỉ lưu loại duy nhất (không kèm số lần theo từng loại), nên trả số lần chung
 *  cho mỗi loại xuất hiện trong `types` ở mức hiển thị: dùng nhãn loại + tổng count.
 */
export function redactionTypeList(
    redactions: RedactionSummary
): { type: SecretType; count: number }[] {
    return redactions.types.map((type) => ({ type, count: redactions.count }))
}
