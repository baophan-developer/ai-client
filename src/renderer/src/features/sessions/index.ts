/**
 * Public API của feature Sessions (F5).
 *
 * Chỉ export những gì bên ngoài feature cần:
 * - Sidebar components cho app shell.
 * - Hook/selector cho F6 (session đang mở, danh sách).
 * - Kiểu trạng thái để nơi khác hiển thị đúng.
 */
export { NewSessionButton } from './components/NewSessionButton'
export { SessionList } from './components/SessionList'
export { useActiveSession, useActiveSessionId } from './hooks/useActiveSession'
export { useSessions } from './hooks/useSessions'
export { useSessionsBootstrap } from './hooks/useSessionsBootstrap'
export { focusComposerSlot } from './utils/focusComposer'
export {
    resetSessionsForTests,
    selectActiveSession,
    selectActiveSessionId,
    selectSessions,
    useSessionStore,
    type SessionsError,
    type SessionsPhase
} from './store/session.store'
