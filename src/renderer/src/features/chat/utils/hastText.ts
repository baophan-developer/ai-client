/**
 * Trích xuất văn bản thuần từ một node hast.
 *
 * Dùng cho các guard/plugin chạy trên cây hast: thay một nhánh phức tạp bằng đúng phần chữ của nó
 * để không mất nội dung khi phải hạ cấp cách hiển thị (giới hạn kích thước, công thức quá lớn).
 */
import type { Nodes } from 'hast'

/**
 * getHastText
 *
 * Chức năng chính: ghép toàn bộ text node lá của một cây hast thành chuỗi.
 *
 * @param node Node hast gốc cần lấy chữ.
 * @returns Chuỗi văn bản thuần (không có thẻ).
 *
 * @example
 * ```ts
 * const source = getHastText(codeElement)
 * ```
 */
export function getHastText(node: Nodes): string {
    if (node.type === 'text') return node.value
    if (node.type === 'raw') return node.value
    if (node.type === 'element' || node.type === 'root') {
        return node.children.map((child) => getHastText(child)).join('')
    }
    return ''
}
