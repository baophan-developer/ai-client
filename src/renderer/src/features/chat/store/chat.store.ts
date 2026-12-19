import { create } from 'zustand'
import { toast } from 'sonner'
import { chatClient } from '@/infrastructure/ai/chat.client'
import { attachmentsClient } from '@/infrastructure/attachments/attachments.client'
import { workspaceClient } from '@/infrastructure/workspace/workspace.client'
import { useWorkspaceStore } from '@/features/workspace/store/workspace.store'
import { sessionClient } from '@/infrastructure/storage/session.client'
import { useSessionActivityStore } from '@/shared/stores/sessionActivity.store'
import type { AppError, AppErrorCode, Result } from '@/shared/types/result'
import type { ChatActiveStream, ChatStreamEvent } from '@/shared/types/chat'
import type { ChatUsage } from '@/shared/types/ai'
import type { AttachmentMeta, AttachmentRange } from '@/shared/types/attachments'
import type { StoredMessage, StoredSession } from '@/shared/validators/session.schema'
import { validateChatText } from '@/shared/utils/chatText'
import { MAX_CHAT_MESSAGE_LENGTH } from '@/shared/constants/chat.constants'
import {
    ATTACHMENT_LIMITS,
    ATTACHMENT_MESSAGES,
    attachmentErrorMessage
} from '@/shared/constants/attachments.constants'
import {
    CHAT_MESSAGES,
    CHAT_STORE_THROTTLE_MS,
    MAX_LOADED_SESSIONS,
    chatErrorMessage
} from '../chat.constants'

/**
 * Store chat của Renderer (F6).
 *
 * Trách nhiệm:
 * - Giữ tin nhắn đã tải của từng session, draft theo session (D14) và trạng thái tải.
 * - Giữ live buffer cho các tin nhắn đang stream (kể cả session không hiển thị) để chuyển session
 *   qua lại vẫn thấy nội dung mới nhất (D6).
 * - Áp sự kiện theo `seq`, bỏ qua trùng/lùi/không xác định; gộp cập nhật theo khung hình.
 * - Gửi/lưu ý người dùng thông qua trạng thái; không giữ key hay lỗi thô.
 */

/** Trạng thái tải tin nhắn của một session. */
export type ChatLoadStatus = 'idle' | 'loading' | 'ready' | 'error'

/** Buffer của một tin nhắn đang/đã stream. */
export interface ChatLiveBuffer {
    /** Session chứa tin nhắn. */
    sessionId: string
    /** Id tin nhắn trả lời. */
    messageId: string
    /** Id luồng của F3. */
    requestId: string
    /** Nội dung đã nhận. */
    content: string
    /** Phần suy luận đã nhận. */
    reasoning: string
    /** `seq` lớn nhất đã áp dụng. */
    lastSeq: number
    /** Trạng thái hiện tại. */
    status: 'streaming' | 'complete' | 'error' | 'interrupted'
    /** Lý do dừng từ API (khi xong). */
    finishReason?: string
    /** Thống kê token (khi xong). */
    usage?: ChatUsage
    /** Mã lỗi ổn định (khi lỗi). */
    errorCode?: string
}

