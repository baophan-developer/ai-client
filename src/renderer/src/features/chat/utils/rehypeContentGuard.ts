/**
 * Rehype plugin: hạ cấp những cấu trúc vượt giới hạn render (D8).
 *
 * Chạy TRƯỚC sanitize và trước KaTeX, chỉ thay đổi cây hast (không đụng dữ liệu lưu):
 * - công thức vượt trần số lượng/độ dài → `code.math-source` (hiển thị nguồn, không render KaTeX),
 * - độ sâu lồng nhau quá lớn → làm phẳng nhánh con thành văn bản,
 * - bảng quá nhiều ô → hiển thị văn bản thuần.
 */
import type { Element, Root, RootContent } from 'hast'
import type { RenderingLimits } from '../rendering.constants'
import { getHastText } from './hastText'

/** Class đánh dấu nguồn công thức bị hạ cấp (component `code`/`pre` nhận ra). */
export const MATH_SOURCE_CLASS = 'math-source'

const MATH_CLASS_NAMES = ['math-inline', 'math-display', 'language-math']

/** Trạng thái đếm khi duyệt cây. */
interface GuardState {
    mathCount: number
}

/**
 * `true` khi phần tử là node công thức do remark-math sinh ra.
 *
 * Library dùng `span.math-inline` / `div.math-display`, còn `mdast-util-math` (qua remark-math)
 * sinh `code.language-math`; chấp nhận cả hai để không phụ thuộc chi tiết phiên bản.
 */
function isMathElement(element: Element): boolean {
    const className = element.properties.className
    if (!Array.isArray(className)) return false
    return className.some((name) => MATH_CLASS_NAMES.includes(String(name)))
}

/**
 * rehypeContentGuard
 *
 * Chức năng chính: giữ chi phí render trong giới hạn đã định.
 *
 * @param limits Giới hạn render của variant đang dùng.
 * @returns Transformer của rehype.
 *
 * @example
 * ```ts
 * rehypePlugins={[[rehypeContentGuard, ANSWER_RENDERING_LIMITS], [rehypeSanitize, schema]]}
 * ```
 */
export function rehypeContentGuard(limits: RenderingLimits) {
    return (tree: Root): undefined => {
        guardNodes(tree.children, 1, limits, { mathCount: 0 })
        return undefined
    }
}

/** Duyệt cây, thay thế node vượt giới hạn. */
function guardNodes(
    nodes: RootContent[],
    depth: number,
    limits: RenderingLimits,
    state: GuardState
): void {
    for (let index = 0; index < nodes.length; index += 1) {
        const node = nodes[index]
        if (node.type !== 'element') continue

        if (node.tagName === 'table' && countCells(node) > limits.maxTableCells) {
            nodes[index] = createTextParagraph(getHastText(node))
            continue
        }

        if (isMathElement(node)) {
            state.mathCount += 1
            const source = getHastText(node)
            if (
                state.mathCount > limits.maxMathNodes ||
                source.length > limits.maxMathSourceChars
            ) {
                nodes[index] = createMathSource(source)
                continue
            }
        }

        if (depth >= limits.maxNestingDepth && node.children.length > 0) {
            nodes[index] = createTextParagraph(getHastText(node))
            continue
        }

        guardNodes(node.children as RootContent[], depth + 1, limits, state)
    }
}

/** Đếm số ô (`th` + `td`) trong một bảng. */
function countCells(table: Element): number {
    let count = 0

    const walk = (nodes: RootContent[]): void => {
        for (const node of nodes) {
            if (node.type !== 'element') continue
            if (node.tagName === 'th' || node.tagName === 'td') count += 1
            walk(node.children as RootContent[])
        }
    }

    walk(table.children as RootContent[])
    return count
}

/** `p` chỉ chứa văn bản thuần (dùng khi phải làm phẳng một nhánh). */
function createTextParagraph(text: string): Element {
    return {
        type: 'element',
        tagName: 'p',
        properties: {},
        children: [{ type: 'text', value: text }]
    }
}

/**
 * Đổi node công thức thành nguồn dạng mã.
 *
 * Công thức hiển thị nằm trong `pre > code`; chỉ thay `code` bên trong để component `pre` vẫn nhận
 * ra và hiển thị MathFallback đúng ngữ cảnh khối.
 */
function createMathSource(source: string): Element {
    return {
        type: 'element',
        tagName: 'code',
        properties: { className: [MATH_SOURCE_CLASS] },
        children: [{ type: 'text', value: source }]
    }
}
