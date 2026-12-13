/**
 * Tách Markdown thành các block cấp cao nhất để render tăng dần khi stream (D7).
 *
 * Mục tiêu: các block đã xong không phải parse lại khi phần đuôi văn bản lớn lên. Hàm này vì thế
 * phải biết những vùng mà dòng trống KHÔNG kết thúc block:
 * - khối mã có hàng rào (``` / ~~~), tôn trọng độ dài hàng rào và info string,
 * - khối công thức hiển thị `$$ ... $$`,
 * - khối mã thụt lề (4 dấu cách hoặc tab).
 */

const FENCE_OPEN = /^ {0,3}(`{3,}|~{3,})(.*)$/
const FENCE_CLOSE = /^ {0,3}(`{3,}|~{3,})[ \t]*$/
const INDENTED_CODE = /^(?: {4,}|\t)/

/** `true` khi dòng là hàng rào mã hợp lệ (hàng rào backtick không được chứa backtick trong info). */
function matchFenceOpen(line: string): { char: string; length: number } | null {
    const match = FENCE_OPEN.exec(line)
    if (!match) return null

    const marker = match[1]
    const info = match[2]
    if (marker[0] === '`' && info.includes('`')) return null

    return { char: marker[0], length: marker.length }
}

/** `true` khi dòng đóng đúng hàng rào đang mở (cùng ký tự, độ dài không nhỏ hơn). */
function isFenceClosing(line: string, fence: { char: string; length: number }): boolean {
    const match = FENCE_CLOSE.exec(line)
    return match !== null && match[1][0] === fence.char && match[1].length >= fence.length
}

/**
 * `true` khi dòng mở một khối công thức hiển thị `$$`.
 *
 * `$$...$$` trên cùng một dòng là khối tự đóng nên không mở trạng thái.
 */
function opensMathBlock(line: string): boolean {
    const trimmed = line.trimStart()
    if (!trimmed.startsWith('$$')) return false
    return !trimmed.slice(2).trimEnd().endsWith('$$')
}

/**
 * splitMarkdownBlocks
 *
 * Chức năng chính: chia văn bản Markdown thành các block theo dòng trống ở cấp cao nhất.
 *
 * Hàm thuần, không phụ thuộc thời gian: cùng đầu vào luôn cho cùng đầu ra. Block cuối cùng có thể
 * là block đang được stream (chưa đóng hàng rào, chưa đóng `$$`, câu chưa hết).
 *
 * @param text Markdown gốc (đã chuẩn hóa `\n` hoặc chưa).
 * @returns Mảng block đã trim; chuỗi rỗng trả về mảng rỗng.
 *
 * @example
 * ```ts
 * splitMarkdownBlocks('a\n\n```ts\nx\n\n y\n```\n\nb')
 * // ['a', '```ts\nx\n\n y\n```', 'b']
 * ```
 */
export function splitMarkdownBlocks(text: string): string[] {
    if (text.trim().length === 0) return []

    const lines = text.replace(/\r\n?/g, '\n').split('\n')
    const blocks: string[] = []
    let current: string[] = []
    let fence: { char: string; length: number } | null = null
    let insideMath = false
    let insideIndentedCode = false

    const commit = (): void => {
        // Không trim đầu dòng: mã thụt lề (4 dấu cách) là ngữ nghĩa, mất nó là mất code block.
        const block = current.join('\n').replace(/\s+$/, '')
        if (block.length > 0) blocks.push(block)
        current = []
    }

    for (const line of lines) {
        const isBlank = line.trim().length === 0

        if (fence) {
            current.push(line)
            if (isFenceClosing(line, fence)) fence = null
            continue
        }

        if (insideMath) {
            current.push(line)
            if (line.trimStart().startsWith('$$')) insideMath = false
            continue
        }

        if (insideIndentedCode) {
            if (isBlank) {
                current.push(line)
                continue
            }
            if (INDENTED_CODE.test(line)) {
                current.push(line)
                continue
            }
            insideIndentedCode = false
            commit()
            current.push(line)
            continue
        }

        if (isBlank) {
            commit()
            continue
        }

        const opening = matchFenceOpen(line)
        if (opening) {
            fence = opening
            current.push(line)
            continue
        }

        if (opensMathBlock(line)) {
            insideMath = true
            current.push(line)
            continue
        }

        // Mã thụt lề chỉ bắt đầu ở đầu block (sau dòng trống hoặc đầu văn bản).
        if (current.length === 0 && INDENTED_CODE.test(line)) {
            insideIndentedCode = true
            current.push(line)
            continue
        }

        current.push(line)
    }

    commit()
    return blocks
}