/** State + action của chat store. */
export interface ChatState {
    /** Tin nhắn đã tải theo session. */
    messagesBySession: Record<string, StoredMessage[]>
    /** Trạng thái tải theo session. */
    loadStatusBySession: Record<string, ChatLoadStatus>
    /** Lỗi tải theo session (đã map). */
    loadErrorBySession: Record<string, AppError | null>
    /** Draft theo session (chỉ trong bộ nhớ). */
    draftsBySession: Record<string, string>
    /** Snapshot buffer đang stream (key `sessionId:messageId`). */
    liveBuffers: Record<string, ChatLiveBuffer>
    /** Luồng đang chạy theo session. */
    activeStreamBySession: Record<string, { requestId: string; messageId: string }>
    /** Đang gửi tin nhắn theo session. */
    submittingBySession: Record<string, boolean>
    /** Đang yêu cầu dừng theo session. */
    abortingBySession: Record<string, boolean>
    /** Cờ lịch sử bị cắt theo id tin nhắn trả lời. */
    historyTruncatedByMessage: Record<string, boolean>
    /** Metadata tệp đính kèm đang chờ theo session (không bao giờ chứa nội dung). */
    attachmentsBySession: Record<string, AttachmentMeta[]>
    /** Id tệp đính kèm đã hết hiệu lực (Main không còn giữ) theo session. */
    expiredAttachmentIdsBySession: Record<string, string[]>
    /** Tin nhắn trả lời có lỗi thử lại do thiếu snapshot tệp đính kèm (theo id tin nhắn). */
    snapshotUnavailableByMessage: Record<string, boolean>
    /** Token workspace gắn với các chip hiện tại (để phát hiện workspace đổi). */
    attachmentsWorkspaceToken: string | null
    /** Tải tin nhắn của session + đồng bộ các luồng đang chạy. */
    loadSession: (sessionId: string) => Promise<void>
    /** Gửi tin nhắn; dùng id tin nhắn do Main trả về. */
    submit: (sessionId: string, text: string) => Promise<Result<void>>
    /** Dừng câu trả lời của session. */
    stop: (sessionId: string) => Promise<Result<void>>
    /** Thử lại câu trả lời lỗi/đã dừng cuối cùng. */
    retry: (sessionId: string) => Promise<Result<void>>
    /** Cập nhật draft của session. */
    setDraft: (sessionId: string, text: string) => void
    /** Chuẩn bị + thêm một tệp/dải dòng vào draft của session. */
    attachFile: (
        sessionId: string,
        path: string,
        range?: AttachmentRange
    ) => Promise<Result<AttachmentMeta>>
    /** Bỏ một tệp đính kèm khỏi draft (gọi discard ở Main, idempotent). */
    removeAttachment: (sessionId: string, id: string) => Promise<Result<void>>
    /** Xóa danh sách chip của session (sau khi gửi thành công). */
    clearAttachments: (sessionId: string) => void
    /** Khôi phục văn bản + đính kèm lại các tệp của một tin nhắn (KHÔNG tự gửi). */
    reattachFromMessage: (
        sessionId: string,
        messageId: string
    ) => Promise<Result<{ restored: number; failed: number }>>
    /** Workspace đổi/đóng: gỡ chip và thông báo cho người dùng. */
    handleWorkspaceChanged: (workspace: { id: string; token: string } | null) => void
    /** Áp một sự kiện streaming từ Main. */
    applyEvent: (event: ChatStreamEvent) => void
}

/** Sinh khóa buffer. */
function bufferKey(sessionId: string, messageId: string): string {
    return `${sessionId}:${messageId}`
}

/** Chuyển lỗi `AppError` sang `Result` lỗi với câu chữ đã map. */
function failFromError(error: AppError): Result<never> {
    return {
        ok: false,
        error: {
            code: error.code,
            message: error.code === 'INVALID_INPUT' ? error.message : chatErrorMessage(error.code)
        }
    }
}

/** Chuyển lỗi sang `AppError` đã map. */
function mapError(code: AppErrorCode, fallback?: string): AppError {
    return { code, message: fallback ?? chatErrorMessage(code) }
}

/** Thay thế/cập nhật một tin nhắn theo id. */
function upsertMessage(
    messages: readonly StoredMessage[],
    message: StoredMessage
): StoredMessage[] {
    const index = messages.findIndex((item) => item.id === message.id)
    if (index < 0) return [...messages, message]

    const next = messages.slice()
    next[index] = message
    return next
}

/** Gộp buffer vào danh sách tin nhắn đã tải. */
function mergeBufferIntoMessages(
    messages: readonly StoredMessage[],
    buffer: ChatLiveBuffer
): StoredMessage[] {
    const index = messages.findIndex((item) => item.id === buffer.messageId)
    if (index < 0) return messages.slice()

    const current = messages[index]
    const next: StoredMessage = {
        ...current,
        content: buffer.content,
        reasoning: buffer.reasoning,
        status: buffer.status === 'streaming' ? 'streaming' : buffer.status
    }

    if (buffer.finishReason !== undefined) next.finishReason = buffer.finishReason
    if (buffer.usage !== undefined) next.usage = buffer.usage
    if (buffer.errorCode !== undefined) next.error = { code: buffer.errorCode }

    const result = messages.slice()
    result[index] = next
    return result
}

