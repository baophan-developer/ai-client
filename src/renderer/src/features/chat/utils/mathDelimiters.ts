/**
 * Chuyển delimiter toán kiểu LaTeX sang cú pháp remark-math (D6).
 *
 * remark-math chỉ hiểu `$...$` và `$$...$$`. Model thường trả công thức bằng `\( ... \)` và
 * `\[ ... \]`; hàm này chuyển chúng nhưng TUYỆT ĐỐI không chạm vào:
 * - khối mã có hàng rào (``` hoặc ~~~),
 * - mã inline trong dấu backtick,
 * - delimiter đã bị escape (`\\(`).
 */

const FENCE_START = /^ {0,3}(`{3,}|~{3,})/
const FENCE_END = /^ {0,3}(`{3,}|~{3,})[ \t]*$/

/** Ký tự kết thúc một số tiền viết kiểu "100$" (theo sau là khoảng trắng/end/dấu câu). */
const CURRENCY_FOLLOW = /[\s.,;:!?)\]}»”"']/

/**
 * Escape các `$` mang nghĩa TIỀN TỆ (đứng sau một chữ số, ví dụ "giá 100$") thành `\$`.
 *
 * Vì sao cần: remark-math ghép cặp hai dấu `$` bất kỳ, nên "giá 100$ và 200$" bị render thành công
 * thức (đã kiểm chứng bằng test). Đây là lỗi thật với văn bản tiếng Việt, nên có heuristic hẹp:
 * chỉ escape `$` KHÔNG nằm trong một cặp math đang mở, đứng ngay sau chữ số và trước khoảng
 * trắng/dấu câu. `$x^2$` hay `$5$` vẫn là công thức bình thường.
 */
function escapeCurrencyDollars(prose: string): string {
    let result = ''
    let insideMath = false
    let index = 0

    while (index < prose.length) {
        const char = prose[index]

        if (char !== '$') {
            result += char
            index += 1
            continue
        }

        const previous = index > 0 ? prose[index - 1] : ''
        const next = index + 1 < prose.length ? prose[index + 1] : ''

        // `\$` model đã viết sẵn: giữ nguyên, không tính vào trạng thái math.
        if (previous === '\\') {
            result += char
            index += 1
            continue
        }

        if (insideMath) {
            insideMath = false
            result += char
            index += 1
            continue
        }

        const opensMath = next !== '' && !/\s/.test(next)
        if (opensMath) {
            insideMath = true
            result += char
            index += 1
            continue
        }

        const isCurrency = /\d/.test(previous) && (next === '' || CURRENCY_FOLLOW.test(next))
        result += isCurrency ? '\\$' : char
        index += 1
    }

    return result
}

/** Thay cặp `\( ... \)` trong một đoạn văn bản (không nằm trong mã inline). */
function convertInlinePairs(prose: string): string {
    // remark-math yêu cầu ký tự đầu sau `$` không phải khoảng trắng → trim phần trong cặp.
    return prose.replace(/(?<!\\)\\\(([\s\S]*?)(?<!\\)\\\)/g, (_match, inner: string) => {
        const trimmed = inner.trim()
        return trimmed.length > 0 ? `$${trimmed}$` : ''
    })
}

/** Chuyển các delimiter còn lẻ (khối `\[ ... \]` nhiều dòng, cặp chưa khớp). */
function convertLooseDelimiters(prose: string): string {
    return prose
        .replace(/(?<!\\)\\\[/g, () => '$$')
        .replace(/(?<!\\)\\\]/g, () => '$$')
        .replace(/(?<!\\)\\\(/g, () => '$')
        .replace(/(?<!\\)\\\)/g, () => '$')
}

/** Một dòng văn bản thường: chỉ đổi phần ngoài các span mã inline. */
function convertProseLine(line: string): string {
    // Tách theo span mã inline; phần ở chỉ số lẻ là mã, giữ nguyên.
    const parts = line.split(/(`+[^`]*`+)/g)
    return parts
        .map((part, index) => {
            if (index % 2 === 1) return part
            return convertLooseDelimiters(escapeCurrencyDollars(convertInlinePairs(part)))
        })
        .join('')
}

/**
 * normalizeMathDelimiters
 *
 * Chức năng chính: đổi `\( ... \)` / `\[ ... \]` thành `$...$` / `$$...$$` ngoài mã.
 *
 * @param text Markdown gốc của model.
 * @returns Markdown đã chuẩn hóa delimiter, giữ nguyên xuống dòng và nội dung mã.
 *
 * @example
 * ```ts
 * normalizeMathDelimiters('Ta có \\(a^2\\) và ```\\(giữ nguyên\\)```')
 * ```
 */
export function normalizeMathDelimiters(text: string): string {
    // Không có `$` và cũng không có dấu `\` thì không có gì để chuẩn hóa.
    if (!text.includes('$') && !text.includes('\\')) return text

    const lines = text.split('\n')
    let fence: { char: string; length: number } | null = null

    const output = lines.map((line) => {
        if (fence) {
            const closing = FENCE_END.exec(line)
            if (closing && closing[1][0] === fence.char && closing[1].length >= fence.length) {
                fence = null
            }
            return line
        }

        const opening = FENCE_START.exec(line)
        if (opening) {
            fence = { char: opening[1][0], length: opening[1].length }
            return line
        }

        return convertProseLine(line)
    })

    return output.join('\n')
}
