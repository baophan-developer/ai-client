import type { CredentialStatus } from '@/shared/types/credential'
import type { Result } from '@/shared/types/result'

/**
 * Cầu nối duy nhất từ Renderer tới Preload API cho credential.
 *
 * Renderer chỉ có ba việc: lưu key, hỏi trạng thái, xóa key. Không có hàm nào đọc lại key, và
 * component/hook không bao giờ gọi `window.api` trực tiếp.
 *
 * @example
 * ```ts
 * const status = await credentialClient.getStatus()
 * ```
 */
export const credentialClient = {
    /** Gửi key (đã trim) tới Main để validate và lưu. */
    set: (apiKey: string): Promise<Result<CredentialStatus>> => window.api.credentials.set(apiKey),
    /** Đọc trạng thái không nhạy cảm. */
    getStatus: (): Promise<Result<CredentialStatus>> => window.api.credentials.getStatus(),
    /** Xóa key đã lưu (idempotent). */
    clear: (): Promise<Result<CredentialStatus>> => window.api.credentials.clear()
}
