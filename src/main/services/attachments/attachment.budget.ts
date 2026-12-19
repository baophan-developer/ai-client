/**
 * Ngân sách kích thước, dải dòng và ước tính token cho tệp đính kèm (F10) — THUẦN, không I/O.
 *
 * Cách đếm dòng/khớp với F9 (`countTextLines`): file rỗng 0 dòng; text kết thúc bằng newline vẫn
 * tính dòng trống cuối; CRLF/LF/CR/mixed đều là một dấu ngắt dòng.
 */
import { ATTACHMENT_LIMITS } from '../../../renderer/src/shared/constants/attachments.constants'
import type { AttachmentRange } from '../../../renderer/src/shared/types/attachments'

/** Kết quả kiểm tra dải dòng. */
export type RangeValidation = { ok: true; range: AttachmentRange } | { ok: false }

/**
 * splitTextLines
 *
 * Chức năng chính: tách text thành các dòng, khớp đúng cách đếm của F9 cho mọi kiểu xuống dòng.
 *
 * @param text Văn bản đã giải mã.
 * @returns Mảng dòng (rỗng với text rỗng).
 */
export function splitTextLines(text: string): string[] {
    if (text.length === 0) return []

    const lines: string[] = []
    let current = ''

    for (let index = 0; index < text.length; index += 1) {
        const character = text[index]
        if (character === '\r') {
            lines.push(current)
            current = ''
            if (text[index + 1] === '\n') index += 1
        } else if (character === '\n') {
            lines.push(current)
            current = ''
        } else {
            current += character
        }
    }

    lines.push(current)
    return lines
}

/**
 * validateAttachmentRange
 *
 * Chức năng chính: kiểm tra dải dòng 1-based inclusive so với tổng số dòng của tệp.
 *
 * @param range Dải dòng thô (có thể `null`/`undefined` = toàn bộ tệp).
 * @param totalLines Tổng số dòng thực của tệp.
 * @returns Dải dòng đã chuẩn hóa hoặc `{ ok: false }`.
 */
export function validateAttachmentRange(range: unknown, totalLines: number): RangeValidation {
    if (range === null || range === undefined) return { ok: true, range: null }
    if (typeof range !== 'object' || Array.isArray(range)) return { ok: false }
    if (!Number.isInteger(totalLines) || totalLines < 0) return { ok: false }

    const { startLine, endLine } = range as { startLine?: unknown; endLine?: unknown }
    if (
        typeof startLine !== 'number' ||
        typeof endLine !== 'number' ||
        !Number.isInteger(startLine) ||
        !Number.isInteger(endLine)
    ) {
        return { ok: false }
    }
    if (startLine < 1 || endLine < startLine || endLine > totalLines) return { ok: false }
    return { ok: true, range: { startLine, endLine } }
}

/**
 * selectRangeText
 *
 * Chức năng chính: lấy đúng các dòng đã chọn (nối bằng '\n'); `null` trả nguyên văn bản gốc.
 */
export function selectRangeText(text: string, range: AttachmentRange): string {
    if (range === null) return text
    const lines = splitTextLines(text)
    return lines.slice(range.startLine - 1, range.endLine).join('\n')
}

/** Độ dài byte UTF-8 của một chuỗi. */
export function utf8ByteLength(text: string): number {
    // TextEncoder có mặt ở cả Node lẫn trình duyệt; không phụ thuộc Buffer.
    return new TextEncoder().encode(text).length
}

/**
 * estimateTokens
 *
 * Chức năng chính: ước tính token bằng tỷ lệ ký tự/token (làm tròn lên).
 *
 * UNVERIFIED: không có tokenizer chính thức cho model; đây chỉ là ước tính, UI luôn gắn dấu "~".
 */
export function estimateTokens(text: string): number {
    if (text.length === 0) return 0
    return Math.ceil(text.length / ATTACHMENT_LIMITS.tokenCharsPerToken)
}

/** Độ dài UTF-8 của một code point (tính theo code unit đầu/cuối của chuỗi). */
function codePointUtf8Length(codePoint: number): number {
    if (codePoint <= 0x7f) return 1
    if (codePoint <= 0x7ff) return 2
    if (codePoint <= 0xffff) return 3
    return 4
}

/**
 * truncateUtf8
 *
 * Chức năng chính: cắt phần đầu văn bản theo trần BYTE UTF-8 mà không cắt giữa code point.
 *
 * @returns `{ text, truncated }`; `truncated` true khi văn bản gốc dài hơn trần.
 */
export function truncateUtf8(text: string, maxBytes: number): { text: string; truncated: boolean } {
    if (maxBytes <= 0) return { text: '', truncated: text.length > 0 }

    let bytes = 0
    let index = 0

    while (index < text.length) {
        const codePoint = text.codePointAt(index) ?? 0
        const units = codePoint > 0xffff ? 2 : 1
        const size = codePointUtf8Length(codePoint)
        if (bytes + size > maxBytes) return { text: text.slice(0, index), truncated: true }
        bytes += size
        index += units
    }

    return { text, truncated: false }
}
