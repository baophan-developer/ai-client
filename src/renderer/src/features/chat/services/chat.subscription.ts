import { chatClient } from '@/infrastructure/ai/chat.client'
import { useChatStore } from '../store/chat.store'

/**
 * Một subscription DUY NHẤT cho `chat:stream:event` trong suốt vòng đời app.
 *
 * Dùng ref-count để StrictMode/HMR không tạo hai listener; sự kiện được áp idempotent vào store
 * (kể cả khi submit chưa trả về — buffer được tạo từ id trong sự kiện).
 */

let unsubscribe: (() => void) | null = null
let referenceCount = 0

/** Tăng ref-count; đăng ký listener khi là người dùng đầu tiên. */
export function acquireChatSubscription(): void {
    referenceCount += 1
    if (referenceCount > 1) return

    unsubscribe = chatClient.onEvent((event) => {
        useChatStore.getState().applyEvent(event)
    })
}

/** Giảm ref-count; gỡ listener khi không còn ai dùng. */
export function releaseChatSubscription(): void {
    referenceCount = Math.max(0, referenceCount - 1)
    if (referenceCount > 0) return

    unsubscribe?.()
    unsubscribe = null
}

/** Xóa subscription/ref-count. Chỉ dùng trong test. */
export function resetChatSubscriptionForTests(): void {
    unsubscribe?.()
    unsubscribe = null
    referenceCount = 0
}

/** Số listener thật đang mở (test rò rỉ). */
export function getChatSubscriptionCount(): number {
    return unsubscribe === null ? 0 : 1
}
