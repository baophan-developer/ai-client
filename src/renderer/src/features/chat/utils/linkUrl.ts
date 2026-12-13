/**
 * Chuẩn hóa và kiểm tra URL lấy từ nội dung do model sinh ra (D4).
 *
 * Nội dung model là đầu vào KHÔNG tin cậy. Mọi liên kết phải đi qua đây trước khi hiển thị hoặc
 * mở ra ngoài. Module này thuần (không side effect) để test được và để Main có bản kiểm tra riêng:
 * Main KHÔNG bao giờ tin kết quả validate của Renderer.
 */

/** Chỉ ba giao thức được phép mở ra ngoài. */
const ALLOWED_PROTOCOLS: readonly string[] = ['http:', 'https:', 'mailto:']

/**
 * Ký tự bị loại bỏ trước khi phân tích URL: điều khiển ASCII/C1, khoảng trắng, ký tự định hướng
 * hai chiều (bidi) và ký tự độ rộng bằng 0. Đây là các kỹ thuật che giấu scheme quen thuộc
 * (`java\u200bscript:`, `\u202ehttps:`...).
 */
const IGNORED_URL_CHARACTERS =
    // eslint-disable-next-line no-control-regex -- ký tự điều khiển chính là thứ cần loại bỏ ở đây
    /[\u0000-\u0020\u007f-\u009f\u00a0\u1680\u2000-\u200f\u2028-\u202e\u202f\u205f-\u2069\ufeff\u3000]/g

/**
 * Ký tự bị loại khỏi VĂN BẢN HIỂN THỊ: điều khiển, bidi, zero-width — nhưng GIỮ khoảng trắng thường
 * để câu chữ còn dễ đọc.
 */
const DISPLAY_IGNORED_CHARACTERS =
    // eslint-disable-next-line no-control-regex -- ký tự điều khiển chính là thứ cần loại bỏ ở đây
    /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]/g

/** Ký tự điều khiển/bidi/zero-width dùng để phát hiện liên kết có dấu hiệu đánh lừa. */
const HIDDEN_CHARACTERS = /[\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]/

/** Trần ký tự của một URL được xử lý (trùng với giới hạn render). */
export const MAX_URL_LENGTH = 2_048

/** Liên kết nội bộ trong tài liệu (`#id`), không mở ra ngoài. */
export function isInternalFragment(href: string | null | undefined): boolean {
    return typeof href === 'string' && href.startsWith('#')
}

/**
 * normalizeExternalUrl
 *
 * Chức năng chính: chuẩn hóa một URL từ nội dung model và chỉ trả về khi thật sự an toàn để mở.
 *
 * Quy tắc: bỏ ký tự điều khiển/khoảng trắng/bidi/zero-width, trim, parse bằng `new URL()`, chỉ chấp
 * nhận `http:`, `https:`, `mailto:`, từ chối URL có thông tin đăng nhập (`user:pass@`), URL tương
 * đối, `data:`, `file:`, `blob:`, `javascript:`, `vbscript:`, `tel:` và mọi URL quá dài.
 *
 * @param raw Chuỗi URL thô (có thể `undefined` từ thuộc tính hast).
 * @returns URL đã chuẩn hóa (`URL.href`) hoặc `null` khi không được phép.
 *
 * @example
 * ```ts
 * normalizeExternalUrl('  https://example.com/a ') // 'https://example.com/a'
 * normalizeExternalUrl('javascript:alert(1)') // null
 * ```
 */
export function normalizeExternalUrl(raw: string | null | undefined): string | null {
    if (typeof raw !== 'string') return null

    const cleaned = raw.replace(IGNORED_URL_CHARACTERS, '').trim()
    if (cleaned.length === 0 || cleaned.length > MAX_URL_LENGTH) return null

    let parsed: URL
    try {
        parsed = new URL(cleaned)
    } catch {
        return null
    }

    if (!ALLOWED_PROTOCOLS.includes(parsed.protocol)) return null
    // URL có user:pass@ có thể che giấu đích thật khi hiển thị.
    if (parsed.username !== '' || parsed.password !== '') return null

    if (parsed.protocol === 'mailto:') {
        // `mailto:` phải có địa chỉ; `new URL('mailto:')` vẫn parse được nhưng rỗng.
        if (parsed.pathname.trim().length === 0) return null
    } else if (parsed.hostname.length === 0) {
        return null
    }

    if (parsed.href.length > MAX_URL_LENGTH) return null
    return parsed.href
}

/**
 * neutralizeForDisplay
 *
 * Chức năng chính: làm sạch chuỗi trước khi hiển thị cho người dùng (văn bản liên kết, URL, tên miền).
 *
 * Loại bỏ ký tự điều khiển/bidi/zero-width để không thể đảo chiều hay che giấu hiển thị. KHÔNG loại bỏ
 * khoảng trắng thường (khác với lúc phân tích URL), vì đây là văn bản để đọc.
 *
 * @param value Chuỗi cần hiển thị.
 * @returns Chuỗi an toàn để đưa vào DOM dưới dạng text (React tự escape).
 */
export function neutralizeForDisplay(value: string): string {
    return value.replace(DISPLAY_IGNORED_CHARACTERS, '')
}

/**
 * hasHiddenCharacters
 *
 * Chức năng chính: phát hiện chuỗi có ký tự bidi/zero-width (dấu hiệu đánh lừa hiển thị).
 *
 * @param value Chuỗi cần kiểm tra.
 * @returns `true` khi có ít nhất một ký tự ẩn.
 */
export function hasHiddenCharacters(value: string): boolean {
    return HIDDEN_CHARACTERS.test(value)
}

/**
 * describeUrl
 *
 * Chức năng chính: tách URL đã chuẩn hóa thành các phần cần hiển thị trong hộp thoại xác nhận.
 *
 * Tên miền luôn lấy từ `URL.hostname` (đã được IDN chuyển sang punycode) để lộ các thủ thuật
 * homograph; với `mailto:` phần "tên miền" là địa chỉ email.
 *
 * @param url URL đã chuẩn hóa từ {@link normalizeExternalUrl}.
 * @returns `{ full, host, isMailto }` — tất cả đã được {@link neutralizeForDisplay}.
 */
export function describeUrl(url: string): { full: string; host: string; isMailto: boolean } {
    const parsed = new URL(url)
    const isMailto = parsed.protocol === 'mailto:'
    const host = isMailto ? parsed.pathname : parsed.hostname

    return {
        full: neutralizeForDisplay(parsed.href),
        host: neutralizeForDisplay(host),
        isMailto
    }
}
