import {
    SESSION_TITLE_MAX_GRAPHEMES,
    SESSION_TITLE_RAW_MAX_LENGTH,
    TITLE_ELLIPSIS
} from '../constants/session.constants'
import { STORAGE_LIMITS } from '../constants/storage.constants'

/**
 * Quy tắc tiêu đề session (F5) — dùng chung cho Main (validate trước khi ghi) và Renderer (validate
 * inline khi đổi tên).
 *
 * BẤT BIẾN:
 * - Tiêu đề là VĂN BẢN THUẦN: mọi ký tự điều khiển, ký tự điều hướng hai chiều (bidi) và ký tự
 *   zero-width có thể dùng để ngụy trang nội dung đều bị loại bỏ.
 * - Tiêu đề không bao giờ được hiểu là Markdown/HTML ở bất kỳ đâu.
 * - Giới hạn độ dài đo bằng grapheme (đơn vị người dùng thấy) NHƯNG cũng phải vừa giới hạn UTF-16
 *   của F4, nếu không lần ghi xuống đĩa sẽ bị F4 từ chối.
 */

/** Bộ phân tách grapheme theo chuẩn Unicode (Intl.Segmenter). */
const graphemeSegmenter = new Intl.Segmenter(undefined, { granularity: 'grapheme' })

/** Ký tự bidi/zero-width luôn bị loại bỏ (không bao giờ là nội dung cần thiết của tiêu đề). */
const STRIPPED_FORMAT_CHARACTERS =
    /[\u00AD\u061C\u200B\u200C\u200E\u200F\u202A-\u202E\u2060\u2066-\u2069\uFEFF]/gu

/** Regex nhận diện pictograph (emoji) để bảo toàn chuỗi emoji nối bằng ZWJ. */
const PICTOGRAPHIC = /\p{Extended_Pictographic}/u

/** Regex nhận diện ký tự "có nghĩa" (chữ, số hoặc emoji). */
const MEANINGFUL_CHARACTER = /[\p{L}\p{N}\p{Extended_Pictographic}]/u

/** Kết quả validate tiêu đề. */
export type SessionTitleValidation =
    { ok: true; value: string } | { ok: false; reason: 'EMPTY' | 'TOO_LONG' | 'INVALID_INPUT' }

/**
 * splitGraphemes
 *
 * Chức năng chính: tách chuỗi thành các grapheme, không bao giờ cắt giữa một emoji ZWJ, một dấu
 * tổ hợp hay một cặp surrogate.
 *
 * @param text Chuỗi cần tách.
 * @returns Mảng grapheme.
 *
 * @example
 * ```ts
 * splitGraphemes('👨‍👩‍👧') // ['👨‍👩‍👧']
 * ```
 */
export function splitGraphemes(text: string): string[] {
    return Array.from(graphemeSegmenter.segment(text), (part) => part.segment)
}

/**
 * graphemeLength
 *
 * Chức năng chính: đếm số grapheme của một chuỗi.
 *
 * @param text Chuỗi cần đếm.
 * @returns Số grapheme.
 */
export function graphemeLength(text: string): number {
    return Array.from(graphemeSegmenter.segment(text)).length
}

/**
 * stripDisguisingJoiners
 *
 * Chức năng chính: loại bỏ ZWJ (U+200D) khi nó KHÔNG nối hai emoji.
 *
 * Lý do: ZWJ giữa hai chữ có thể dùng để ngụy trang tiêu đề, nhưng ZWJ giữa hai emoji là thành phần
 * bắt buộc của chuỗi emoji gia đình/cờ — xóa nó sẽ làm hỏng nội dung người dùng.
 *
 * @param text Chuỗi đầu vào.
 * @returns Chuỗi đã loại ZWJ không hợp lệ.
 */
function stripDisguisingJoiners(text: string): string {
    const characters = Array.from(text)
    const output: string[] = []

    for (let index = 0; index < characters.length; index += 1) {
        const character = characters[index]

        if (character === '\u200D') {
            const previous = characters[index - 1]
            const next = characters[index + 1]
            const joinsEmoji =
                previous !== undefined &&
                next !== undefined &&
                PICTOGRAPHIC.test(previous) &&
                PICTOGRAPHIC.test(next)

            if (joinsEmoji) output.push(character)
            continue
        }

        output.push(character)
    }

    return output.join('')
}

/**
 * sanitizeSessionTitle
 *
 * Chức năng chính: chuẩn hóa tiêu đề người dùng nhập thành văn bản thuần một dòng.
 *
 * Các bước: đổi xuống dòng thành khoảng trắng → thay ký tự điều khiển bằng khoảng trắng → bỏ ký tự
 * bidi/zero-width nguy hiểm → bỏ ZWJ không nằm giữa hai emoji → gộp khoảng trắng → trim.
 *
 * @param raw Chuỗi người dùng nhập (có thể chứa ký tự lạ).
 * @returns Tiêu đề đã làm sạch, có thể là chuỗi rỗng.
 *
 * @example
 * ```ts
 * sanitizeSessionTitle('  Tiêu đề\u202E  ') // 'Tiêu đề'
 * ```
 */
