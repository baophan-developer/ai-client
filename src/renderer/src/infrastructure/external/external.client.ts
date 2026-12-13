/**
 * Cầu nối duy nhất từ Renderer tới Preload cho thao tác mở liên kết ngoài (F7).
 *
 * Không có đường tắt nào khác: mọi lần mở liên kết đều đi qua `window.api.external.open` và được
 * Main validate lại.
 */
import type { ExternalOpenData, ExternalOpenRequest } from '@/shared/types/external'
import type { Result } from '@/shared/types/result'

/**
 * externalClient
 *
 * Chức năng chính: gọi thao tác `external.open` được Preload expose.
 *
 * @example
 * ```ts
 * const result = await externalClient.open({ url: 'https://example.com' })
 * ```
 */
export const externalClient = {
    /** Yêu cầu Main mở URL ra trình duyệt mặc định. */
    open: (request: ExternalOpenRequest): Promise<Result<ExternalOpenData>> =>
        window.api.external.open(request)
}
