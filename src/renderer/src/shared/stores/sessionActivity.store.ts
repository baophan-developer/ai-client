import { create } from 'zustand'

/**
 * Trạng thái "session đang tạo câu trả lời" dùng chung giữa feature Chat (F6) và sidebar của
 * Sessions (F5).
 *
 * Đặt ở `shared/stores` để F5 không phải import nội bộ của F6 (giữ hướng phụ thuộc giữa feature).
 * Chat store là bên DUY NHẤT ghi vào đây.
 */
interface SessionActivityState {
    /** Tập id session đang có luồng trả lời chạy. */
    generatingSessionIds: Record<string, true>
    /** Ghi đè toàn bộ tập session đang tạo (dùng khi reconcile từ `chat:get-active`). */
    setGeneratingSessions: (sessionIds: readonly string[]) => void
    /** Bật/tắt cho một session. */
    setSessionGenerating: (sessionId: string, generating: boolean) => void
}

/**
 * useSessionActivityStore
 *
 * Chức năng chính: giữ tập session đang tạo câu trả lời để sidebar hiển thị chỉ báo.
 *
 * @example
 * ```ts
 * const isGenerating = useSessionActivityStore((state) => state.generatingSessionIds[id] === true)
 * ```
 */
export const useSessionActivityStore = create<SessionActivityState>((set) => ({
    generatingSessionIds: {},

    setGeneratingSessions: (sessionIds) => {
        const generatingSessionIds: Record<string, true> = {}
        for (const sessionId of sessionIds) generatingSessionIds[sessionId] = true
        set({ generatingSessionIds })
    },

    setSessionGenerating: (sessionId, generating) => {
        set((state) => {
            if (generating) {
                if (state.generatingSessionIds[sessionId]) return state
                return {
                    generatingSessionIds: { ...state.generatingSessionIds, [sessionId]: true }
                }
            }

            if (!state.generatingSessionIds[sessionId]) return state
            const next = { ...state.generatingSessionIds }
            delete next[sessionId]
            return { generatingSessionIds: next }
        })
    }
}))

/**
 * useSessionGenerating
 *
 * Chức năng chính: hook chọn nhanh "session này đang tạo câu trả lời hay không".
 *
 * @param sessionId Id session.
 * @returns `true` khi đang stream.
 */
export function useSessionGenerating(sessionId: string): boolean {
    return useSessionActivityStore((state) => state.generatingSessionIds[sessionId] === true)
}
