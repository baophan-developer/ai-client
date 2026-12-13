import { useEffect } from 'react'
import {
    acquireSessionsSubscription,
    releaseSessionsSubscription
} from '../services/session.subscription'
import { useSessionStore } from '../store/session.store'

/**
 * useSessionsBootstrap
 *
 * Chức năng chính: nạp danh sách session và duy trì subscription thay đổi trong vòng đời component.
 *
 * Dùng một lần ở sidebar. StrictMode gọi effect hai lần vẫn an toàn: `load()` có guard in-flight và
 * subscription dùng ref-count (không bao giờ có hai listener).
 *
 * @example
 * ```tsx
 * export function SessionList() {
 *     useSessionsBootstrap()
 *     ...
 * }
 * ```
 */
export function useSessionsBootstrap(): void {
    useEffect(() => {
        acquireSessionsSubscription()
        void useSessionStore.getState().load()

        return () => {
            releaseSessionsSubscription()
        }
    }, [])
}
