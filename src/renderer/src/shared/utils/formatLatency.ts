/**
 * formatLatency
 *
 * Chức năng chính: định dạng thời gian chờ thành chuỗi tiếng Việt dễ đọc.
 *
 * Dùng dấu phẩy làm dấu thập phân theo `vi-VN` và làm tròn tới 0,1 giây; dưới 100 ms vẫn hiển thị
 * "0,1 giây" để không gây hiểu nhầm là 0.
 *
 * @param latencyMs Thời gian tính bằng mili giây.
 * @returns Chuỗi dạng `1,2 giây`.
 *
 * @example
 * ```ts
 * formatLatency(1234) // '1,2 giây'
 * ```
 */
export function formatLatency(latencyMs: number): string {
    const seconds = Math.max(latencyMs, 100) / 1000
    return `${seconds.toFixed(1).replace('.', ',')} giây`
}
