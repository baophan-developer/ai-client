import { sessionClient } from '@/infrastructure/storage/session.client'
import { useSessionStore } from '../store/session.store'

/**
 * Một subscription DUY NHẤT cho `sessions:changed` trong suốt vòng đời app.
 *
 * Lý do dùng ref-count thay vì tự đăng ký ở từng component:
 * - React StrictMode mount → unmount → mount: ref-count về 0 rồi lên 1 nên không bao giờ có hai
 *   listener cùng lúc.
 * - Nhiều component cùng cần dữ liệu chỉ tạo một listener thật.
 * - HMR: effect cleanup chạy nên subscription cũ được gỡ trước khi module mới đăng ký.
 *
 * Sự kiện được áp dụng idempotent vào store; payload lạ đã bị Preload lọc.
 */

let unsubscribe: (() => void) | null = null
let referenceCount = 0

/**
 * acquireSessionsSubscription
 *
 * Chức năng chính: tăng ref-count và đăng ký listener khi là người dùng đầu tiên.
 */
export function acquireSessionsSubscription(): void {
    referenceCount += 1
    if (referenceCount > 1) return

    unsubscribe = sessionClient.onChanged((event) => {
        useSessionStore.getState().applyChange(event)
    })
}

/**
 * releaseSessionsSubscription
 *
 * Chức năng chính: giảm ref-count và gỡ listener khi không còn ai dùng.
 */
export function releaseSessionsSubscription(): void {
    referenceCount = Math.max(0, referenceCount - 1)
    if (referenceCount > 0) return

    unsubscribe?.()
    unsubscribe = null
}

/**
 * resetSessionsSubscriptionForTests
 *
 * Chức năng chính: xóa subscription và ref-count. Chỉ dùng trong test.
 */
export function resetSessionsSubscriptionForTests(): void {
    unsubscribe?.()
    unsubscribe = null
    referenceCount = 0
}

/** Số listener thật đang mở (dùng cho test rò rỉ). */
export function getSessionsSubscriptionCount(): number {
    return unsubscribe === null ? 0 : 1
}
