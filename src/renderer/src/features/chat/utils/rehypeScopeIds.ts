/**
 * Rehype plugin: thêm tiền tố theo từng tin nhắn cho id và các tham chiếu nội bộ (D12).
 *
 * Vì sao tự làm thay vì dùng `clobber` của `rehype-sanitize`: `mdast-util-to-hast` đã tự gắn tiền
 * tố `user-content-` cho id footnote, còn `clobber` chỉ đổi `id`/`name` mà KHÔNG cập nhật
 * `href="#..."`. Kết quả là id bị hai tiền tố và liên kết chú thích trỏ sai. Plugin này chạy SAU
 * sanitize, thêm đúng một tiền tố duy nhất cho id, `href="#..."`, `aria-describedby`,
 * `aria-labelledby` nên liên kết trong tài liệu vẫn hoạt động và hai tin nhắn không đụng id.
 */
import type { Element, Root, RootContent } from 'hast'

/**
 * Tạo transformer thêm tiền tố id.
 *
 * @param prefix Tiền tố duy nhất cho mỗi tin nhắn (ví dụ `mc-<messageId>-`).
 * @returns Transformer của rehype.
 *
 * @example
 * ```ts
 * rehypePlugins={[[rehypeSanitize, schema], [rehypeScopeIds, 'mc-abc-']]}
 * ```
 */
export function rehypeScopeIds(prefix: string) {
    return (tree: Root): undefined => {
        if (prefix.length === 0) return undefined

        const ids = new Set<string>()
        collectIds(tree.children, ids)
        if (ids.size === 0) return undefined

        scopeNodes(tree.children, ids, prefix)
        return undefined
    }
}

/** Thu toàn bộ id hiện có trong cây. */
function collectIds(nodes: RootContent[], ids: Set<string>): void {
    for (const node of nodes) {
        if (node.type !== 'element') continue

        const id = node.properties.id
        if (typeof id === 'string' && id.length > 0) ids.add(id)

        collectIds(node.children as RootContent[], ids)
    }
}

/** Thêm tiền tố cho id và các tham chiếu trỏ tới id đó. */
function scopeNodes(nodes: RootContent[], ids: Set<string>, prefix: string): void {
    for (const node of nodes) {
        if (node.type !== 'element') continue

        scopeElement(node, ids, prefix)
        scopeNodes(node.children as RootContent[], ids, prefix)
    }
}

/** Xử lý thuộc tính của một phần tử. */
function scopeElement(element: Element, ids: Set<string>, prefix: string): void {
    const properties = element.properties

    const id = properties.id
    if (typeof id === 'string' && ids.has(id)) {
        properties.id = prefix + id
    }

    const href = properties.href
    if (typeof href === 'string' && href.startsWith('#')) {
        const fragment = href.slice(1)
        if (ids.has(fragment)) properties.href = `#${prefix}${fragment}`
    }

    scopeIdList(properties.ariaDescribedBy, ids, prefix, (value) => {
        properties.ariaDescribedBy = value
    })
    scopeIdList(properties.ariaLabelledBy, ids, prefix, (value) => {
        properties.ariaLabelledBy = value
    })
}

/** Thêm tiền tố cho một thuộc tính dạng id-list. */
function scopeIdList(
    value: unknown,
    ids: Set<string>,
    prefix: string,
    assign: (next: string[]) => void
): void {
    if (typeof value === 'string') {
        const parts = value.split(/\s+/).filter(Boolean)
        const next = parts.map((part) => (ids.has(part) ? prefix + part : part))
        assign(next)
        return
    }

    if (Array.isArray(value)) {
        assign(value.map((part) => (ids.has(String(part)) ? prefix + String(part) : String(part))))
    }
}
