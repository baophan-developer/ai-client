/**
 * formatDateTime
 *
 * Chức năng chính: định dạng mốc thời gian (ms) thành ngày + giờ ngắn gọn theo locale.
 *
 * @param timestamp Mốc thời gian tính bằng mili giây.
 * @param locale Locale dùng để định dạng (mặc định `vi-VN`).
 * @returns Chuỗi ngày/giờ đã định dạng.
 *
 * @example
 * ```ts
 * formatDateTime(Date.parse('2026-01-02T03:04:05.000Z'))
 * ```
 */
export function formatDateTime(timestamp: number, locale = 'vi-VN'): string {
    return new Intl.DateTimeFormat(locale, { dateStyle: 'short', timeStyle: 'short' }).format(
        timestamp
    )
}

/**
 * formatDate
 *
 * Chức năng chính: định dạng mốc thời gian (ms) thành ngày ngắn gọn `dd/mm/yyyy`, dùng cho dòng
 * "Cập nhật ..." trên thẻ API Key (design không hiển thị giờ ở đó).
 *
 * @param timestamp Mốc thời gian tính bằng mili giây.
 * @param locale Locale dùng để định dạng (mặc định `vi-VN`).
 * @returns Chuỗi ngày đã định dạng.
 *
 * @example
 * ```ts
 * formatDate(Date.parse('2026-01-02T03:04:05.000Z')) // '02/01/2026'
 * ```
 */
export function formatDate(timestamp: number, locale = 'vi-VN'): string {
    // Chỉ định rõ các thành phần để luôn ra dd/mm/yyyy, không phụ thuộc ICU rút gọn "2/1/26".
    return new Intl.DateTimeFormat(locale, {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric'
    }).format(timestamp)
}
