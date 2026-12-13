import { useCallback } from 'react'
import { useSessionStore, type SessionsError, type SessionsPhase } from '../store/session.store'
import type { SessionIndexEntry } from '@/shared/validators/session.schema'

/** Giá trị `useSessions` trả về. */
export interface UseSessionsResult {
    /** Danh sách session đã sắp xếp theo D1. */
    sessions: SessionIndexEntry[]
    /** Session đang mở (entry index), `null` khi chưa có. */
    activeSession: SessionIndexEntry | null
    /** Id session đang mở. */
    activeSessionId: string | null
    /** Trạng thái tải danh sách. */
    phase: SessionsPhase
    /** Lỗi gần nhất đã map câu chữ. */
    error: SessionsError | null
    /** Đang tạo session. */
    isCreating: boolean
    /** Các id đang chờ đổi tên. */
    pendingRenameIds: string[]
    /** Các id đang chờ xóa. */
    pendingDeleteIds: string[]
    /** Tải danh sách (tự tạo session đầu tiên khi rỗng). */
    load: () => Promise<void>
    /** Tạo hoặc tái sử dụng session rỗng đang mở. */
    createSession: () => Promise<void>
    /** Chọn session. */
    selectSession: (id: string) => void
    /** Đổi tên (optimistic). */
    renameSession: (id: string, title: string) => Promise<boolean>
    /** Xóa session. */
    deleteSession: (id: string) => Promise<string | null>
}

/**
 * useSessions
 *
 * Chức năng chính: cung cấp danh sách session và các action cho sidebar.
 *
 * Component không tự gọi store/`window.api`: hook này gom subscription cần thiết và trả API ổn
 * định. F6 có thể dùng `sessions`/`activeSession` nhưng nên dùng các selector riêng bên dưới.
 *
 * @returns Danh sách, session đang mở, trạng thái và các action.
 *
 * @example
 * ```tsx
 * const { sessions, activeSessionId, createSession } = useSessions()
 * ```
 */
export function useSessions(): UseSessionsResult {
    const sessions = useSessionStore((state) => state.sessions)
    const activeSessionId = useSessionStore((state) => state.activeSessionId)
    const activeSession = useSessionStore(
        (state) => state.sessions.find((item) => item.id === state.activeSessionId) ?? null
    )
    const phase = useSessionStore((state) => state.phase)
    const error = useSessionStore((state) => state.error)
    const isCreating = useSessionStore((state) => state.isCreating)
    const pendingRenameIds = useSessionStore((state) => state.pendingRenameIds)
    const pendingDeleteIds = useSessionStore((state) => state.pendingDeleteIds)

    const load = useSessionStore((state) => state.load)
    const createSession = useSessionStore((state) => state.createSession)
    const selectSession = useSessionStore((state) => state.selectSession)
    const renameSession = useSessionStore((state) => state.renameSession)
    const deleteSession = useSessionStore((state) => state.deleteSession)

    return {
        sessions,
        activeSession,
        activeSessionId,
        phase,
        error,
        isCreating,
        pendingRenameIds,
        pendingDeleteIds,
        load,
        createSession,
        selectSession,
        renameSession,
        deleteSession
    }
}

/**
 * useSelectSession
 *
 * Chức năng chính: trả về hàm chọn session đã ổn định (dùng trong danh sách con).
 *
 * @returns Hàm `(id) => void`.
 */
export function useSelectSession(): (id: string) => void {
    const selectSession = useSessionStore((state) => state.selectSession)
    return useCallback((id: string) => selectSession(id), [selectSession])
}
