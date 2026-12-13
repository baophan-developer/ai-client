/**
 * Rehype plugin: đổi ảnh Markdown thành placeholder trơ (D3).
 *
 * Vì sao làm ở rehype chứ không ở component `img`: schema sanitize không cho thẻ `img` và không cho
 * thuộc tính `src`; nếu để sanitize bỏ thẻ, người dùng sẽ mất cả alt text. Plugin này (chạy TRƯỚC
 * sanitize) đổi mỗi `img` thành `span.image-placeholder` với:
 * - children: alt text (React tự escape),
 * - `title`: URL gốc để hiển thị dạng văn bản thuần (không bao giờ được tải).
 */
import type { Element, ElementContent, Root, RootContent } from 'hast'
import { getHastText } from './hastText'

/** Đánh dấu placeholder do plugin này tạo để component `span` nhận ra. */
export const IMAGE_PLACEHOLDER_CLASS = 'image-placeholder'

/**
 * rehypeImagePlaceholder
 *
 * Chức năng chính: thay mọi phần tử `img` bằng placeholder chỉ hiển thị văn bản.
 *
 * @returns Transformer của rehype.
 *
 * @example
 * ```ts
 * rehypePlugins={[rehypeImagePlaceholder, rehypeSanitize(schema)]}
 * ```
 */
export function rehypeImagePlaceholder() {
    return (tree: Root): undefined => {
        replaceImages(tree.children)
        return undefined
    }
}

/** Duyệt và thay thế ảnh, đệ quy. */
function replaceImages(nodes: RootContent[]): void {
    for (let index = 0; index < nodes.length; index += 1) {
        const node = nodes[index]
        if (node.type !== 'element') continue

        if (node.tagName === 'img') {
            nodes[index] = createPlaceholder(node)
            continue
        }

        replaceImages(node.children as RootContent[])
    }
}

/** Tạo `span.image-placeholder` từ một `img`. */
function createPlaceholder(image: Element): Element {
    const alt = typeof image.properties.alt === 'string' ? image.properties.alt : ''
    const src = typeof image.properties.src === 'string' ? image.properties.src : ''
    const children: ElementContent[] = [
        { type: 'text', value: alt.length > 0 ? alt : getHastText(image) }
    ]

    return {
        type: 'element',
        tagName: 'span',
        properties: {
            className: [IMAGE_PLACEHOLDER_CLASS],
            ...(src.length > 0 ? { title: src } : {})
        },
        children
    }
}
