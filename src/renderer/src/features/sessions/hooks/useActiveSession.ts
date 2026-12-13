import type { SessionIndexEntry } from '@/shared/validators/session.schema'
import { selectActiveSession, selectActiveSessionId, useSessionStore } from '../store/session.store'

/**
 * useActiveSessionId
 *
 * Chức năng chính: trả id session đang mở. Dùng cho component cần id (ví dụ gửi tin nhắn ở F6).
 *
 * @returns Id session đang mở, hoặc `null`.
 *
 * @example
 * ```ts
 * const sessionId = useActiveSessionId()
 * ```
 */
export function useActiveSessionId(): string | null {
    return useSessionStore(selectActiveSessionId)
}

/**
 * useActiveSession
 *
 * Chức năng chính: trả entry index của session đang mở (tiêu đề, thời gian, số tin nhắn).
 *
 * ĐÂY LÀ ĐIỂM MỞ RỘNG CHO F6: F6 tự gọi `sessions:get` (qua một repository/hook do F6 thêm) để tải
 * tin nhắn của `session.id`; sidebar F5 không tải tin nhắn. Khi F6 thêm hook đó, giữ nguyên hai
 * selector này để khung chat và sidebar cùng nhìn một nguồn.
 *
 * @returns Entry đang mở, hoặc `null`.
 *
 * @example
 * ```tsx
 * const activeSession = useActiveSession()
 * return <h1>{activeSession?.title}</h1>
 * ```
 */
export function useActiveSession(): SessionIndexEntry | null {
    return useSessionStore(selectActiveSession)
}
