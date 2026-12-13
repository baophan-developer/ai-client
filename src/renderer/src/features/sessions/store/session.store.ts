import { create } from 'zustand'
import { toast } from 'sonner'
import { sessionClient } from '@/infrastructure/storage/session.client'
import type { AppError, AppErrorCode } from '@/shared/types/result'
import type { SessionsChangedEvent } from '@/shared/types/session'
import type { SessionIndexEntry } from '@/shared/validators/session.schema'
import { sortSessionsByActivity } from '@/shared/utils/sessionOrder'
import { validateSessionTitle } from '@/shared/utils/sessionTitle'
import { SESSIONS_MESSAGES, sessionErrorMessage } from '../sessions.constants'

/**
 * State quản lý session của Renderer (F5).
 *
 * Nguyên tắc:
 * - Danh sách luôn được giữ theo D1 (mới hoạt động trước).
 * - Chỉ đổi tên là optimistic (hoàn tác nếu Main từ chối); tạo/xóa chờ kết quả Main.
 * - Lỗi được lưu dưới dạng mã + câu chữ tiếng Việt, không lưu `Error` thô hay đường dẫn.
 * - Mọi sự kiện `sessions:changed` được áp dụng idempotent, chịu được sự kiện đến lệch thứ tự.
 * - Store không đụng DOM/Electron API; mọi lời gọi đi qua `sessionClient`.
 */

/** Trạng thái tải danh sách session. */
export type SessionsPhase = 'idle' | 'loading' | 'ready' | 'error'

/** Lỗi đã map sang câu chữ an toàn. */
export interface SessionsError {
    /** Mã lỗi ổn định. */
    code: AppErrorCode
    /** Câu chữ tiếng Việt an toàn để hiển thị. */
    message: string
}

/** State + action của store session. */
export interface SessionsState {
    /** Danh sách session đã sắp xếp theo D1. */
    sessions: SessionIndexEntry[]
    /** Id session đang mở. */
    activeSessionId: string | null
    /** Trạng thái tải danh sách. */
    phase: SessionsPhase
    /** Lỗi gần nhất (đã map câu chữ). */
    error: SessionsError | null
    /** Đang tạo session. */
    isCreating: boolean
    /** Các id đang chờ đổi tên. */
    pendingRenameIds: string[]
    /** Các id đang chờ xóa. */
    pendingDeleteIds: string[]
    /** Tải danh sách; tự tạo session đầu tiên khi danh sách rỗng (D2). */
    load: () => Promise<void>
    /** Tạo session mới hoặc tái sử dụng session đang mở nếu nó rỗng (D3). */
    createSession: () => Promise<void>
    /** Chọn một session đang có trong danh sách. */
    selectSession: (id: string) => void
    /** Đổi tên (optimistic, hoàn tác nếu lỗi). Trả `true` khi lưu thành công. */
    renameSession: (id: string, title: string) => Promise<boolean>
    /** Xóa session và chọn session kế tiếp theo D6. */
    deleteSession: (id: string) => Promise<string | null>
    /** Áp dụng một sự kiện thay đổi từ Main. */
    applyChange: (event: SessionsChangedEvent) => void
}

/** Chuyển lỗi IPC thành lỗi UI an toàn. */
function toSessionsError(error: AppError): SessionsError {
    return { code: error.code, message: sessionErrorMessage(error.code) }
}

/** Chèn/cập nhật một entry theo id, giữ nguyên các entry khác. */
function upsertSession(
    sessions: readonly SessionIndexEntry[],
    session: SessionIndexEntry
): SessionIndexEntry[] {
    const existingIndex = sessions.findIndex((item) => item.id === session.id)
    if (existingIndex < 0) return [...sessions, session]

    const next = sessions.slice()
    next[existingIndex] = session
    return next
}

/** Bỏ một id khỏi mảng trạng thái pending. */
function withoutId(ids: readonly string[], id: string): string[] {
    return ids.filter((item) => item !== id)
}

