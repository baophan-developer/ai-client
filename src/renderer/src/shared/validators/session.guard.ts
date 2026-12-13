import type { SessionsChangedEvent } from '../types/session'

/**
 * Guard KHÔNG phụ thuộc thư viện cho sự kiện `sessions:changed` ở Preload.
 *
 * Vì sao không dùng Zod ở đây: Preload chạy trong renderer đã bật `sandbox: true` và chỉ có
 * `require` giới hạn cho vài module của Electron. Nếu bundle Preload còn `require('zod')` thì toàn
 * bộ Preload không nạp được (`module not found: zod`) và `window.api` sẽ không tồn tại. Đây là lý do
 * `chatEvent.guard.ts` cũng viết tay; schema Zod vẫn được dùng ở Main cho payload đầu vào.
 *
 * Guard kiểm tra đúng hình dạng, từ chối field lạ để Renderer chỉ nhận dữ liệu đã biết.
 */

/** Regex UUID (mọi phiên bản 1-8), đồng bộ với `storageIdSchema` của F4. */
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

/** Giá trị là object thường (không phải mảng/null). */
function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** Tập khóa của object khớp CHÍNH XÁC danh sách cho trước. */
function hasExactKeys(value: Record<string, unknown>, keys: readonly string[]): boolean {
    const actualKeys = Object.keys(value)
    if (actualKeys.length !== keys.length) return false
    return keys.every((key) => Object.prototype.hasOwnProperty.call(value, key))
}

/** Chuỗi thời gian ISO 8601 parse được. */
function isTimestamp(value: unknown): value is string {
    return typeof value === 'string' && Number.isFinite(Date.parse(value))
}

/** Chuỗi UUID hợp lệ. */
function isUuid(value: unknown): value is string {
    return typeof value === 'string' && UUID_PATTERN.test(value)
}

/** Một entry index hợp lệ. */
function isSessionIndexEntry(value: unknown): boolean {
    if (!isRecord(value)) return false
    if (!hasExactKeys(value, ['id', 'title', 'createdAt', 'updatedAt', 'messageCount'])) {
        return false
    }

    return (
        isUuid(value.id) &&
        typeof value.title === 'string' &&
        value.title.length > 0 &&
        isTimestamp(value.createdAt) &&
        isTimestamp(value.updatedAt) &&
        typeof value.messageCount === 'number' &&
        Number.isInteger(value.messageCount) &&
        value.messageCount >= 0
    )
}

/**
 * isSessionsChangedEvent
 *
 * Chức năng chính: type guard cho payload của `sessions:changed` trong Preload.
 *
 * @param value Payload thô từ IPC.
 * @returns `true` nếu là `SessionsChangedEvent` đúng hình dạng (không có field lạ).
 *
 * @example
 * ```ts
 * if (isSessionsChangedEvent(payload)) listener(payload)
 * ```
 */
export function isSessionsChangedEvent(value: unknown): value is SessionsChangedEvent {
    if (!isRecord(value)) return false

    if (value.type === 'reloaded') {
        return hasExactKeys(value, ['type'])
    }

    if (value.type === 'upserted') {
        return hasExactKeys(value, ['type', 'session']) && isSessionIndexEntry(value.session)
    }

    if (value.type === 'removed') {
        return hasExactKeys(value, ['type', 'id']) && isUuid(value.id)
    }

    return false
}
