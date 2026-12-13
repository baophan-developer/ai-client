import { formatDate } from './formatDate'

/**
 * Nhãn thời gian tương đối cho danh sách session (D10).
 *
 * Quy tắc hiển thị (locale `vi-VN`, không dùng thư viện ngày):
 * - dưới 1 phút: "vừa xong"
 * - dưới 1 giờ: "N phút trước"
 * - dưới 24 giờ: "N giờ trước"
 * - đúng một ngày lịch trước đó: "Hôm qua"
 * - còn lại: `dd/MM/yyyy`
 *
 * Nhãn tuyệt đối (dùng cho tooltip) do `Intl.DateTimeFormat` tạo, không chứa dữ liệu nhạy cảm.
 */

/** Bộ định dạng tương đối tiếng Việt, tạo một lần. */
const relativeTimeFormatter = new Intl.RelativeTimeFormat('vi-VN', { numeric: 'always' })

/** Bộ định dạng ngày + giờ tuyệt đối cho tooltip. */
const absoluteTimeFormatter = new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
})

/** Số mili giây của một phút/giờ/ngày. */
const MINUTE_MS = 60_000
const HOUR_MS = 60 * MINUTE_MS
const DAY_MS = 24 * HOUR_MS

/**
 * formatRelativeTime
 *
 * Chức năng chính: biến mốc ISO thành nhãn thời gian tương đối tiếng Việt.
 *
 * @param isoTimestamp Thời gian ISO 8601 đã validate.
 * @param now Mốc hiện tại (ms), inject để test.
 * @returns Nhãn ngắn; chuỗi rỗng khi thời gian không parse được.
 *
 * @example
 * ```ts
 * formatRelativeTime('2026-01-02T03:03:00.000Z', Date.parse('2026-01-02T03:04:05.000Z'))
 * // '1 phút trước'
 * ```
 */
export function formatRelativeTime(isoTimestamp: string, now = Date.now()): string {
    const timestamp = Date.parse(isoTimestamp)
    if (!Number.isFinite(timestamp)) return ''

    const elapsed = now - timestamp
    if (elapsed < MINUTE_MS) return 'vừa xong'

    if (elapsed < HOUR_MS) {
        return relativeTimeFormatter.format(-Math.floor(elapsed / MINUTE_MS), 'minute')
    }

    if (elapsed < DAY_MS) {
        return relativeTimeFormatter.format(-Math.floor(elapsed / HOUR_MS), 'hour')
    }

    // So sánh theo NGÀY LỊCH địa phương: 25 giờ trước có thể vẫn là "Hôm qua" hoặc đã sang ngày kia.
    const dayDifference = countCalendarDaysBetween(timestamp, now)
    if (dayDifference === 1) return 'Hôm qua'

    return formatDate(timestamp)
}

/**
 * formatAbsoluteDateTime
 *
 * Chức năng chính: nhãn ngày + giờ tuyệt đối dùng cho `title` (tooltip) của mục session.
 *
 * @param isoTimestamp Thời gian ISO 8601.
 * @returns Chuỗi ngày/giờ đã định dạng, hoặc chuỗi rỗng khi không parse được.
 */
export function formatAbsoluteDateTime(isoTimestamp: string): string {
    const timestamp = Date.parse(isoTimestamp)
    if (!Number.isFinite(timestamp)) return ''
    return absoluteTimeFormatter.format(timestamp)
}

/**
 * formatClockTime
 *
 * Chức năng chính: định dạng giờ:phút theo `vi-VN` cho nhãn thời gian trong danh sách tin nhắn.
 *
 * @param isoTimestamp Thời điểm ISO 8601.
 * @returns Chuỗi giờ:phút, hoặc chuỗi rỗng nếu thời điểm không hợp lệ.
 *
 * @example
 * ```ts
 * formatClockTime('2026-01-02T03:04:05.000Z') // "10:04" (theo múi giờ máy)
 * ```
 */
export function formatClockTime(isoTimestamp: string): string {
    const date = new Date(isoTimestamp)
    if (Number.isNaN(date.getTime())) return ''

    return new Intl.DateTimeFormat('vi-VN', {
        hour: '2-digit',
        minute: '2-digit'
    }).format(date)
}

/**
 * countCalendarDaysBetween
 *
 * Chức năng chính: đếm chênh lệch ngày lịch giữa hai mốc (bỏ phần giờ/phút).
 *
 * @param fromMillis Mốc cũ (ms).
 * @param toMillis Mốc mới (ms).
 * @returns Số ngày lịch chênh lệch (dương khi `to` sau `from`).
 */
function countCalendarDaysBetween(fromMillis: number, toMillis: number): number {
    const from = new Date(fromMillis)
    const to = new Date(toMillis)

    const fromDay = new Date(from.getFullYear(), from.getMonth(), from.getDate())
    const toDay = new Date(to.getFullYear(), to.getMonth(), to.getDate())

    return Math.round((toDay.getTime() - fromDay.getTime()) / DAY_MS)
}