/** Buffer đang nằm ngoài state (nguồn sự thật), state chỉ giữ snapshot. */
const liveBuffers = new Map<string, ChatLiveBuffer>()
let flushTimer: ReturnType<typeof setTimeout> | null = null
const loadPromises = new Map<string, Promise<void>>()
/** Thứ tự session đã tải, dùng để giới hạn bộ nhớ. */
let loadedOrder: string[] = []
/** Subscription workspace dùng chung để gỡ chip khi workspace đổi/đóng. */
let attachmentWorkspaceUnsubscribe: (() => void) | null = null
let attachmentWorkspaceSubscribers = 0

/**
 * acquireAttachmentWorkspaceSync
 *
 * Chức năng chính: đăng ký (ref-count) nhận `workspace:changed` để gỡ chip + toast.
 */
export function acquireAttachmentWorkspaceSync(): void {
    attachmentWorkspaceSubscribers += 1
    if (attachmentWorkspaceUnsubscribe) return
    attachmentWorkspaceUnsubscribe = workspaceClient.onChanged((event) => {
        useChatStore.getState().handleWorkspaceChanged(event.workspace)
    })
}

/** Giảm ref-count subscription workspace. */
export function releaseAttachmentWorkspaceSync(): void {
    attachmentWorkspaceSubscribers = Math.max(0, attachmentWorkspaceSubscribers - 1)
    if (attachmentWorkspaceSubscribers === 0 && attachmentWorkspaceUnsubscribe) {
        attachmentWorkspaceUnsubscribe()
        attachmentWorkspaceUnsubscribe = null
    }
}

/** Cập nhật buffer trong state ngay lập tức. */
function flushBuffersNow(): void {
    if (flushTimer !== null) {
        clearTimeout(flushTimer)
        flushTimer = null
    }

    useChatStore.setState({ liveBuffers: Object.fromEntries(liveBuffers) })
}

/** Gộp cập nhật buffer tối đa một lần mỗi `CHAT_STORE_THROTTLE_MS`. */
function scheduleBufferFlush(): void {
    if (flushTimer !== null) return

    flushTimer = setTimeout(() => {
        flushTimer = null
        useChatStore.setState({ liveBuffers: Object.fromEntries(liveBuffers) })
    }, CHAT_STORE_THROTTLE_MS)
}

/** Đánh dấu session đang tạo câu trả lời trong activity store dùng chung với sidebar. */
function setGenerating(sessionId: string, generating: boolean): void {
    useSessionActivityStore.getState().setSessionGenerating(sessionId, generating)
}

/** Thêm một session vào cuối danh sách đã tải và dọn session cũ nhất nếu vượt trần. */
function touchLoadedSession(sessionId: string): void {
    loadedOrder = [sessionId, ...loadedOrder.filter((id) => id !== sessionId)]
    if (loadedOrder.length <= MAX_LOADED_SESSIONS) return

    const evicted = loadedOrder.slice(MAX_LOADED_SESSIONS)
    loadedOrder = loadedOrder.slice(0, MAX_LOADED_SESSIONS)

    useChatStore.setState((state) => {
        const messagesBySession = { ...state.messagesBySession }
        const loadStatusBySession = { ...state.loadStatusBySession }
        const loadErrorBySession = { ...state.loadErrorBySession }

        for (const id of evicted) {
            delete messagesBySession[id]
            delete loadStatusBySession[id]
            delete loadErrorBySession[id]
        }

        return { messagesBySession, loadStatusBySession, loadErrorBySession }
    })
}

/** Tìm buffer của một tin nhắn. */
function bufferFor(sessionId: string, messageId: string): ChatLiveBuffer | undefined {
    return liveBuffers.get(bufferKey(sessionId, messageId))
}

/** Đánh dấu tin nhắn trả lời cuối cùng của session là thiếu snapshot tệp đính kèm. */
function snapshotUnavailableForLastAssistant(
    state: ChatState,
    sessionId: string
): Record<string, boolean> {
    const messages = state.messagesBySession[sessionId] ?? []
    for (let index = messages.length - 1; index >= 0; index -= 1) {
        const message = messages[index]
        if (message && message.role === 'assistant') return { [message.id]: true }
    }
    return {}
}

