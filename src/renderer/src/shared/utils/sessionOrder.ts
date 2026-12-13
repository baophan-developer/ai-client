import type { SessionIndexEntry } from '../validators/session.schema'

/**
 * Thứ tự hiển thị của session (quyết định D1 của F5).
 *
 * Quy tắc: `updatedAt` giảm dần → `createdAt` giảm dần → `id` tăng dần.
 *
 * - Tại sao không so sánh chuỗi ISO trực tiếp: file lưu thời gian có timezone (`Z` hoặc `+07:00`)
 *   nên so sánh chuỗi có thể sai thứ tự; đổi về mili giây trước khi so.
 * - `id` là chốt chặn cuối cùng để thứ tự luôn xác định (test không bị flaky).
 */

/** Chuyển thời gian ISO thành mili giây, trả 0 khi không parse được (dữ liệu đã được validate). */
function toMillis(isoTimestamp: string): number {
    const milliseconds = Date.parse(isoTimestamp)
    return Number.isFinite(milliseconds) ? milliseconds : 0
}

/**
 * compareSessionsByActivity
 *
 * Chức năng chính: comparator cho danh sách session mới hoạt động trước.
 *
 * @param left Session thứ nhất.
 * @param right Session thứ hai.
 * @returns Số âm nếu `left` đứng trước `right`.
 *
 * @example
 * ```ts
 * sessions.slice().sort(compareSessionsByActivity)
 * ```
 */
export function compareSessionsByActivity(
    left: SessionIndexEntry,
    right: SessionIndexEntry
): number {
    const updatedDifference = toMillis(right.updatedAt) - toMillis(left.updatedAt)
    if (updatedDifference !== 0) return updatedDifference

    const createdDifference = toMillis(right.createdAt) - toMillis(left.createdAt)
    if (createdDifference !== 0) return createdDifference

    if (left.id === right.id) return 0
    return left.id < right.id ? -1 : 1
}

/**
 * sortSessionsByActivity
 *
 * Chức năng chính: trả về bản sao đã sắp xếp, không sửa mảng đầu vào.
 *
 * @param sessions Danh sách session.
 * @returns Mảng mới đã sắp xếp theo D1.
 *
 * @example
 * ```ts
 * const ordered = sortSessionsByActivity(result.data.sessions)
 * ```
 */
export function sortSessionsByActivity(
    sessions: readonly SessionIndexEntry[]
): SessionIndexEntry[] {
    return [...sessions].sort(compareSessionsByActivity)
}
