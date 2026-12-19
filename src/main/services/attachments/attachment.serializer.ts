/**
 * Tuần tự hóa tệp đính kèm thành nội dung MỘT tin nhắn người dùng (F10) — THUẦN, không I/O.
 *
 * BẤT BIẾN:
 * - Lời mở đầu + delimiter có nonce ngẫu nhiên theo yêu cầu CHỈ LÀ BIỆN PHÁP GIẢM THIỂU prompt
 *   injection, KHÔNG phải ranh giới bảo mật. F11-F13 không được dựa vào nó để cấp quyền.
 * - Văn bản người dùng luôn nằm CUỐI, được ngăn cách rõ ràng.
 * - Đường dẫn trong header bị làm sạch (control/newline/bidi/zero-width, quote escaped).
 * - Hàm ném lỗi nếu nonce trùng nội dung (caller phải sinh nonce mới) — fail closed.
 */
import {
    ATTACHMENT_PREAMBLE,
    attachmentHistoryNote
} from '../../../renderer/src/shared/constants/attachments.constants'
import type {
    AttachmentMeta,
    AttachmentRange
} from '../../../renderer/src/shared/types/attachments'

/** Metadata tệp đính kèm như được lưu trong session (không id, băm nội dung tùy chọn). */
export type StoredAttachmentLike = Omit<AttachmentMeta, 'id' | 'contentSha256'> & {
    contentSha256?: string
}

/** Ký tự điều khiển, newline Unicode, bidi và zero-width bị loại khỏi header. */
const UNSAFE_HEADER_CHARACTERS =
    // eslint-disable-next-line no-control-regex
    /[\u0000-\u001F\u007F-\u009F\u200B-\u200F\u2028\u2029\u202A-\u202E\u2060-\u206F\uFEFF]/gu

/**
 * sanitizeHeaderPath
 *
 * Chức năng chính: làm sạch đường dẫn hiển thị trong delimiter; escape `\` và `"`.
 */
export function sanitizeHeaderPath(relativePath: string): string {
    return relativePath
        .replace(UNSAFE_HEADER_CHARACTERS, '')
        .replace(/\\/gu, '\\\\')
        .replace(/"/gu, '\\"')
}

/** `true` khi đường dẫn đã an toàn để đưa vào header mà không bị thay đổi. */
export function isHeaderSafePath(relativePath: string): boolean {
    return relativePath.length > 0 && sanitizeHeaderPath(relativePath) === relativePath
}

/** Làm sạch giá trị header đơn giản (language id). */
function sanitizeHeaderValue(value: string): string {
    return value.replace(UNSAFE_HEADER_CHARACTERS, '').replace(/"/gu, "'").slice(0, 64)
}

/** Nhãn dải dòng hiển thị (tiếng Việt) dùng cho ghi chú lịch sử. */
export function attachmentRangeLabel(range: AttachmentRange, totalLines: number): string {
    if (range) return `dòng ${range.startLine}-${range.endLine}`
    return totalLines === 0 ? 'tệp rỗng' : 'toàn bộ tệp'
}

/** Một tệp đính kèm kèm văn bản đã che để dựng khối gửi API. */
export interface AttachmentBlockEntry {
    meta: AttachmentMeta
    text: string
}

/** Khoảng dòng ghi trong header: `a-b` 1-based; tệp rỗng `0-0`. */
function headerLines(meta: AttachmentMeta): { start: number; end: number } {
    if (meta.range) return { start: meta.range.startLine, end: meta.range.endLine }
    if (meta.totalLines === 0) return { start: 0, end: 0 }
    return { start: 1, end: meta.totalLines }
}

/**
 * buildAttachmentBlock
 *
 * Chức năng chính: dựng nội dung tin nhắn người dùng gửi API từ văn bản người dùng + các tệp.
 *
 * @param attachments Danh sách tệp (theo thứ tự) kèm văn bản đã che.
 * @param userText Văn bản người dùng gõ (đặt CUỐI).
 * @param nonce Nonce ngẫu nhiên mật mã của riêng request này (chưa xuất hiện trong nội dung).
 * @returns Chuỗi nội dung hoàn chỉnh cho một message role `user`.
 */
export function buildAttachmentBlock(
    attachments: readonly AttachmentBlockEntry[],
    userText: string,
    nonce: string
): string {
    if (nonce.length < 8) throw new Error('ATTACHMENT_NONCE_INVALID')
    for (const attachment of attachments) {
        if (attachment.text.includes(nonce)) throw new Error('ATTACHMENT_NONCE_COLLISION')
    }
    if (userText.includes(nonce)) throw new Error('ATTACHMENT_NONCE_COLLISION')

    const lines: string[] = [ATTACHMENT_PREAMBLE, '']

    for (const { meta, text } of attachments) {
        const { start, end } = headerLines(meta)
        lines.push(
            `===== BEGIN FILE ${nonce} path="${sanitizeHeaderPath(meta.path)}" language="${sanitizeHeaderValue(meta.language)}" lines="${start}-${end}" of="${meta.totalLines}" =====`
        )
        lines.push(text)
        lines.push(`===== END FILE ${nonce} =====`, '')
    }

    lines.push(`===== BEGIN USER MESSAGE ${nonce} =====`)
    lines.push(userText)
    lines.push(`===== END USER MESSAGE ${nonce} =====`)

    return lines.join('\n')
}

/**
 * buildStoredAttachmentHistoryNote
 *
 * Chức năng chính: tạo ghi chú ngắn (đường dẫn + dải dòng, KHÔNG nội dung) cho tin nhắn cũ có
 * tệp đính kèm; các lượt sau chỉ gửi ghi chú này.
 */
export function buildStoredAttachmentHistoryNote(
    attachments: readonly StoredAttachmentLike[]
): string {
    return attachments
        .map((attachment) =>
            attachmentHistoryNote(
                sanitizeHeaderPath(attachment.path),
                attachmentRangeLabel(attachment.range, attachment.totalLines)
            )
        )
        .join('\n')
}

/** Ghép ghi chú lịch sử vào nội dung tin nhắn người dùng cũ (nếu có tệp đính kèm). */
export function appendHistoryAttachmentNote(
    content: string,
    attachments: readonly StoredAttachmentLike[] | undefined
): string {
    if (!attachments || attachments.length === 0) return content
    return `${content}\n\n${buildStoredAttachmentHistoryNote(attachments)}`
}

/**
 * isAttachmentNonceCollision
 *
 * Chức năng chính: kiểm tra nonce có xuất hiện trong bất kỳ văn bản nào của request không.
 */
export function isAttachmentNonceCollision(
    entries: readonly { text: string }[],
    userText: string | null,
    nonce: string
): boolean {
    if (userText !== null && userText.includes(nonce)) return true
    return entries.some((entry) => entry.text.includes(nonce))
}