/** Ghi state từ một buffer vừa kết thúc, rồi dọn buffer. */
function applyTerminalBuffer(buffer: ChatLiveBuffer): void {
    const state = useChatStore.getState()
    const messages = state.messagesBySession[buffer.sessionId]

    if (messages) {
        const exists = messages.some((message) => message.id === buffer.messageId)
        if (exists) {
            useChatStore.setState((current) => ({
                messagesBySession: {
                    ...current.messagesBySession,
                    [buffer.sessionId]: mergeBufferIntoMessages(
                        current.messagesBySession[buffer.sessionId] ?? [],
                        buffer
                    )
                }
            }))
            liveBuffers.delete(bufferKey(buffer.sessionId, buffer.messageId))
        }
        // Nếu chưa có tin nhắn (submit chưa trả về), giữ buffer để `submit` gộp sau.
    } else {
        // Session không hiển thị: bỏ buffer; dữ liệu cuối đã được Main lưu trước khi phát terminal.
        liveBuffers.delete(bufferKey(buffer.sessionId, buffer.messageId))
    }

    setGenerating(buffer.sessionId, false)
    useChatStore.setState((current) => {
        const active = current.activeStreamBySession[buffer.sessionId]
        if (!active || active.messageId !== buffer.messageId) return {}

        const next = { ...current.activeStreamBySession }
        delete next[buffer.sessionId]
        return { activeStreamBySession: next }
    })

    flushBuffersNow()
}

/** Tạo/ghi buffer từ ảnh chụp `chat:get-active`. */
function seedBuffer(stream: ChatActiveStream): void {
    const key = bufferKey(stream.sessionId, stream.messageId)
    const existing = liveBuffers.get(key)
    if (existing && existing.lastSeq >= stream.lastSeq) return

    liveBuffers.set(key, {
        sessionId: stream.sessionId,
        messageId: stream.messageId,
        requestId: stream.requestId,
        content: stream.content,
        reasoning: stream.reasoning,
        lastSeq: stream.lastSeq,
        status: 'streaming'
    })
    scheduleBufferFlush()
}

/**
 * useChatStore
 *
 * Chức năng chính: state chat của Renderer cùng các action gửi/dừng/thử lại/tải.
 *
 * @example
 * ```ts
 * const messages = useChatStore((state) => state.messagesBySession[id])
 * ```
 */
