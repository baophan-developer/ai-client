import { useEffect } from 'react'
import type { AppError, Result } from '@/shared/types/result'
import {
    acquireAttachmentWorkspaceSync,
    releaseAttachmentWorkspaceSync,
    useChatStore,
    type ChatLoadStatus
} from '../store/chat.store'
import { useConversation } from './useConversation'
import { acquireChatSubscription, releaseChatSubscription } from '../services/chat.subscription'
import type { StoredMessage } from '@/shared/validators/session.schema'

/** Giá trị `useChat` trả về. */
export interface UseChatResult {
    /** Tin nhắn đã gộp buffer. */
    messages: StoredMessage[]
    /** Trạng thái tải tin nhắn. */
    status: ChatLoadStatus
    /** Lỗi tải (đã map). */
    error: AppError | null
    /** Session đang có luồng trả lời. */
    isStreaming: boolean
    /** Đang gửi tin nhắn. */
    isSubmitting: boolean
    /** Đang yêu cầu dừng. */
    isAborting: boolean
    /** Draft hiện tại của session. */
    draft: string
    /** Gửi tin nhắn. */
    submit: (text: string) => Promise<Result<void>>
    /** Dừng câu trả lời. */
    stop: () => Promise<Result<void>>
    /** Thử lại câu trả lời lỗi/đã dừng. */
    retry: () => Promise<Result<void>>
    /** Cập nhật draft. */
    setDraft: (text: string) => void
}

/**
 * useChatBootstrap
 *
 * Chức năng chính: duy trì subscription sự kiện chat trong vòng đời panel.
 *
 * StrictMode mount/unmount/mount: ref-count đưa về 0 rồi 1 nên không có listener trùng.
 */
export function useChatBootstrap(): void {
    useEffect(() => {
        acquireChatSubscription()
        acquireAttachmentWorkspaceSync()
        return () => {
            releaseAttachmentWorkspaceSync()
            releaseChatSubscription()
        }
    }, [])
}

/**
 * useChatSession
 *
 * Chức năng chính: tải tin nhắn của session mỗi khi session mở thay đổi.
 *
 * @param sessionId Session đang mở.
 */
export function useChatSession(sessionId: string | null): void {
    const loadSession = useChatStore((state) => state.loadSession)

    useEffect(() => {
        if (!sessionId) return
        void loadSession(sessionId)
    }, [sessionId, loadSession])
}

/**
 * useChat
 *
 * Chức năng chính: cung cấp dữ liệu và action của chat cho panel/composer.
 *
 * @param sessionId Session đang mở (hoặc `null`).
 * @returns Tin nhắn, trạng thái và action gửi/dừng/thử lại.
 *
 * @example
 * ```ts
 * const chat = useChat(activeSessionId)
 * await chat.submit('Xin chào')
 * ```
 */
export function useChat(sessionId: string | null): UseChatResult {
    const messages = useConversation(sessionId)
    const status = useChatStore((state) =>
        sessionId ? (state.loadStatusBySession[sessionId] ?? 'idle') : 'idle'
    )
    const error = useChatStore((state) =>
        sessionId ? (state.loadErrorBySession[sessionId] ?? null) : null
    )
    const isStreaming = useChatStore((state) =>
        sessionId ? state.activeStreamBySession[sessionId] !== undefined : false
    )
    const isSubmitting = useChatStore((state) =>
        sessionId ? state.submittingBySession[sessionId] === true : false
    )
    const isAborting = useChatStore((state) =>
        sessionId ? state.abortingBySession[sessionId] === true : false
    )
    const draft = useChatStore((state) =>
        sessionId ? (state.draftsBySession[sessionId] ?? '') : ''
    )

    const submit = useChatStore((state) => state.submit)
    const stop = useChatStore((state) => state.stop)
    const retry = useChatStore((state) => state.retry)
    const setDraft = useChatStore((state) => state.setDraft)

    return {
        messages,
        status,
        error,
        isStreaming,
        isSubmitting,
        isAborting,
        draft,
        submit: (text: string) =>
            sessionId ? submit(sessionId, text) : Promise.resolve({ ok: true, data: undefined }),
        stop: () => (sessionId ? stop(sessionId) : Promise.resolve({ ok: true, data: undefined })),
        retry: () =>
            sessionId ? retry(sessionId) : Promise.resolve({ ok: true, data: undefined }),
        setDraft: (text: string) => {
            if (sessionId) setDraft(sessionId, text)
        }
    }
}
