import {
    isMeaningfulTitleText,
    sanitizeSessionTitle,
    truncateSessionTitle
} from '../../../renderer/src/shared/utils/sessionTitle'

/**
 * Sinh tiêu đề session từ tin nhắn đầu tiên (F5).
 *
 * Hàm THUẦN: không import Electron, không đọc/ghi đĩa, không phụ thuộc thời gian — nên test được
 * bằng fixture và F6 có thể gọi qua service ở bất kỳ đâu trong Main.
 *
 * Các bước:
 * 1. Lấy dòng "có nghĩa" đầu tiên, bỏ qua dòng trống, dòng hàng rào code (```/~~~) và dòng kẻ ngang.
 * 2. Bỏ các dấu Markdown ở đầu dòng: tiêu đề `#`, danh sách `-`/`*`/`+`/`1.`, trích dẫn `>`, checkbox.
 * 3. Bỏ dấu nhấn mạnh/backtick bọc ngoài.
 * 4. Rút URL về hostname để tiêu đề không bị chiếm bởi một đường dẫn dài.
 * 5. Làm sạch như tiêu đề thường (bỏ ký tự điều khiển/bidi/zero-width, gộp khoảng trắng).
 * 6. Nếu không còn chữ/số/emoji nào → `null` (giữ tiêu đề mặc định).
 * 7. Cắt theo grapheme + ranh giới từ, thêm ellipsis nếu bị cắt.
 */

/** Một dòng bắt đầu bằng hàng rào code (có thể kèm ngôn ngữ). */
const CODE_FENCE_LINE = /^(?:```|~~~)/u

/** Dòng chỉ gồm ký tự kẻ ngang Markdown. */
const HORIZONTAL_RULE_LINE = /^(?:-{3,}|\*{3,}|_{3,})$/u

/** Tiêu đề Markdown: `#` đến `######`. */
const HEADING_PREFIX = /^#{1,6}\s+/u

/** Trích dẫn: `>` (có hoặc không có khoảng trắng). */
const QUOTE_PREFIX = /^>\s?/u

/** Danh sách: `-`, `*`, `+` hoặc `1.`/`1)`. */
const LIST_PREFIX = /^(?:[-*+]|\d{1,3}[.)])\s+/u

/** Checkbox của task list: `[ ]` hoặc `[x]`. */
const TASK_PREFIX = /^\[[ xX]\]\s*/u

/** Dấu nhấn mạnh/backtick/strikethrough ở hai đầu một cụm. */
const LEADING_EMPHASIS = /^[*_~`]+/u
const TRAILING_EMPHASIS = /[*_~`]+$/u

/** URL tuyệt đối (http/https). */
const URL_PATTERN = /\bhttps?:\/\/[^\s<>"'`]+/giu

/** Ký tự câu thường dính sau URL khi người dùng gõ liền câu. */
const TRAILING_URL_PUNCTUATION = /[),.;:!?]+$/u

/** Bỏ mọi dấu Markdown ở đầu dòng (có thể lồng nhau: `> - # ...`). */
function stripLinePrefixes(line: string): string {
    let current = line

    for (let guard = 0; guard < 8; guard += 1) {
        const previous = current
        current = current
            .replace(HEADING_PREFIX, '')
            .replace(QUOTE_PREFIX, '')
            .replace(LIST_PREFIX, '')
            .replace(TASK_PREFIX, '')
            .trimStart()

        if (current === previous) break
    }

    return current
}

/** Rút mỗi URL về hostname (giữ lại nguyên văn nếu không parse được). */
function reduceUrlsToHostname(line: string): string {
    return line.replace(URL_PATTERN, (match: string) => {
        const candidate = match.replace(TRAILING_URL_PUNCTUATION, '')
        const trailing = match.slice(candidate.length)

        try {
            return `${new URL(candidate).hostname}${trailing}`
        } catch {
            return match
        }
    })
}

/** Chuẩn hóa một dòng thành tiêu đề tiềm năng (bỏ dấu Markdown, URL, ký tự lạ). */
function toCandidateTitle(line: string): string {
    const withoutPrefixes = stripLinePrefixes(line)
    const withoutEmphasis = withoutPrefixes
        .replace(LEADING_EMPHASIS, '')
        .replace(TRAILING_EMPHASIS, '')
    const withHostnames = reduceUrlsToHostname(withoutEmphasis)

    return sanitizeSessionTitle(withHostnames)
}

/**
 * deriveTitle
 *
 * Chức năng chính: sinh tiêu đề từ tin nhắn đầu tiên của người dùng.
 *
 * @param text Nội dung tin nhắn đầu tiên (chưa qua xử lý).
 * @returns Tiêu đề hợp lệ, hoặc `null` khi không còn nội dung có nghĩa (giữ tiêu đề mặc định).
 *
 * @example
 * ```ts
 * deriveTitle('## Giải thích async/await') // 'Giải thích async/await'
 * deriveTitle('```ts')                     // null
 * deriveTitle('Xem https://example.com/a') // 'Xem example.com'
 * ```
 */
export function deriveTitle(text: string): string | null {
    if (typeof text !== 'string' || text.length === 0) return null

    const lines = text.replace(/\r\n?/gu, '\n').split('\n')

    for (const rawLine of lines) {
        const line = rawLine.trim()
        if (line.length === 0) continue
        if (CODE_FENCE_LINE.test(line)) continue
        if (HORIZONTAL_RULE_LINE.test(line)) continue

        const candidate = toCandidateTitle(line)
        if (!isMeaningfulTitleText(candidate)) continue

        return truncateSessionTitle(candidate)
    }

    return null
}
