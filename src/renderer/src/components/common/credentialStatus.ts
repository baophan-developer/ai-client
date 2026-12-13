import type { CredentialStatus } from '@/shared/types/credential'

/**
 * Tông hiển thị của trạng thái credential.
 *
 * - `configured`: key đã lưu an toàn.
 * - `missing`: chưa có key.
 * - `blocked`: OS thiếu kho mã hóa an toàn nên app từ chối lưu key.
 * - `loading`: đang đọc trạng thái.
 */
export type CredentialTone = 'configured' | 'missing' | 'blocked' | 'loading'

/**
 * resolveCredentialTone
 *
 * Chức năng chính: suy ra tông hiển thị từ trạng thái credential, dùng chung cho badge ở header
 * và ở trang Cài đặt để hai nơi không bao giờ hiển thị lệch nhau.
 *
 * Khi chưa biết trạng thái (`null`) và không đang tải, trả `missing` — hướng người dùng sang cấu
 * hình, an toàn hơn là hiển thị trạng thái "đã cấu hình" không kiểm chứng được.
 *
 * @param status Trạng thái credential hiện tại.
 * @param isLoading `true` khi đang đọc trạng thái.
 * @returns Tông hiển thị tương ứng.
 *
 * @example
 * ```ts
 * const tone = resolveCredentialTone(status, isLoading)
 * ```
 */
export function resolveCredentialTone(
    status: CredentialStatus | null,
    isLoading: boolean
): CredentialTone {
    if (isLoading) return 'loading'
    if (!status) return 'missing'
    if (!status.secureStorageAvailable) return 'blocked'
    return status.configured ? 'configured' : 'missing'
}