export const useChatStore = create<ChatState>((set, get) => ({
    messagesBySession: {},
    loadStatusBySession: {},
    loadErrorBySession: {},
    draftsBySession: {},
    liveBuffers: {},
    activeStreamBySession: {},
    submittingBySession: {},
    abortingBySession: {},
    historyTruncatedByMessage: {},
    attachmentsBySession: {},
    expiredAttachmentIdsBySession: {},
    snapshotUnavailableByMessage: {},
    attachmentsWorkspaceToken: null,

    loadSession: async (sessionId) => {
        const existing = loadPromises.get(sessionId)
        if (existing) return existing

        const promise = (async () => {
            set((state) => ({
                loadStatusBySession: { ...state.loadStatusBySession, [sessionId]: 'loading' },
                loadErrorBySession: { ...state.loadErrorBySession, [sessionId]: null }
            }))

            const result = await sessionClient.get(sessionId)
            if (!result.ok) {
                const error = mapError(result.error.code, result.error.message)
                set((state) => ({
                    loadStatusBySession: { ...state.loadStatusBySession, [sessionId]: 'error' },
                    loadErrorBySession: { ...state.loadErrorBySession, [sessionId]: error }
                }))
                return
            }

            const session: StoredSession = result.data.session
            set((state) => {
                const messages = session.messages.map((message) => ({ ...message }))
                // Gộp buffer đang stream (nếu có) để lần tải này không làm mất chữ đã nhận.
                let merged = messages
                for (const [key, buffer] of liveBuffers) {
                    if (buffer.sessionId !== sessionId) continue
                    merged = mergeBufferIntoMessages(merged, buffer)
                    if (buffer.status !== 'streaming') liveBuffers.delete(key)
                }
                return {
                    messagesBySession: { ...state.messagesBySession, [sessionId]: merged },
                    loadStatusBySession: { ...state.loadStatusBySession, [sessionId]: 'ready' }
                }
            })
            touchLoadedSession(sessionId)

            const activeResult = await chatClient.getActive()
            if (!activeResult.ok) return

            const streams = activeResult.data.streams
            useSessionActivityStore
                .getState()
                .setGeneratingSessions(streams.map((stream) => stream.sessionId))

            const activeStreamBySession: Record<string, { requestId: string; messageId: string }> =
                {}
            for (const stream of streams) {
                seedBuffer(stream)
                activeStreamBySession[stream.sessionId] = {
                    requestId: stream.requestId,
                    messageId: stream.messageId
                }
            }
            set({ activeStreamBySession })
            flushBuffersNow()
        })()

        loadPromises.set(sessionId, promise)
        try {
            await promise
        } finally {
            loadPromises.delete(sessionId)
        }
    },

    submit: async (sessionId, text) => {
        if (get().submittingBySession[sessionId]) {
            return { ok: false, error: mapError('SESSION_BUSY') }
        }
        if (get().activeStreamBySession[sessionId]) {
            return { ok: false, error: mapError('SESSION_BUSY') }
        }

        const validation = validateChatText(text)
        if (!validation.ok) {
            return {
                ok: false,
                error: mapError(
                    'INVALID_INPUT',
                    validation.reason === 'EMPTY'
                        ? CHAT_MESSAGES.emptyInput
                        : CHAT_MESSAGES.tooLong(MAX_CHAT_MESSAGE_LENGTH)
                )
            }
        }

        set((state) => ({
            submittingBySession: { ...state.submittingBySession, [sessionId]: true }
        }))

        const pendingAttachments = get().attachmentsBySession[sessionId] ?? []
        const attachmentIds = pendingAttachments.map((attachment) => attachment.id)

        const result = await chatClient.submit(
            sessionId,
            validation.value,
            attachmentIds.length > 0 ? attachmentIds : undefined
        )

        if (!result.ok) {
            set((state) => ({
                submittingBySession: { ...state.submittingBySession, [sessionId]: false },
                ...(result.error.code === 'ATTACHMENT_NOT_FOUND' && attachmentIds.length > 0
                    ? {
                          expiredAttachmentIdsBySession: {
                              ...state.expiredAttachmentIdsBySession,
                              [sessionId]: Array.from(
                                  new Set([
                                      ...(state.expiredAttachmentIdsBySession[sessionId] ?? []),
                                      ...attachmentIds
                                  ])
                              )
                          }
                      }
                    : {})
            }))
            // Main có thể đã lưu user + câu trả lời lỗi (F3 từ chối sau khi lưu). Tải lại để UI
            // khớp dữ liệu thật thay vì chỉ hiện toast. CONSENT_DECLINED không lưu gì nên giữ
            // nguyên draft + chip và không cần tải lại.
            if (result.error.code !== 'CONSENT_DECLINED') void get().loadSession(sessionId)
            return failFromError(result.error)
        }

        const data = result.data
        const key = bufferKey(sessionId, data.assistantMessage.id)
        if (!liveBuffers.has(key)) {
            liveBuffers.set(key, {
                sessionId,
                messageId: data.assistantMessage.id,
                requestId: data.requestId,
                content: '',
                reasoning: '',
                lastSeq: -1,
                status: 'streaming'
            })
        }

        const live = bufferFor(sessionId, data.assistantMessage.id)
        const isStillStreaming = live === undefined || live.status === 'streaming'

        set((state) => {
            const current = state.messagesBySession[sessionId] ?? []
            const withUser = upsertMessage(current, data.userMessage)
            const withAssistant = upsertMessage(withUser, data.assistantMessage)
            const merged = live ? mergeBufferIntoMessages(withAssistant, live) : withAssistant

            const activeStreamBySession = { ...state.activeStreamBySession }
            if (isStillStreaming) {
                activeStreamBySession[sessionId] = {
                    requestId: data.requestId,
                    messageId: data.assistantMessage.id
                }
            } else {
                delete activeStreamBySession[sessionId]
            }

            return {
                messagesBySession: { ...state.messagesBySession, [sessionId]: merged },
                submittingBySession: { ...state.submittingBySession, [sessionId]: false },
                activeStreamBySession,
                historyTruncatedByMessage: {
                    ...state.historyTruncatedByMessage,
                    [data.assistantMessage.id]: data.historyTruncated
                },
                draftsBySession: { ...state.draftsBySession, [sessionId]: '' },
                // Main đã tiêu thụ pending → chip của lượt này được xóa sau khi gửi thành công.
                attachmentsBySession: { ...state.attachmentsBySession, [sessionId]: [] },
                expiredAttachmentIdsBySession: {
                    ...state.expiredAttachmentIdsBySession,
                    [sessionId]: []
                }
            }
        })

        if (!isStillStreaming) {
            liveBuffers.delete(key)
        } else {
            setGenerating(sessionId, true)
        }

        flushBuffersNow()
        return { ok: true, data: undefined }
    },

    stop: async (sessionId) => {
        if (get().abortingBySession[sessionId]) return { ok: true, data: undefined }
        if (!get().activeStreamBySession[sessionId]) return { ok: true, data: undefined }

        set((state) => ({
            abortingBySession: { ...state.abortingBySession, [sessionId]: true }
        }))

        const result = await chatClient.abort(sessionId)

        set((state) => ({
            abortingBySession: { ...state.abortingBySession, [sessionId]: false }
        }))

        if (!result.ok) return failFromError(result.error)
        return { ok: true, data: undefined }
    },

    retry: async (sessionId) => {
        if (get().submittingBySession[sessionId]) {
            return { ok: false, error: mapError('SESSION_BUSY') }
        }
        if (get().activeStreamBySession[sessionId]) {
            return { ok: false, error: mapError('SESSION_BUSY') }
        }

        set((state) => ({
            submittingBySession: { ...state.submittingBySession, [sessionId]: true }
        }))

        const result = await chatClient.retry(sessionId)

        if (!result.ok) {
            set((state) => ({
                submittingBySession: { ...state.submittingBySession, [sessionId]: false },
                ...(result.error.code === 'ATTACHMENT_SNAPSHOT_UNAVAILABLE'
                    ? {
                          snapshotUnavailableByMessage: {
                              ...state.snapshotUnavailableByMessage,
                              ...snapshotUnavailableForLastAssistant(state, sessionId)
                          }
                      }
                    : {})
            }))
            void get().loadSession(sessionId)
            return failFromError(result.error)
        }

        const data = result.data
        const key = bufferKey(sessionId, data.assistantMessage.id)
        liveBuffers.set(key, {
            sessionId,
            messageId: data.assistantMessage.id,
            requestId: data.requestId,
            content: '',
            reasoning: '',
            lastSeq: -1,
            status: 'streaming'
        })

        set((state) => {
            const current = state.messagesBySession[sessionId] ?? []
            return {
                messagesBySession: {
                    ...state.messagesBySession,
                    [sessionId]: upsertMessage(current, data.assistantMessage)
                },
                submittingBySession: { ...state.submittingBySession, [sessionId]: false },
                activeStreamBySession: {
                    ...state.activeStreamBySession,
                    [sessionId]: { requestId: data.requestId, messageId: data.assistantMessage.id }
                },
                historyTruncatedByMessage: {
                    ...state.historyTruncatedByMessage,
                    [data.assistantMessage.id]: data.historyTruncated
                },
                snapshotUnavailableByMessage: {
                    ...state.snapshotUnavailableByMessage,
                    [data.assistantMessage.id]: false
                }
            }
        })

        setGenerating(sessionId, true)
        flushBuffersNow()
        return { ok: true, data: undefined }
    },

    setDraft: (sessionId, text) => {
        set((state) => ({
            draftsBySession: { ...state.draftsBySession, [sessionId]: text }
        }))
    },

    attachFile: async (sessionId, path, range) => {
        const workspace = useWorkspaceStore.getState().workspace
        if (!workspace) {
            return {
                ok: false,
                error: {
                    code: 'WORKSPACE_NOT_SELECTED',
                    message: attachmentErrorMessage('WORKSPACE_NOT_SELECTED')
                }
            }
        }
        if (
            (get().attachmentsBySession[sessionId] ?? []).length >=
            ATTACHMENT_LIMITS.maxAttachmentsPerMessage
        ) {
            return {
                ok: false,
                error: {
                    code: 'ATTACHMENT_LIMIT_REACHED',
                    message: ATTACHMENT_MESSAGES.limitReached
                }
            }
        }

        const result = await attachmentsClient.prepare({
            token: workspace.token,
            path,
            range: range ?? null
        })
        if (!result.ok) {
            return {
                ok: false,
                error: {
                    code: result.error.code,
                    message:
                        result.error.code === 'INVALID_INPUT'
                            ? result.error.message
                            : chatErrorMessage(result.error.code)
                }
            }
        }

        const currentWorkspace = useWorkspaceStore.getState().workspace
        if (!currentWorkspace || currentWorkspace.token !== workspace.token) {
            void attachmentsClient.discard(result.data.attachment.id)
            return {
                ok: false,
                error: {
                    code: 'WORKSPACE_CHANGED',
                    message: attachmentErrorMessage('WORKSPACE_CHANGED')
                }
            }
        }

        const meta = result.data.attachment
        const existing = get().attachmentsBySession[sessionId] ?? []
        if (existing.length >= ATTACHMENT_LIMITS.maxAttachmentsPerMessage) {
            void attachmentsClient.discard(meta.id)
            return {
                ok: false,
                error: {
                    code: 'ATTACHMENT_LIMIT_REACHED',
                    message: ATTACHMENT_MESSAGES.limitReached
                }
            }
        }
        if (existing.some((item) => item.id === meta.id)) return { ok: true, data: meta }

        set((state) => ({
            attachmentsBySession: {
                ...state.attachmentsBySession,
                [sessionId]: [...(state.attachmentsBySession[sessionId] ?? []), meta]
            },
            attachmentsWorkspaceToken: workspace.token
        }))
        return { ok: true, data: meta }
    },

    removeAttachment: async (sessionId, id) => {
        set((state) => ({
            attachmentsBySession: {
                ...state.attachmentsBySession,
                [sessionId]: (state.attachmentsBySession[sessionId] ?? []).filter(
                    (item) => item.id !== id
                )
            },
            expiredAttachmentIdsBySession: {
                ...state.expiredAttachmentIdsBySession,
                [sessionId]: (state.expiredAttachmentIdsBySession[sessionId] ?? []).filter(
                    (expiredId) => expiredId !== id
                )
            }
        }))
        const result = await attachmentsClient.discard(id)
        if (!result.ok) return failFromError(result.error)
        return { ok: true, data: undefined }
    },

    clearAttachments: (sessionId) => {
        set((state) => ({
            attachmentsBySession: { ...state.attachmentsBySession, [sessionId]: [] },
            expiredAttachmentIdsBySession: {
                ...state.expiredAttachmentIdsBySession,
                [sessionId]: []
            }
        }))
    },

    reattachFromMessage: async (sessionId, messageId) => {
        const state = get()
        const message = (state.messagesBySession[sessionId] ?? []).find(
            (item) => item.id === messageId
        )
        const stored = message?.attachments ?? []
        if (!message || stored.length === 0) return { ok: true, data: { restored: 0, failed: 0 } }

        set((current) => ({
            draftsBySession: { ...current.draftsBySession, [sessionId]: message.content }
        }))

        const workspace = useWorkspaceStore.getState().workspace
        if (!workspace) {
            return {
                ok: false,
                error: {
                    code: 'WORKSPACE_NOT_SELECTED',
                    message: attachmentErrorMessage('WORKSPACE_NOT_SELECTED')
                }
            }
        }

        // Thay các chip hiện có bằng các tệp của tin nhắn được chọn (discard chip cũ best-effort).
        for (const old of get().attachmentsBySession[sessionId] ?? []) {
            void attachmentsClient.discard(old.id)
        }
        set((current) => ({
            attachmentsBySession: { ...current.attachmentsBySession, [sessionId]: [] },
            expiredAttachmentIdsBySession: {
                ...current.expiredAttachmentIdsBySession,
                [sessionId]: []
            },
            attachmentsWorkspaceToken: workspace.token
        }))

        let restored = 0
        let failed = 0
        for (const attachment of stored) {
            if (attachment.workspaceId !== workspace.id) {
                failed += 1
                continue
            }
            if (
                (get().attachmentsBySession[sessionId] ?? []).length >=
                ATTACHMENT_LIMITS.maxAttachmentsPerMessage
            ) {
                failed += 1
                continue
            }
            const result = await attachmentsClient.prepare({
                token: workspace.token,
                path: attachment.path,
                range: attachment.range
            })
            if (!result.ok) {
                failed += 1
                continue
            }
            const meta = result.data.attachment
            restored += 1
            set((current) => ({
                attachmentsBySession: {
                    ...current.attachmentsBySession,
                    [sessionId]: [...(current.attachmentsBySession[sessionId] ?? []), meta]
                }
            }))
        }

        return { ok: true, data: { restored, failed } }
    },

    handleWorkspaceChanged: (workspace) => {
        const state = get()
        const nextToken = workspace?.token ?? null
        if (state.attachmentsWorkspaceToken === nextToken) return

        const hadAttachments = Object.values(state.attachmentsBySession).some(
            (list) => list.length > 0
        )
        set({
            attachmentsBySession: {},
            expiredAttachmentIdsBySession: {},
            snapshotUnavailableByMessage: {},
            attachmentsWorkspaceToken: nextToken
        })
        if (hadAttachments) toast.info(ATTACHMENT_MESSAGES.workspaceChangedToast)
    },

    applyEvent: (event) => {
        const key = bufferKey(event.sessionId, event.messageId)
        const existing = liveBuffers.get(key)

        if (existing && event.seq <= existing.lastSeq) return

        const buffer: ChatLiveBuffer =
            existing ??
            ({
                sessionId: event.sessionId,
                messageId: event.messageId,
                requestId: event.requestId,
                content: '',
                reasoning: '',
                lastSeq: -1,
                status: 'streaming'
            } satisfies ChatLiveBuffer)

        if (!buffer.requestId) buffer.requestId = event.requestId
        buffer.lastSeq = event.seq

        switch (event.type) {
            case 'started':
                break
            case 'delta':
                if (event.reasoning) buffer.reasoning += event.reasoning
                if (event.content) buffer.content += event.content
                break
            case 'done':
                buffer.status = 'complete'
                buffer.finishReason = event.finishReason
                buffer.usage = event.usage
                break
            case 'error':
                buffer.status = 'error'
                buffer.errorCode = event.error.code
                break
            case 'aborted':
                buffer.status = 'interrupted'
                break
        }

        liveBuffers.set(key, buffer)

        if (buffer.status !== 'streaming') {
            applyTerminalBuffer(buffer)
            return
        }

        setGenerating(buffer.sessionId, true)
        set((state) => {
            const active = state.activeStreamBySession[buffer.sessionId]
            if (active && active.messageId === buffer.messageId) return {}

            return {
                activeStreamBySession: {
                    ...state.activeStreamBySession,
                    [buffer.sessionId]: {
                        requestId: buffer.requestId,
                        messageId: buffer.messageId
                    }
                }
            }
        })
        scheduleBufferFlush()
    }
}))