export function sanitizeSessionTitle(raw: string): string {
    if (typeof raw !== 'string') return ''

    const singleLine = raw
        .replace(/\r\n?/gu, ' ')
        .replace(/\n/gu, ' ')
        .replace(/\p{Cc}/gu, ' ')
        .replace(STRIPPED_FORMAT_CHARACTERS, '')

    return stripDisguisingJoiners(singleLine).replace(/\s+/gu, ' ').trim()
}

/**
 * isMeaningfulTitleText
 *
 * Chức năng chính: kiểm tra chuỗi còn nội dung có nghĩa (chữ, số hoặc emoji) hay chỉ là dấu câu.
 *
 * @param text Chuỗi đã làm sạch.
 * @returns `true` nếu còn ít nhất một ký tự có nghĩa.
 */
export function isMeaningfulTitleText(text: string): boolean {
    return MEANINGFUL_CHARACTER.test(text)
}

/**
 * validateSessionTitle
 *
 * Chức năng chính: làm sạch và kiểm tra một tiêu đề có được phép lưu hay không.
 *
 * @param raw Giá trị thô (thường từ IPC hoặc ô nhập).
 * @returns Tiêu đề đã làm sạch, hoặc lý do từ chối (rỗng/quá dài/sai kiểu).
 *
 * @example
 * ```ts
 * const result = validateSessionTitle('  Xin chào  ')
 * if (result.ok) await rename(result.value)
 * ```
 */
export function validateSessionTitle(raw: unknown): SessionTitleValidation {
    if (typeof raw !== 'string') return { ok: false, reason: 'INVALID_INPUT' }
    if (raw.length > SESSION_TITLE_RAW_MAX_LENGTH) return { ok: false, reason: 'INVALID_INPUT' }

    const cleaned = sanitizeSessionTitle(raw)
    if (cleaned.length === 0) return { ok: false, reason: 'EMPTY' }

    if (graphemeLength(cleaned) > SESSION_TITLE_MAX_GRAPHEMES) {
        return { ok: false, reason: 'TOO_LONG' }
    }

    // F4 lưu tiêu đề với giới hạn UTF-16; vượt ngưỡng đó thì lần ghi sẽ hỏng nên từ chối từ đây.
    if (cleaned.length > STORAGE_LIMITS.maxSessionTitleLength) {
        return { ok: false, reason: 'TOO_LONG' }
    }

    return { ok: true, value: cleaned }
}

/** `true` khi grapheme là khoảng trắng (dùng khi cắt tại ranh giới từ). */
function isWhitespace(grapheme: string): boolean {
    return /^\s+$/u.test(grapheme)
}

/**
 * truncateSessionTitle
 *
 * Chức năng chính: cắt tiêu đề dài thành tiêu đề hợp lệ kèm ellipsis, không bao giờ cắt giữa
 * grapheme, ưu tiên ranh giới từ và tôn trọng cả giới hạn grapheme lẫn giới hạn UTF-16 của F4.
 *
 * @param text Chuỗi đã làm sạch.
 * @param maxGraphemes Trần grapheme (mặc định theo chuẩn F5).
 * @returns Chuỗi không dài hơn giới hạn; có ellipsis nếu bị cắt.
 *
 * @example
 * ```ts
 * truncateSessionTitle('một câu rất dài ...', 20)
 * ```
 */
export function truncateSessionTitle(
    text: string,
    maxGraphemes: number = SESSION_TITLE_MAX_GRAPHEMES
): string {
    const graphemes = splitGraphemes(text)
    const maxCodeUnits = STORAGE_LIMITS.maxSessionTitleLength

    if (graphemes.length <= maxGraphemes && text.length <= maxCodeUnits) return text

    // Chừa một grapheme cho ellipsis.
    let kept = graphemes.slice(0, Math.max(1, maxGraphemes - 1))

    // Tôn trọng thêm giới hạn code unit của F4: bỏ dần grapheme cho tới khi vừa.
    while (kept.length > 0 && kept.join('').length + TITLE_ELLIPSIS.length > maxCodeUnits) {
        kept.pop()
    }

    // Nếu điểm cắt đang ở giữa một từ, lùi về khoảng trắng gần nhất để không cắt đôi chữ.
    const nextGrapheme = graphemes[kept.length]
    if (nextGrapheme !== undefined && !isWhitespace(nextGrapheme)) {
        for (let index = kept.length - 1; index > 0; index -= 1) {
            if (isWhitespace(kept[index])) {
                kept = kept.slice(0, index)
                break
            }
        }
    }

    const body = kept.join('').trimEnd()
    return body.length === 0 ? TITLE_ELLIPSIS : `${body}${TITLE_ELLIPSIS}`
}
