/**
 * Remark plugin: biến HTML thô thành VĂN BẢN (D2).
 *
 * `react-markdown` không bật `rehype-raw`, nên HTML thô được đẩy tiếp sang cây hast dưới dạng node
 * `raw`; mặc định `rehype-sanitize` sẽ bỏ các node này và người dùng mất luôn phần chữ bên trong.
 * Thay vì bỏ, plugin này đổi node `html` (mdast) thành `text` ngay từ mdast: mọi thẻ model viết ra
 * hiện ra đúng như ký tự, không bao giờ được diễn giải thành phần tử DOM.
 */
import type { Root } from 'mdast'

/** Node mdast tối thiểu cần cho việc duyệt (tránh import toàn bộ union). */
interface MdastLikeNode {
    type: string
    value?: string
    children?: MdastLikeNode[]
}

/**
 * Cha mà con của nó là node CẤP KHỐI. HTML ở đó phải được bọc trong `paragraph`, vì text node đứng
 * trực tiếp trong root/list sẽ bị bước mdast→hast bỏ qua (làm mất nội dung).
 */
const BLOCK_PARENTS = new Set(['root', 'blockquote', 'listItem', 'footnoteDefinition', 'list'])

/** Đổi mọi node `html` thành text (bọc paragraph khi ở ngữ cảnh khối), đệ quy. */
function convert(nodes: MdastLikeNode[], parentType: string): void {
    for (let index = 0; index < nodes.length; index += 1) {
        const node = nodes[index]

        if (node.type === 'html') {
            const value = node.value ?? ''
            nodes[index] = BLOCK_PARENTS.has(parentType)
                ? { type: 'paragraph', children: [{ type: 'text', value }] }
                : { type: 'text', value }
            continue
        }

        if (node.children) convert(node.children, node.type)
    }
}

/**
 * remarkLiteralHtml
 *
 * Chức năng chính: giữ HTML thô trong Markdown dưới dạng text literal, không bao giờ render.
 *
 * @returns Transformer của remark.
 *
 * @example
 * ```ts
 * <ReactMarkdown remarkPlugins={[remarkLiteralHtml]}>...
 * ```
 */
export function remarkLiteralHtml() {
    return (tree: Root): undefined => {
        convert(tree.children as unknown as MdastLikeNode[], 'root')
        return undefined
    }
}
