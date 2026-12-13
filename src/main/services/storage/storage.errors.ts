/**
 * Chuẩn hóa lỗi hệ thống file thành một số ít lý do cố định.
 *
 * Nhờ vậy tầng trên không phải rải `if (code === 'ENOSPC')` khắp nơi, và log/notice chỉ chứa lý
 * do đã khử chi tiết (không có đường dẫn, không có văn bản lỗi thô của OS).
 */

/** Lý do ghi thất bại đã chuẩn hóa. */
export type StorageFailureReason =
    'DISK_FULL' | 'PERMISSION_DENIED' | 'NOT_FOUND' | 'PAYLOAD_TOO_LARGE' | 'UNKNOWN'

/** Lấy `code` của lỗi Node mà không dùng `any`. */
export function errorCodeOf(error: unknown): string | undefined {
    if (typeof error !== 'object' || error === null) return undefined
    const code = (error as { code?: unknown }).code
    return typeof code === 'string' ? code : undefined
}

/** `true` khi lỗi là "không có file/thư mục". */
export function isNotFoundError(error: unknown): boolean {
    return errorCodeOf(error) === 'ENOENT'
}

/**
 * `true` khi `rename` có thể thử lại được.
 *
 * Trên Windows, antivirus/indexer có thể giữ file đích trong vài chục ms và trả `EPERM`/`EBUSY`;
 * đây là lỗi thoáng qua nên thử lại có giới hạn. Trên POSIX hai mã này hiếm khi xảy ra và thử lại
 * cũng không hại gì.
 */
export function isRetriableRenameError(error: unknown): boolean {
    const code = errorCodeOf(error)
    return code === 'EPERM' || code === 'EBUSY' || code === 'EACCES'
}

/** Phân loại lỗi ghi file thành lý do chuẩn hóa. */
export function classifyStorageFailure(error: unknown): StorageFailureReason {
    switch (errorCodeOf(error)) {
        case 'ENOSPC':
            return 'DISK_FULL'
        case 'EACCES':
        case 'EPERM':
        case 'EROFS':
            return 'PERMISSION_DENIED'
        case 'ENOENT':
            return 'NOT_FOUND'
        default:
            return 'UNKNOWN'
    }
}
