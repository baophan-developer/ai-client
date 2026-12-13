import { useEffect, useState } from 'react'

/**
 * useNow
 *
 * Chức năng chính: trả về mốc thời gian hiện tại và tự cập nhật theo một nhịp cố định.
 *
 * Dùng cho các nhãn tương đối ("5 phút trước"): một interval DÙNG CHUNG cho cả danh sách thay vì
 * mỗi dòng tự hẹn giờ. Interval được dọn khi unmount.
 *
 * @param intervalMs Nhịp cập nhật (ms), mặc định 60 giây.
 * @returns Mốc thời gian hiện tại (ms).
 *
 * @example
 * ```ts
 * const now = useNow(60_000)
 * formatRelativeTime(session.updatedAt, now)
 * ```
 */
export function useNow(intervalMs: number): number {
    const [now, setNow] = useState(() => Date.now())

    useEffect(() => {
        const timer = setInterval(() => setNow(Date.now()), intervalMs)
        return () => clearInterval(timer)
    }, [intervalMs])

    return now
}
