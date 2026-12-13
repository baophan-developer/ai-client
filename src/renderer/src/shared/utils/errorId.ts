/**
 * Sinh mã lỗi ngắn cho Renderer (F8, A2).
 *
 * Mã chỉ dùng để đối chiếu UI/toast với log ở Main; KHÔNG chứa bất kỳ nội dung nào của lỗi.
 */

/**
 * createRendererErrorId
 *
 * Chức năng chính: sinh mã `err_<8 hex>` không va chạm thực tế.
 *
 * @returns Mã lỗi ngắn.
 *
 * @example
 * ```ts
 * createRendererErrorId() // 'err_1a2b3c4d'
 * ```
 */
export function createRendererErrorId(): string {
    try {
        const bytes = new Uint8Array(4)
        crypto.getRandomValues(bytes)
        return `err_${Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')}`
    } catch {
        return `err_${Math.random().toString(16).slice(2, 10)}`
    }
}
