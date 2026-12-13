import type { ChatStreamEvent } from '../types/chat'

/**
 * Guard KHÔNG phụ thuộc thư viện cho `chat:stream:event` ở Preload.
 *
 * Lý do: Preload chạy sandbox, không `require` được `zod`; nếu bundle Preload còn import Zod thì
 * toàn bộ Preload không nạp được và `window.api` biến mất. Cùng lý do với `session.guard.ts`,
 * `session.guard.ts`.
 *
 * Guard kiểm tra đúng bộ field của từng loại sự kiện (không nhận field lạ) để Renderer chỉ nhận dữ
 * liệu đã biết. Không có API key, không có chunk thô, không có văn bản lỗi của server.
 */

/** Regex UUID (mọi phiên bản 1-8). */
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

/** Giá trị là object thường. */
function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** Mọi field của object đều nằm trong danh sách cho phép. */
function hasOnlyKeys(value: Record<string, unknown>, allowed: readonly string[]): boolean {
    return Object.keys(value).every((key) => allowed.includes(key))
}

/** Object có đủ các field bắt buộc. */
function hasRequiredKeys(value: Record<string, unknown>, required: readonly string[]): boolean {
    return required.every((key) => Object.prototype.hasOwnProperty.call(value, key))
}

/** Chuỗi không rỗng. */
function isNonEmptyString(value: unknown): value is string {
    return typeof value === 'string' && value.length > 0
}

/** Số nguyên không âm. */
function isSequenceNumber(value: unknown): value is number {
    return typeof value === 'number' && Number.isInteger(value) && value >= 0
}

/** Usage của một lượt trả lời (mọi field đều tùy chọn). */
function isUsage(value: unknown): boolean {
    if (!isRecord(value)) return false
    if (!hasOnlyKeys(value, ['promptTokens', 'completionTokens', 'totalTokens'])) return false

    return ['promptTokens', 'completionTokens', 'totalTokens'].every((key) => {
        const field = value[key]
        return (
            field === undefined ||
            (typeof field === 'number' && Number.isInteger(field) && field >= 0)
        )
    })
}

/** Lỗi cấu trúc an toàn `{ code, message }`. */
function isAppError(value: unknown): boolean {
    return (
        isRecord(value) &&
        hasOnlyKeys(value, ['code', 'message']) &&
        hasRequiredKeys(value, ['code', 'message']) &&
        isNonEmptyString(value.code) &&
        typeof value.message === 'string'
    )
}

/** Field chung của mọi sự kiện chat. */
const BASE_KEYS = ['requestId', 'seq', 'type', 'sessionId', 'messageId'] as const

/** `true` khi object có đủ field chung và id định tuyến hợp lệ. */
function hasValidBase(value: Record<string, unknown>): boolean {
    return (
        hasRequiredKeys(value, BASE_KEYS) &&
        isNonEmptyString(value.requestId) &&
        isSequenceNumber(value.seq) &&
        typeof value.sessionId === 'string' &&
        UUID_PATTERN.test(value.sessionId) &&
        typeof value.messageId === 'string' &&
        UUID_PATTERN.test(value.messageId)
    )
}

/**
 * isChatStreamEvent
 *
 * Chức năng chính: type guard cho sự kiện `chat:stream:event` ở Preload.
 *
 * @param value Payload thô từ IPC.
 * @returns `true` nếu là `ChatStreamEvent` đúng hình dạng.
 *
 * @example
 * ```ts
 * if (isChatStreamEvent(payload)) listener(payload)
 * ```
 */
export function isChatStreamEvent(value: unknown): value is ChatStreamEvent {
    if (!isRecord(value)) return false
    if (!hasValidBase(value)) return false

    switch (value.type) {
        case 'started':
        case 'aborted':
            return hasOnlyKeys(value, BASE_KEYS)

        case 'delta':
            return (
                hasOnlyKeys(value, [...BASE_KEYS, 'reasoning', 'content']) &&
                (value.reasoning === undefined || typeof value.reasoning === 'string') &&
                (value.content === undefined || typeof value.content === 'string')
            )

        case 'done':
            return (
                hasOnlyKeys(value, [...BASE_KEYS, 'finishReason', 'usage']) &&
                (value.finishReason === undefined || typeof value.finishReason === 'string') &&
                (value.usage === undefined || isUsage(value.usage))
            )

        case 'error':
            return (
                hasOnlyKeys(value, [...BASE_KEYS, 'error', 'partial']) &&
                hasRequiredKeys(value, ['error', 'partial']) &&
                isAppError(value.error) &&
                typeof value.partial === 'boolean'
            )

        default:
            return false
    }
}