/**
 * Chọn session kế tiếp sau khi xóa (D6): ưu tiên session bên dưới, nếu là cuối thì lấy bên trên.
 *
 * @param remaining Danh sách sau khi đã xóa.
 * @param removedIndex Vị trí của session bị xóa trong danh sách TRƯỚC khi xóa.
 * @returns Id cần kích hoạt, hoặc `null` khi không còn session.
 */
function nextActiveAfterRemoval(
    remaining: readonly SessionIndexEntry[],
    removedIndex: number
): string | null {
    const below = remaining[removedIndex]
    if (below) return below.id

    const above = remaining[removedIndex - 1]
    return above?.id ?? null
}

/** Chặn hai lần `load()` chồng nhau (React StrictMode, double effect). */
let loadPromise: Promise<void> | null = null

/** Chặn hai lần tạo session chồng nhau (D2). */
let createPromise: Promise<void> | null = null

/**
 * useSessionStore
 *
 * Chức năng chính: giữ danh sách session, session đang mở và các thao tác quản lý.
 *
 * @example
 * ```ts
 * const sessions = useSessionStore((state) => state.sessions)
 * await useSessionStore.getState().load()
 * ```
 */
export const useSessionStore = create<SessionsState>((set, get) => ({
    sessions: [],
    activeSessionId: null,
    phase: 'idle',
    error: null,
    isCreating: false,
    pendingRenameIds: [],
    pendingDeleteIds: [],

    load: async () => {
        if (loadPromise) return loadPromise

        loadPromise = (async () => {
            set({ phase: 'loading', error: null })

            const result = await sessionClient.list()
            if (!result.ok) {
                set({ phase: 'error', error: toSessionsError(result.error) })
                return
            }

            const sessions = sortSessionsByActivity(result.data.sessions)
            const currentActive = get().activeSessionId
            const activeSessionId =
                currentActive !== null && sessions.some((item) => item.id === currentActive)
                    ? currentActive
                    : (sessions[0]?.id ?? null)

            set({ sessions, activeSessionId, phase: 'ready', error: null })

            // D2: lần chạy đầu tiên chưa có session nào → tạo một session và mở nó.
            if (sessions.length === 0) await get().createSession()
        })()

        try {
            await loadPromise
        } finally {
            loadPromise = null
        }
    },

    createSession: async () => {
        if (createPromise) return createPromise

        // D3: session đang mở mà chưa có tin nhắn thì tái sử dụng, không tạo thêm.
        const active = get().sessions.find((item) => item.id === get().activeSessionId)
        if (active && active.messageCount === 0) {
            set({ activeSessionId: active.id })
            return
        }

        createPromise = (async () => {
            set({ isCreating: true, error: null })

            const result = await sessionClient.create()
            if (!result.ok) {
                const error = toSessionsError(result.error)
                set({ isCreating: false, error })
                toast.error(error.message)
                return
            }

            const session = result.data.session
            set((state) => ({
                sessions: sortSessionsByActivity(upsertSession(state.sessions, session)),
                activeSessionId: session.id,
                isCreating: false
            }))
        })()

        try {
            await createPromise
        } finally {
            createPromise = null
        }
    },

    selectSession: (id) => {
        if (!get().sessions.some((item) => item.id === id)) return
        set({ activeSessionId: id })
    },

    renameSession: async (id, title) => {
        const validation = validateSessionTitle(title)
        if (!validation.ok) {
            const error: SessionsError = {
                code: 'INVALID_TITLE',
                message: SESSIONS_MESSAGES.invalidTitle
            }
            set({ error })
            toast.error(error.message)
            return false
        }

        const previous = get().sessions.find((item) => item.id === id)
        if (!previous) return false
        if (get().pendingRenameIds.includes(id)) return false

        // Optimistic: đổi ngay tiêu đề, giữ nguyên vị trí cho tới khi Main trả kết quả.
        set((state) => ({
            sessions: state.sessions.map((item) =>
                item.id === id ? { ...item, title: validation.value } : item
            ),
            pendingRenameIds: [...state.pendingRenameIds, id],
            error: null
        }))

        const result = await sessionClient.rename(id, validation.value)

        if (!result.ok) {
            const error = toSessionsError(result.error)
            set((state) => ({
                sessions: state.sessions.map((item) => (item.id === id ? previous : item)),
                pendingRenameIds: withoutId(state.pendingRenameIds, id),
                error
            }))
            toast.error(error.message)
            return false
        }

        set((state) => ({
            sessions: sortSessionsByActivity(upsertSession(state.sessions, result.data.session)),
            pendingRenameIds: withoutId(state.pendingRenameIds, id)
        }))
        return true
    },

    deleteSession: async (id) => {
        if (get().pendingDeleteIds.includes(id)) return get().activeSessionId

        const state = get()
        const removedIndex = state.sessions.findIndex((item) => item.id === id)
        if (removedIndex < 0) return get().activeSessionId

        const wasActive = state.activeSessionId === id
        set({
            pendingDeleteIds: [...state.pendingDeleteIds, id],
            error: null
        })

        const result = await sessionClient.remove(id)

        if (!result.ok) {
            const error = toSessionsError(result.error)
            set((current) => ({
                pendingDeleteIds: withoutId(current.pendingDeleteIds, id),
                error
            }))
            toast.error(error.message)
            return get().activeSessionId
        }

        const remaining = get().sessions.filter((item) => item.id !== id)
        const activeSessionId = wasActive
            ? nextActiveAfterRemoval(remaining, removedIndex)
            : get().activeSessionId

        set((current) => ({
            sessions: remaining,
            activeSessionId,
            pendingDeleteIds: withoutId(current.pendingDeleteIds, id)
        }))

        // D6: xóa session cuối cùng thì tạo session mới (áp dụng D2).
        if (remaining.length === 0) await get().createSession()

        return get().activeSessionId
    },

    applyChange: (event) => {
        switch (event.type) {
            case 'upserted': {
                set((state) => ({
                    sessions: sortSessionsByActivity(upsertSession(state.sessions, event.session))
                }))
                return
            }
            case 'removed': {
                set((state) => {
                    const removedIndex = state.sessions.findIndex((item) => item.id === event.id)
                    if (removedIndex < 0) return {}

                    const sessions = state.sessions.filter((item) => item.id !== event.id)
                    const activeSessionId =
                        state.activeSessionId === event.id
                            ? nextActiveAfterRemoval(sessions, removedIndex)
                            : state.activeSessionId

                    return { sessions, activeSessionId }
                })
                return
            }
            case 'reloaded': {
                void get().load()
                return
            }
            default:
                return
        }
    }
}))

/**
 * resetSessionsForTests
 *
 * Chức năng chính: đưa store về trạng thái ban đầu và xóa các guard in-flight.
 *
 * Chỉ dùng trong test.
 */
export function resetSessionsForTests(): void {
    loadPromise = null
    createPromise = null
    useSessionStore.setState({
        sessions: [],
        activeSessionId: null,
        phase: 'idle',
        error: null,
        isCreating: false,
        pendingRenameIds: [],
        pendingDeleteIds: []
    })
}

/** Chọn danh sách session. */
export const selectSessions = (state: SessionsState): SessionIndexEntry[] => state.sessions

/** Chọn id session đang mở. */
export const selectActiveSessionId = (state: SessionsState): string | null => state.activeSessionId

/** Chọn entry của session đang mở (dẫn xuất, không lưu riêng). */
export const selectActiveSession = (state: SessionsState): SessionIndexEntry | null =>
    state.sessions.find((item) => item.id === state.activeSessionId) ?? null
