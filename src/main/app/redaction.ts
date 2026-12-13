/**
 * Lớp khử nhạy cảm tập trung cho log/dialog/mã lỗi (F8, A3).
 *
 * Nguyên tắc: chỉ kind, code, id, số lượng, kích thước, thời lượng được vào log. Mọi thứ có thể là
 * nội dung người dùng (message, reasoning, tiêu đề, URL, đường dẫn, key, header) KHÔNG bao giờ vào
 * log, dialog hay error id. Module này chỉ cung cấp dữ liệu dạng đó.
 */
import { randomBytes } from 'node:crypto'

/** Trần ký tự của một field log dạng chuỗi. */
const MAX_LOG_FIELD_LENGTH = 120

/**
 * errorKindOf
 *
 * Chức năng chính: lấy LOẠI lỗi an toàn để log (không lấy message/stack).
 *
 * @param error Giá trị bắt được (có thể không phải Error).
 * @returns Tên lỗi chỉ gồm chữ/số/gạch dưới (tối đa 40 ký tự) hoặc kiểu dữ liệu.
 *
 * @example
 * ```ts
 * errorKindOf(new Error('API key nvapi-secret')) // 'Error'
 * errorKindOf('chuỗi bí mật') // 'string'
 * ```
 */
export function errorKindOf(error: unknown): string {
    if (error instanceof Error && typeof error.name === 'string') {
        const sanitized = error.name.replace(/[^A-Za-z0-9_]/g, '').slice(0, 40)
        if (sanitized.length > 0) return sanitized
    }

    const kind = typeof error
    return kind === 'object' ? 'object' : kind
}

/**
 * sanitizeLogText
 *
 * Chức năng chính: làm sạch một chuỗi log (bỏ ký tự điều khiển/xuống dòng, giới hạn độ dài).
 *
 * @param value Chuỗi cần làm sạch.
 * @returns Chuỗi một dòng, tối đa 120 ký tự.
 */
export function sanitizeLogText(value: string): string {
    return (
        value
            // eslint-disable-next-line no-control-regex -- ký tự điều khiển chính là thứ cần loại bỏ
            .replace(/[\u0000-\u001f\u007f]+/g, ' ')
            .replace(/\s+/g, ' ')
            .trim()
            .slice(0, MAX_LOG_FIELD_LENGTH)
    )
}

/**
 * createErrorId
 *
 * Chức năng chính: sinh mã lỗi ngắn để đối chiếu UI với log (không chứa thông tin gì khác).
 *
 * @param random Nguồn ngẫu nhiên (inject để test).
 * @returns Mã dạng `err_<8 hex>`.
 *
 * @example
 * ```ts
 * createErrorId() // 'err_1a2b3c4d'
 * ```
 */
export function createErrorId(random: (size: number) => Buffer = randomBytes): string {
    try {
        return `err_${random(4).toString('hex')}`
    } catch {
        // Nguồn ngẫu nhiên lỗi không được làm hỏng đường xử lý lỗi.
        return `err_${Date.now().toString(16).slice(-8)}`
    }
}
