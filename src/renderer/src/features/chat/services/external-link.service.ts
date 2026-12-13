/**
 * Mở liên kết ngoài từ nội dung tin nhắn (F7, D4).
 *
 * Service này KHÔNG tự mở gì: nó validate lại URL (defense in depth) rồi gọi Main qua
 * `externalClient`. Mọi từ chối/ lỗi được chuyển thành `Result` lỗi với câu chữ tiếng Việt an toàn.
 */
import { externalClient } from '@/infrastructure/external/external.client'
import type { Result } from '@/shared/types/result'
import { RENDERING_MESSAGES } from '../rendering.constants'
import { normalizeExternalUrl } from '../utils/linkUrl'

/**
 * openExternalLink
 *
 * Chức năng chính: kiểm tra lại URL rồi yêu cầu Main mở bằng trình duyệt mặc định.
 *
 * @param rawUrl URL (thường đã chuẩn hóa) từ hộp thoại xác nhận.
 * @returns `Result<void>`; lỗi luôn có message tiếng Việt an toàn để hiển thị.
 *
 * @example
 * ```ts
 * const result = await openExternalLink('https://example.com')
 * ```
 */
export async function openExternalLink(rawUrl: string): Promise<Result<void>> {
    const normalized = normalizeExternalUrl(rawUrl)
    if (!normalized) {
        return {
            ok: false,
            error: { code: 'INVALID_URL', message: RENDERING_MESSAGES.linkOpenFailed }
        }
    }

    const result = await externalClient.open({ url: normalized })
    if (!result.ok) {
        return { ok: false, error: { ...result.error, message: RENDERING_MESSAGES.linkOpenFailed } }
    }

    return { ok: true, data: undefined }
}