/**
 * resetChatForTests
 *
 * Chức năng chính: xóa buffer/timer/state và activity để test độc lập. Chỉ dùng trong test.
 */
export function resetChatForTests(): void {
    if (flushTimer !== null) {
        clearTimeout(flushTimer)
        flushTimer = null
    }
    liveBuffers.clear()
    loadPromises.clear()
    loadedOrder = []
    attachmentWorkspaceSubscribers = 0
    attachmentWorkspaceUnsubscribe?.()
    attachmentWorkspaceUnsubscribe = null

    useSessionActivityStore.getState().setGeneratingSessions([])

    useChatStore.setState({
        messagesBySession: {},
        loadStatusBySession: {},
        loadErrorBySession: {},
        draftsBySession: {},
        liveBuffers: {},
        activeStreamBySession: {},
        submittingBySession: {},
        abortingBySession: {},
        historyTruncatedByMessage: {},
        attachmentsBySession: {},
        expiredAttachmentIdsBySession: {},
        snapshotUnavailableByMessage: {},
        attachmentsWorkspaceToken: null
    })
}

/** Chờ flush throttled (dùng trong test). */
export async function flushChatUpdatesForTests(): Promise<void> {
    if (flushTimer !== null) {
        clearTimeout(flushTimer)
        flushTimer = null
        useChatStore.setState({ liveBuffers: Object.fromEntries(liveBuffers) })
    }
    await Promise.resolve()
}
