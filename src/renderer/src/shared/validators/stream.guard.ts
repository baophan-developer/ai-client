import type { StreamEvent, StreamTerminalEvent } from '../types/stream'

/**
 * Kiểm tra runtime tối thiểu cho một sự kiện streaming.
 *
 * Preload dùng hàm này trước khi chuyển sự kiện cho Renderer: nó bảo đảm chỉ object thuần đúng
 * hình dạng đi qua `contextBridge`, không phải `IpcRendererEvent` hay payload lạ. Cố tình không
 * dùng Zod ở Preload: thêm dependency vào bundle Preload là cái giá không cần thiết, còn dữ liệu
 * thật đã được Main dựng bằng code của chính mình.
 *
 * @param value Giá trị nhận từ `ipcRenderer`.
 * @returns `true` khi là một `StreamEvent` hợp lệ.
 *
 * @example
 * ```ts
 * if (isStreamEvent(payload)) listener(payload)
 * ```
 */
export function isStreamEvent(value: unknown): value is StreamEvent {
    if (!isRecord(value)) return false
    if (!isNonEmptyString(value.requestId)) return false
    if (!isSeq(value.seq)) return false

    switch (value.type) {
        case 'started':
            return true
        case 'delta':
            return (
                isOptionalString(value.reasoning) &&
                isOptionalString(value.content) &&
                (value.reasoning !== undefined || value.content !== undefined)
            )
        case 'done':
            return (
                isOptionalString(value.finishReason) &&
                (value.usage === undefined || isRecord(value.usage))
            )
        case 'aborted':
            return true
        case 'error':
            return isRecord(value.error) && typeof value.partial === 'boolean'
        default:
            return false
    }
}

/**
 * Cho biết một sự kiện có phải sự kiện kết thúc hay không.
 *
 * @param event Sự kiện streaming đã hợp lệ.
 * @returns `true` với `done`, `error` hoặc `aborted`.
 *
 * @example
 * ```ts
 * if (isTerminalStreamEvent(event)) cleanup()
 * ```
 */
export function isTerminalStreamEvent(event: StreamEvent): event is StreamTerminalEvent {
    return event.type === 'done' || event.type === 'error' || event.type === 'aborted'
}

/** Nhận diện record không cần `as`. */
function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** Chuỗi khác rỗng. */
function isNonEmptyString(value: unknown): value is string {
    return typeof value === 'string' && value.length > 0
}

/** Chuỗi tùy chọn (không có hoặc là chuỗi). */
function isOptionalString(value: unknown): boolean {
    return value === undefined || typeof value === 'string'
}

/** `seq` là số nguyên không âm. */
function isSeq(value: unknown): value is number {
    return typeof value === 'number' && Number.isInteger(value) && value >= 0
}
