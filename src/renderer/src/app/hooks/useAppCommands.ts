/**
 * Cầu nối lệnh menu/shortcut → action hiện có của app (F8, A6).
 *
 * BẤT BIẾN:
 * - Chỉ thực thi id trong allowlist; id lạ bị bỏ qua.
 * - Không chạy khi người dùng đang gõ IME (composition) hoặc đang mở hộp thoại (để không cướp phím
 *   Escape của dialog/rename).
 * - `chat.stop` chỉ chạy khi session đang mở thực sự có stream.
 * - Dùng lại đúng action của F5/F6; không nhân bản logic.
 */
import { useEffect, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { useChatStore } from '@/features/chat'
import { focusComposerSlot, useSessionStore } from '@/features/sessions'
import { isAppCommandId, type AppCommandId } from '@/shared/constants/appCommand.constants'

/** Kết quả thực thi một lệnh. */
export type AppCommandResult = 'executed' | 'ignored'

/** Phụ thuộc để thực thi lệnh (tách ra để test không cần store thật). */
export interface AppCommandDeps {
    /** Điều hướng route. */
    navigate: (path: string) => void
    /** Tạo session mới (F5). */
    createSession: () => Promise<unknown>
    /** Chọn session theo id (F5). */
    selectSession: (id: string) => void
    /** Dừng chat của session (F6). */
    stopChat: (sessionId: string) => Promise<unknown>
    /** Đưa focus vào ô soạn tin nhắn (F6). */
    focusComposer: () => void
    /** Danh sách id session theo thứ tự hiển thị. */
    listSessionIds: () => readonly string[]
    /** Session đang mở. */
    activeSessionId: () => string | null
    /** Session có stream đang chạy hay không. */
    isStreaming: (sessionId: string) => boolean
}

/**
 * executeAppCommand
 *
 * Chức năng chính: thực thi một lệnh theo id, chỉ dùng các dependency truyền vào.
 *
 * @param id Id lệnh.
 * @param deps Action của store/điều hướng.
 * @returns `executed` khi lệnh có tác dụng, `ignored` khi không áp dụng.
 *
 * @example
 * ```ts
 * executeAppCommand('session.new', deps)
 * ```
 */
export function executeAppCommand(id: AppCommandId, deps: AppCommandDeps): AppCommandResult {
    switch (id) {
        case 'session.new': {
            void deps.createSession().then(() => deps.focusComposer())
            return 'executed'
        }
        case 'settings.open': {
            deps.navigate('/settings')
            return 'executed'
        }
        case 'composer.focus': {
            deps.focusComposer()
            return 'executed'
        }
        case 'chat.stop': {
            const active = deps.activeSessionId()
            if (!active || !deps.isStreaming(active)) return 'ignored'
            void deps.stopChat(active)
            return 'executed'
        }
        case 'session.previous':
        case 'session.next': {
            const ids = deps.listSessionIds()
            const active = deps.activeSessionId()
            if (!active) return 'ignored'

            const index = ids.indexOf(active)
            if (index < 0) return 'ignored'

            const target = id === 'session.previous' ? index - 1 : index + 1
            if (target < 0 || target >= ids.length) return 'ignored'

            deps.selectSession(ids[target])
            return 'executed'
        }
        default:
            return 'ignored'
    }
}

/** `true` khi đang có hộp thoại modal của Radix mở. */
export function isModalOpen(): boolean {
    if (typeof document === 'undefined') return false
    return document.querySelector('[role="dialog"],[role="alertdialog"]') !== null
}

/**
 * useAppCommands
 *
 * Chức năng chính: đăng ký nhận lệnh từ Main và map sang action hiện có của F5/F6.
 *
 * Phải mount bên trong router (dùng `useNavigate`).
 *
 * @example
 * ```ts
 * useAppCommands()
 * ```
 */
export function useAppCommands(): void {
    const navigate = useNavigate()
    const composing = useRef(false)

    useEffect(() => {
        const onCompositionStart = (): void => {
            composing.current = true
        }
        const onCompositionEnd = (): void => {
            composing.current = false
        }

        window.addEventListener('compositionstart', onCompositionStart, true)
        window.addEventListener('compositionend', onCompositionEnd, true)

        const unsubscribe = window.api.commands.onCommand((event) => {
            if (composing.current) return
            if (isModalOpen()) return
            if (!isAppCommandId(event.id)) return

            executeAppCommand(event.id, {
                navigate,
                createSession: () => useSessionStore.getState().createSession(),
                selectSession: (id) => useSessionStore.getState().selectSession(id),
                stopChat: (sessionId) => useChatStore.getState().stop(sessionId),
                focusComposer: () => focusComposerSlot(),
                listSessionIds: () =>
                    useSessionStore.getState().sessions.map((session) => session.id),
                activeSessionId: () => useSessionStore.getState().activeSessionId,
                isStreaming: (sessionId) =>
                    useChatStore.getState().activeStreamBySession[sessionId] !== undefined
            })
        })

        return () => {
            unsubscribe()
            window.removeEventListener('compositionstart', onCompositionStart, true)
            window.removeEventListener('compositionend', onCompositionEnd, true)
        }
    }, [navigate])
}
