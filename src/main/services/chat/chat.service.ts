import { randomUUID } from 'node:crypto'
import {
    MAX_CHAT_MESSAGE_LENGTH,
    MAX_CHAT_SNAPSHOT_LENGTH,
    MAX_CHAT_TOTAL_LENGTH
} from '../../../renderer/src/shared/constants/chat.constants'
import { STORAGE_LIMITS } from '../../../renderer/src/shared/constants/storage.constants'
import {
    ATTACHMENT_ERROR_MESSAGES,
    ATTACHMENT_LIMITS
} from '../../../renderer/src/shared/constants/attachments.constants'
import type { AppErrorCode, Result } from '../../../renderer/src/shared/types/result'
import type {
    ChatAbortData,
    ChatActiveStream,
    ChatGetActiveData,
    ChatRetryData,
    ChatStreamEvent,
    ChatSubmitData
} from '../../../renderer/src/shared/types/chat'
import type { StreamEvent, StreamTerminalEvent } from '../../../renderer/src/shared/types/stream'
import type { ChatSendRequest } from '../../../renderer/src/shared/validators/chat.schema'
import { chatSendRequestSchema } from '../../../renderer/src/shared/validators/chat.schema'
import type {
    MessagePatch,
    StoredMessage,
    StoredSession
} from '../../../renderer/src/shared/validators/session.schema'
import type { PreferencesData } from '../../../renderer/src/shared/validators/preferences.schema'
import type { CredentialStatus } from '../../../renderer/src/shared/types/credential'
import { fail, ok } from '../../../renderer/src/shared/utils/result'
import { validateChatText } from '../../../renderer/src/shared/utils/chatText'
import type { StreamTarget } from '../ai/stream.manager'
import {
    INVALID_INPUT_MESSAGE as AI_INVALID_INPUT_MESSAGE,
    TOO_MANY_STREAMS_MESSAGE
} from '../ai/ai.constants'
import {
    NOT_CONFIGURED_MESSAGE,
    SECURE_STORAGE_UNAVAILABLE_MESSAGE
} from '../security/credential.constants'
import { createKeyedLock } from '../storage/keyed-lock'
import { STORAGE_READ_FAILED_MESSAGE } from '../storage/storage.constants'
import { createLogger, type Logger } from '../logger/logger.service'
import {
    CHAT_ABORT_TIMEOUT_MS,
    CHAT_EMPTY_TEXT_MESSAGE,
    CHAT_HISTORY_TOO_LONG_MESSAGE,
    CHAT_MESSAGE_LIMIT_MESSAGE,
    CHAT_READ_ONLY_MESSAGE,
    CHAT_SESSION_NOT_FOUND_MESSAGE,
    CHAT_SHUTDOWN_TIMEOUT_MS,
    CHAT_TEXT_TOO_LONG_MESSAGE,
    CHAT_UNEXPECTED_ERROR_MESSAGE,
    CHAT_WRITE_FAILED_MESSAGE,
    NOTHING_TO_RETRY_MESSAGE,
    SESSION_BUSY_MESSAGE
} from './chat.constants'
import { buildRetryHistory, buildSubmitHistory, type HistoryBuildResult } from './history'
import type { AttachmentSubmission, ChatAttachmentsPort } from '../attachments/attachment.service'

/**
 * Orchestrator chat của Main (F6).
 *
 * Main sở hữu TOÀN BỘ luồng: validate, kiểm tra điều kiện, dựng lịch sử từ dữ liệu đã lưu, lưu tin
 * nhắn, mở stream qua F3, cộng dồn văn bản, ghi trạng thái cuối. Renderer chỉ gửi `{ sessionId,
 * text }` và nhận sự kiện; không bao giờ gửi role/lịch sử/settings/key.
 *
 * Service phụ thuộc interface (không Axios, không Electron) nên test được bằng fake.
 */

/** Đích nhận sự kiện của một cửa sổ (do tầng IPC dựng từ `webContents`). */
export interface ChatTarget {
    /** `webContents.id` của cửa sổ khởi tạo. */
    readonly id: number
    /** Cửa sổ còn sống hay không. */
    isDestroyed(): boolean
    /** Gửi một sự kiện chat tới cửa sổ này; không bao giờ ném lỗi. */
    send(event: ChatStreamEvent): void
    /**
     * Đăng ký nhận tin khi cửa sổ không còn dùng được (đóng, crash, điều hướng).
     *
     * @returns Hàm gỡ đăng ký.
     */
    onGone(listener: () => void): () => void
}

/** Phần của F3 stream manager mà orchestrator cần. */
export interface ChatStreamRunner {
    /** Có thể mở thêm luồng cho cửa sổ này không (kiểm tra TRƯỚC khi ghi dữ liệu). */
    canStart(targetId: number): boolean
    /** Mở luồng; trả `requestId` ngay. */
    start(input: { request: ChatSendRequest; target: StreamTarget }): Result<{ requestId: string }>
    /** Hủy một luồng (idempotent). */
    abort(input: { requestId: string; requesterId: number }): void
}

/** Phụ thuộc của orchestrator. */
export interface ChatServiceDeps {
    /** Repository chat của F4 (chỉ các thao tác F6 cần). */
    repository: {
        getSession(id: string): Promise<Result<StoredSession | null>>
        appendMessage(sessionId: string, message: StoredMessage): Promise<Result<void>>
        updateMessage(
            sessionId: string,
            messageId: string,
            patch: MessagePatch
        ): Promise<Result<StoredMessage>>
    }
    /** Service session của F5 (auto-title). */
    sessions: {
        maybeAutoTitle(sessionId: string, text: string): Promise<Result<unknown>>
    }
    /** Preferences của Main (generation settings). */
    preferences: { get(): PreferencesData }
    /** Credential service của F1 (chỉ trạng thái, không bao giờ đọc key). */
    credentials: { getStatus(): Promise<CredentialStatus> }
    /** Kho có đang chỉ đọc (file phiên bản mới hơn) không. */
    isStorageReadOnly(): boolean
    /** Kho có đang ghi được không (writeHealthy). */
    isStorageWritable(): boolean
    /** Stream manager của F3. */
    manager: ChatStreamRunner
    /** Sinh id tin nhắn; mặc định `randomUUID`. */
    createId?: () => string
    /** Đồng hồ (ms); mặc định `Date.now`. */
    now?: () => number
    /** Chờ tối đa một luồng kết thúc sau khi hủy (ms). */
    abortTimeoutMs?: number
    /** Chờ tối đa khi thoát app để hủy mọi luồng (ms). */
    shutdownTimeoutMs?: number
    /** Logger; chỉ id/code/size. */
    logger?: Logger
    /** Cổng tệp đính kèm (F10); vắng = chat văn bản thuần như trước. */
    attachments?: ChatAttachmentsPort
}

/** Hợp đồng orchestrator. */
export interface ChatService {
    /** Gửi một tin nhắn mới và bắt đầu stream. */
    submit(input: {
        sessionId: string
        text: string
        target: ChatTarget
        /** Id tệp đính kèm đã chuẩn bị trong Main (F10). */
        attachmentIds?: string[]
    }): Promise<Result<ChatSubmitData>>
    /** Hủy luồng của session (idempotent). */
    abort(sessionId: string): Promise<Result<ChatAbortData>>
    /** Thử lại câu trả lời lỗi/đã dừng cuối cùng. */
    retry(input: { sessionId: string; target: ChatTarget }): Promise<Result<ChatRetryData>>
    /** Ảnh chụp các luồng đang chạy (cho Renderer tải lại). */
    getActive(): ChatGetActiveData
    /** Dừng luồng của session và chờ nó kết thúc (hook xóa session của F5). */
    abortSessionAndWait(sessionId: string): Promise<void>
    /** Hủy toàn bộ luồng, ghi `interrupted`, dùng khi thoát app. */
    shutdown(): Promise<void>
    /** Số luồng đang chạy (chẩn đoán/test rò rỉ). */
    activeCount(): number
}

/** Một luồng đang chạy. */
interface ActiveEntry {
    sessionId: string
    messageId: string
    requestId: string
    targetId: number
    target: ChatTarget
    content: string
    reasoning: string
    lastSeq: number
    finalized: boolean
    persistScheduled: boolean
    writeChain: Promise<void>
    terminal: Promise<void>
    resolveTerminal: () => void
}

/** Tạo deferred đơn giản cho "một lần kết thúc". */
function createDeferred(): { promise: Promise<void>; resolve: () => void } {
    let resolve: () => void = () => undefined
    const promise = new Promise<void>((innerResolve) => {
        resolve = innerResolve
    })
    return { promise, resolve }
}

/** Chờ một khoảng thời gian, timer không giữ tiến trình sống. */
function delay(milliseconds: number): Promise<void> {
    return new Promise<void>((resolve) => {
        const timer = setTimeout(resolve, milliseconds)
        const candidate = timer as unknown as { unref?: () => void }
        if (typeof candidate.unref === 'function') candidate.unref()
    })
}

/** Map mã lỗi sang `Result` lỗi với message tiếng Việt an toàn. */
function failure(code: AppErrorCode, message: string): Result<never> {
    return fail(code, message)
}

/** Map tin nhắn lỗi theo mã, dùng khi không có message đặc thù. */
function messageForCode(code: AppErrorCode): string {
    switch (code) {
        case 'NOT_CONFIGURED':
            return NOT_CONFIGURED_MESSAGE
        case 'SECURE_STORAGE_UNAVAILABLE':
            return SECURE_STORAGE_UNAVAILABLE_MESSAGE
        case 'STORAGE_READ_ONLY':
            return CHAT_READ_ONLY_MESSAGE
        case 'STORAGE_WRITE_FAILED':
            return CHAT_WRITE_FAILED_MESSAGE
        case 'STORAGE_READ_FAILED':
            return STORAGE_READ_FAILED_MESSAGE
        case 'STORAGE_LIMIT_EXCEEDED':
            return CHAT_MESSAGE_LIMIT_MESSAGE
        case 'STORAGE_NOT_FOUND':
        case 'SESSION_NOT_FOUND':
            return CHAT_SESSION_NOT_FOUND_MESSAGE
        case 'TOO_MANY_STREAMS':
            return TOO_MANY_STREAMS_MESSAGE
        case 'SESSION_BUSY':
            return SESSION_BUSY_MESSAGE
        case 'NOTHING_TO_RETRY':
            return NOTHING_TO_RETRY_MESSAGE
        case 'ATTACHMENT_BLOCKED_SENSITIVE':
        case 'ATTACHMENT_BINARY':
        case 'ATTACHMENT_UNSUPPORTED_ENCODING':
        case 'ATTACHMENT_TOO_LARGE':
        case 'ATTACHMENT_LIMIT_REACHED':
        case 'ATTACHMENT_DUPLICATE':
        case 'ATTACHMENT_RANGE_INVALID':
        case 'ATTACHMENT_NOT_FOUND':
        case 'ATTACHMENT_SNAPSHOT_UNAVAILABLE':
        case 'CONSENT_DECLINED':
        case 'CONTEXT_TOO_LARGE':
            return ATTACHMENT_ERROR_MESSAGES[code]
        default:
            return CHAT_UNEXPECTED_ERROR_MESSAGE
    }
}

/** Map lỗi repository/F4 sang lỗi chat. */
function failureFromCode(code: AppErrorCode): Result<never> {
    return failure(code, messageForCode(code))
}

/** Map lý do dựng lịch sử sang lỗi chat. */
function historyFailure(result: Extract<HistoryBuildResult, { ok: false }>): Result<never> {
    if (result.reason === 'EMPTY') return failure('INVALID_INPUT', CHAT_EMPTY_TEXT_MESSAGE)
    if (result.reason === 'TOO_LONG') return failure('INVALID_INPUT', CHAT_HISTORY_TOO_LONG_MESSAGE)
    return failure('INVALID_INPUT', AI_INVALID_INPUT_MESSAGE)
}

/**
 * createChatService
 *
 * Chức năng chính: tạo orchestrator chat với phụ thuộc inject được.
 *
 * @param deps Repository, session service, preferences, credential, stream manager và đồng hồ.
 * @returns Service dùng cho IPC handler và lifecycle.
 *
 * @example
 * ```ts
 * const service = createChatService(deps)
 * const result = await service.submit({ sessionId, text, target })
 * ```
 */
export function createChatService(deps: ChatServiceDeps): ChatService {
    const {
        repository,
        sessions,
        preferences,
        credentials,
        isStorageReadOnly,
        isStorageWritable,
        manager,
        createId = randomUUID,
        now = Date.now,
        abortTimeoutMs = CHAT_ABORT_TIMEOUT_MS,
        shutdownTimeoutMs = CHAT_SHUTDOWN_TIMEOUT_MS,
        logger = createLogger(),
        attachments
    } = deps

    const lock = createKeyedLock()
    const active = new Map<string, ActiveEntry>()

    /** Ghi một patch vào repository, không làm hỏng stream nếu ghi lỗi. */
    function persistPatch(entry: ActiveEntry, patch: MessagePatch): Promise<void> {
        entry.writeChain = entry.writeChain.then(async () => {
            const result = await repository.updateMessage(entry.sessionId, entry.messageId, patch)
            if (!result.ok) {
                logger.warn('chat', 'persist_failed', {
                    code: result.error.code,
                    bytes: entry.content.length
                })
            }
        })

        return entry.writeChain
    }

    /** Ghi dồn (coalesce) nội dung đang có; không tạo một lần ghi cho mỗi delta. */
    function scheduleContentPersist(entry: ActiveEntry): void {
        if (entry.persistScheduled || entry.finalized) return
        entry.persistScheduled = true

        entry.writeChain = entry.writeChain.then(async () => {
            entry.persistScheduled = false
            if (entry.finalized) return

            const result = await repository.updateMessage(entry.sessionId, entry.messageId, {
                content: entry.content,
                reasoning: entry.reasoning
            })
            if (!result.ok) {
                logger.warn('chat', 'persist_progress_failed', { code: result.error.code })
            }
        })
    }

    /** Kết thúc một luồng: ghi trạng thái cuối, dọn map, đánh thức waiter. */
    async function finalize(
        entry: ActiveEntry,
        patch: MessagePatch | null,
        terminalEvent?: StreamTerminalEvent
    ): Promise<void> {
        if (entry.finalized && patch !== null) return
        entry.finalized = true

        if (patch) await persistPatch(entry, patch)

        if (active.get(entry.sessionId) === entry) active.delete(entry.sessionId)

        if (terminalEvent && !entry.target.isDestroyed()) {
            entry.target.send({
                ...terminalEvent,
                sessionId: entry.sessionId,
                messageId: entry.messageId
            })
        }

        entry.resolveTerminal()
    }

    /** Patch trạng thái cuối theo loại sự kiện terminal. */
    function terminalPatch(entry: ActiveEntry, event: StreamTerminalEvent): MessagePatch {
        if (event.type === 'done') {
            return {
                content: entry.content,
                reasoning: entry.reasoning,
                status: 'complete',
                finishReason: event.finishReason,
                usage: event.usage
            }
        }

        if (event.type === 'error') {
            return {
                content: entry.content,
                reasoning: entry.reasoning,
                status: 'error',
                error: { code: event.error.code }
            }
        }

        return {
            content: entry.content,
            reasoning: entry.reasoning,
            status: 'interrupted'
        }
    }

    /** Xử lý sự kiện từ F3 stream manager (được gọi qua StreamTarget wrapper). */
    function handleManagerEvent(entry: ActiveEntry, event: StreamEvent): void {
        if (entry.finalized) return

        entry.lastSeq = Math.max(entry.lastSeq, event.seq)
        if (event.type === 'started') entry.requestId = entry.requestId || event.requestId

        if (event.type === 'delta') {
            if (event.reasoning) entry.reasoning += event.reasoning
            if (event.content) entry.content += event.content
            scheduleContentPersist(entry)
        }

        const isTerminal =
            event.type === 'done' || event.type === 'error' || event.type === 'aborted'

        // Sự kiện terminal do `finalize` phát SAU khi đã ghi trạng thái cuối, đảm bảo đúng một lần.
        if (!isTerminal && !entry.target.isDestroyed()) {
            entry.target.send({
                ...event,
                sessionId: entry.sessionId,
                messageId: entry.messageId
            })
        }

        if (isTerminal) {
            void finalize(entry, terminalPatch(entry, event), event)
        }
    }

    /** Cửa sổ biến mất khi đang stream: F3 hủy upstream; ta ghi `interrupted`. */
    function handleTargetGone(entry: ActiveEntry): void {
        if (entry.finalized) return

        void finalize(entry, {
            content: entry.content,
            reasoning: entry.reasoning,
            status: 'interrupted'
        })
    }

    /** Tạo `StreamTarget` cho F3, đồng thời hứng sự kiện để cộng dồn và ghi dữ liệu. */
    function createManagerTarget(entry: ActiveEntry): StreamTarget {
        return {
            id: entry.target.id,
            isDestroyed: () => entry.target.isDestroyed(),
            send: (_channel, event) => handleManagerEvent(entry, event),
            onGone: (listener) => {
                return entry.target.onGone(() => {
                    handleTargetGone(entry)
                    listener()
                })
            }
        }
    }

    /** Kiểm tra kho + bảo mật + không có stream, dùng chung cho submit/retry. */
    async function checkSessionPreconditions(
        sessionId: string,
        target: ChatTarget
    ): Promise<Result<StoredSession>> {
        const loaded = await repository.getSession(sessionId)
        if (!loaded.ok) return failureFromCode(loaded.error.code)
        if (loaded.data === null) {
            return failure('SESSION_NOT_FOUND', CHAT_SESSION_NOT_FOUND_MESSAGE)
        }

        if (isStorageReadOnly()) {
            return failure('STORAGE_READ_ONLY', CHAT_READ_ONLY_MESSAGE)
        }
        if (!isStorageWritable()) {
            return failure('STORAGE_WRITE_FAILED', CHAT_WRITE_FAILED_MESSAGE)
        }

        const credential = await credentials.getStatus()
        if (!credential.secureStorageAvailable) {
            return failure('SECURE_STORAGE_UNAVAILABLE', SECURE_STORAGE_UNAVAILABLE_MESSAGE)
        }
        if (!credential.configured) {
            return failure('NOT_CONFIGURED', NOT_CONFIGURED_MESSAGE)
        }

        if (active.has(sessionId)) return failure('SESSION_BUSY', SESSION_BUSY_MESSAGE)

        if (!manager.canStart(target.id)) {
            return failure('TOO_MANY_STREAMS', TOO_MANY_STREAMS_MESSAGE)
        }

        return ok(loaded.data)
    }

    /** Dựng yêu cầu gửi API (history + settings hiện tại của Main). */
    function buildRequest(messages: ChatSendRequest['messages']): Result<ChatSendRequest> {
        const request: ChatSendRequest = {
            messages,
            settings: preferences.get().generationSettings
        }

        const parsed = chatSendRequestSchema.safeParse(request)
        if (!parsed.success) return failure('INVALID_INPUT', AI_INVALID_INPUT_MESSAGE)
        return ok(parsed.data)
    }

    /** Bắt đầu stream; nếu F3 từ chối, ghi trạng thái lỗi cho tin nhắn trả lời. */
    async function startStream(input: {
        sessionId: string
        target: ChatTarget
        assistantMessage: StoredMessage
        request: ChatSendRequest
    }): Promise<Result<{ requestId: string }>> {
        const { sessionId, target, assistantMessage, request } = input
        const deferred = createDeferred()

        const entry: ActiveEntry = {
            sessionId,
            messageId: assistantMessage.id,
            requestId: '',
            targetId: target.id,
            target,
            content: '',
            reasoning: '',
            lastSeq: 0,
            finalized: false,
            persistScheduled: false,
            writeChain: Promise.resolve(),
            terminal: deferred.promise,
            resolveTerminal: deferred.resolve
        }

        const started = manager.start({ request, target: createManagerTarget(entry) })

        if (!started.ok) {
            entry.finalized = true
            await persistPatch(entry, {
                content: '',
                reasoning: '',
                status: 'error',
                error: { code: started.error.code }
            })

            // Không có requestId từ F3 nên phát terminal tổng hợp; Renderer sẽ tải lại và thấy
            // đúng tin nhắn lỗi đã lưu. Đây là terminal DUY NHẤT cho lần gửi này.
            if (!target.isDestroyed()) {
                target.send({
                    requestId: 'start-failure',
                    seq: 0,
                    type: 'error',
                    sessionId,
                    messageId: assistantMessage.id,
                    error: { code: started.error.code, message: started.error.message },
                    partial: false
                })
            }

            entry.resolveTerminal()
            return fail(started.error.code, started.error.message)
        }

        entry.requestId = started.data.requestId
        if (!entry.finalized) active.set(sessionId, entry)
        return ok({ requestId: started.data.requestId })
    }

    /** Chờ terminal của một entry, tối đa `timeoutMs`; timer được dọn khi terminal đến sớm. */
    function waitForTerminal(entry: ActiveEntry, timeoutMs: number): Promise<void> {
        return new Promise<void>((resolve) => {
            let settled = false

            const finish = (): void => {
                if (settled) return
                settled = true
                clearTimeout(timer)
                resolve()
            }

            const timer = setTimeout(finish, timeoutMs)
            const candidate = timer as unknown as { unref?: () => void }
            if (typeof candidate.unref === 'function') candidate.unref()

            void entry.terminal.then(finish)
        })
    }

    /** Buộc ghi `interrupted` khi F3 không phát terminal (cửa sổ chết, timeout). */
    async function forceInterrupted(entry: ActiveEntry): Promise<void> {
        if (entry.finalized) return

        const terminalEvent: StreamTerminalEvent = {
            requestId: entry.requestId,
            seq: entry.lastSeq + 1,
            type: 'aborted'
        }

        await finalize(
            entry,
            {
                content: entry.content,
                reasoning: entry.reasoning,
                status: 'interrupted'
            },
            terminalEvent
        )
    }

    return {
        submit: async ({ sessionId, text, target, attachmentIds }) => {
            const textResult = validateChatText(text)
            if (!textResult.ok) {
                if (textResult.reason === 'EMPTY') {
                    return failure('INVALID_INPUT', CHAT_EMPTY_TEXT_MESSAGE)
                }
                if (textResult.reason === 'TOO_LONG') {
                    return failure('INVALID_INPUT', CHAT_TEXT_TOO_LONG_MESSAGE)
                }
                return failure('INVALID_INPUT', AI_INVALID_INPUT_MESSAGE)
            }

            const requestedIds = attachmentIds ?? []
            if (requestedIds.length > ATTACHMENT_LIMITS.maxAttachmentsPerMessage) {
                return failure(
                    'ATTACHMENT_LIMIT_REACHED',
                    ATTACHMENT_ERROR_MESSAGES.ATTACHMENT_LIMIT_REACHED
                )
            }
            if (new Set(requestedIds).size !== requestedIds.length) {
                return failure(
                    'ATTACHMENT_DUPLICATE',
                    ATTACHMENT_ERROR_MESSAGES.ATTACHMENT_DUPLICATE
                )
            }
            if (requestedIds.length > 0 && !attachments) {
                return failure(
                    'ATTACHMENT_NOT_FOUND',
                    ATTACHMENT_ERROR_MESSAGES.ATTACHMENT_NOT_FOUND
                )
            }

            // D10: auto-title khi đây là tin nhắn đầu tiên. F5 chỉ đổi tiêu đề khi session còn 0
            // tin nhắn nên phải gọi TRƯỚC khi lưu user message. Cố ý chạy NGOÀI khóa chat để không
            // giữ khóa chat trong lúc F5 lấy khóa session (tránh deadlock với luồng xóa session).
            const precheck = await checkSessionPreconditions(sessionId, target)
            if (!precheck.ok) return precheck

            // F10: xác thực tệp đính kèm còn pending + hỏi đồng ý NGOÀI khóa chat (hộp thoại
            // native có thể mở lâu; không được chặn abort/xóa session trong lúc chờ).
            if (requestedIds.length > 0 && attachments) {
                const resolved = attachments.resolveForSubmit(target.id, requestedIds)
                if (!resolved.ok) return resolved
                const consent = await attachments.ensureConsent(target.id)
                if (!consent.ok) return consent
            }

            if (precheck.data.messages.length === 0) {
                try {
                    await sessions.maybeAutoTitle(sessionId, textResult.value)
                } catch {
                    logger.warn('chat', 'auto_title_failed', { sessionId })
                }
            }

            return lock.run(sessionId, async () => {
                const prepared = await checkSessionPreconditions(sessionId, target)
                if (!prepared.ok) return prepared

                const session = prepared.data
                if (session.messages.length + 2 > STORAGE_LIMITS.maxMessagesPerSession) {
                    return failure('STORAGE_LIMIT_EXCEEDED', CHAT_MESSAGE_LIMIT_MESSAGE)
                }

                let currentContent = textResult.value
                let submission: AttachmentSubmission | null = null
                let storedAttachments: NonNullable<StoredMessage['attachments']> | undefined

                if (requestedIds.length > 0 && attachments) {
                    // Kiểm tra lại sau khi đã vào khóa: pending còn đó, workspace chưa đổi,
                    // consent vẫn hợp lệ (không mở hộp thoại lần nữa trong khóa).
                    const resolved = attachments.resolveForSubmit(target.id, requestedIds)
                    if (!resolved.ok) return resolved
                    if (!attachments.hasConsent()) {
                        return failure(
                            'CONSENT_DECLINED',
                            ATTACHMENT_ERROR_MESSAGES.CONSENT_DECLINED
                        )
                    }
                    const built = attachments.buildCurrentContent(resolved.data, textResult.value)
                    if (!built.ok) return built
                    currentContent = built.data
                    submission = resolved.data
                    storedAttachments = submission.entries.map(({ meta }) => ({
                        workspaceId: meta.workspaceId,
                        path: meta.path,
                        name: meta.name,
                        language: meta.language,
                        range: meta.range,
                        totalLines: meta.totalLines,
                        sentLines: meta.sentLines,
                        sizeBytes: meta.sizeBytes,
                        tokenEstimate: meta.tokenEstimate,
                        redactions: meta.redactions
                    }))
                }

                if (
                    currentContent.length > MAX_CHAT_MESSAGE_LENGTH ||
                    currentContent.length > MAX_CHAT_TOTAL_LENGTH
                ) {
                    return failure('CONTEXT_TOO_LARGE', ATTACHMENT_ERROR_MESSAGES.CONTEXT_TOO_LARGE)
                }

                const history = buildSubmitHistory(session.messages, textResult.value, {
                    currentUserContent: currentContent
                })
                if (!history.ok) {
                    if (history.reason === 'TOO_LONG' && submission) {
                        return failure(
                            'CONTEXT_TOO_LARGE',
                            ATTACHMENT_ERROR_MESSAGES.CONTEXT_TOO_LARGE
                        )
                    }
                    return historyFailure(history)
                }

                const request = buildRequest(history.messages)
                if (!request.ok) return request

                const timestamp = new Date(now()).toISOString()
                const userMessage: StoredMessage = {
                    id: createId(),
                    role: 'user',
                    content: textResult.value,
                    status: 'complete',
                    createdAt: timestamp,
                    ...(storedAttachments ? { attachments: storedAttachments } : {})
                }
                const assistantMessage: StoredMessage = {
                    id: createId(),
                    role: 'assistant',
                    content: '',
                    status: 'streaming',
                    createdAt: timestamp
                }

                const userPersisted = await repository.appendMessage(sessionId, userMessage)
                if (!userPersisted.ok) return failureFromCode(userPersisted.error.code)

                const assistantPersisted = await repository.appendMessage(
                    sessionId,
                    assistantMessage
                )
                if (!assistantPersisted.ok) return failureFromCode(assistantPersisted.error.code)

                // Chuyển pending → sent-snapshot cache SAU khi đã lưu metadata; nội dung không
                // bao giờ xuống đĩa, chỉ nằm trong RAM Main để thử lại.
                if (submission && attachments) {
                    attachments.consume(submission, sessionId, userMessage.id)
                }

                const started = await startStream({
                    sessionId,
                    target,
                    assistantMessage,
                    request: request.data
                })
                if (!started.ok) return started

                return ok({
                    userMessage,
                    assistantMessage,
                    requestId: started.data.requestId,
                    historyTruncated: history.truncated
                })
            })
        },

        abort: (sessionId) =>
            lock.run(sessionId, async () => {
                const entry = active.get(sessionId)
                if (!entry) return ok({ aborted: false })

                manager.abort({ requestId: entry.requestId, requesterId: entry.targetId })
                await waitForTerminal(entry, abortTimeoutMs)
                await forceInterrupted(entry)
                active.delete(sessionId)
                return ok({ aborted: true })
            }),

        retry: async ({ sessionId, target }) => {
            // F10: nếu tin nhắn người dùng trước đó có tệp đính kèm thì khi thử lại vẫn cần
            // consent hợp lệ; hỏi NGOÀI khóa (giống submit) rồi kiểm tra lại trong khóa.
            if (attachments) {
                const pre = await checkSessionPreconditions(sessionId, target)
                if (pre.ok) {
                    const messages = pre.data.messages
                    const lastMessage = messages[messages.length - 1]
                    const previousUser = messages[messages.length - 2]
                    if (
                        lastMessage &&
                        lastMessage.role === 'assistant' &&
                        (lastMessage.status === 'error' || lastMessage.status === 'interrupted') &&
                        previousUser?.role === 'user' &&
                        (previousUser.attachments?.length ?? 0) > 0 &&
                        !attachments.hasConsent()
                    ) {
                        const consent = await attachments.ensureConsent(target.id)
                        if (!consent.ok) return consent
                    }
                }
            }

            return lock.run(sessionId, async () => {
                const prepared = await checkSessionPreconditions(sessionId, target)
                if (!prepared.ok) return prepared

                const session = prepared.data
                const last = session.messages[session.messages.length - 1]
                if (
                    !last ||
                    last.role !== 'assistant' ||
                    last.status === 'complete' ||
                    last.status === 'streaming'
                ) {
                    return failure('NOTHING_TO_RETRY', NOTHING_TO_RETRY_MESSAGE)
                }

                const precedingUser = session.messages[session.messages.length - 2]
                const precedingAttachments =
                    precedingUser?.role === 'user' ? (precedingUser.attachments ?? []) : []
                let currentContent: string | undefined

                if (
                    precedingUser &&
                    precedingUser.role === 'user' &&
                    precedingAttachments.length > 0
                ) {
                    if (!attachments) {
                        return failure(
                            'ATTACHMENT_SNAPSHOT_UNAVAILABLE',
                            ATTACHMENT_ERROR_MESSAGES.ATTACHMENT_SNAPSHOT_UNAVAILABLE
                        )
                    }
                    const snapshot = attachments.getSnapshot(sessionId, precedingUser.id)
                    if (!snapshot || snapshot.entries.length !== precedingAttachments.length) {
                        return failure(
                            'ATTACHMENT_SNAPSHOT_UNAVAILABLE',
                            ATTACHMENT_ERROR_MESSAGES.ATTACHMENT_SNAPSHOT_UNAVAILABLE
                        )
                    }
                    if (!attachments.hasConsent()) {
                        return failure(
                            'CONSENT_DECLINED',
                            ATTACHMENT_ERROR_MESSAGES.CONSENT_DECLINED
                        )
                    }
                    const built = attachments.buildCurrentContent(snapshot, precedingUser.content)
                    if (!built.ok) return built
                    currentContent = built.data
                    if (
                        currentContent.length > MAX_CHAT_MESSAGE_LENGTH ||
                        currentContent.length > MAX_CHAT_TOTAL_LENGTH
                    ) {
                        return failure(
                            'CONTEXT_TOO_LARGE',
                            ATTACHMENT_ERROR_MESSAGES.CONTEXT_TOO_LARGE
                        )
                    }
                }

                const history = buildRetryHistory(
                    session.messages.slice(0, -1),
                    currentContent !== undefined
                        ? { currentUserContent: currentContent }
                        : undefined
                )
                if (!history.ok) {
                    if (history.reason === 'TOO_LONG' && currentContent !== undefined) {
                        return failure(
                            'CONTEXT_TOO_LARGE',
                            ATTACHMENT_ERROR_MESSAGES.CONTEXT_TOO_LARGE
                        )
                    }
                    return history.reason === 'TOO_LONG'
                        ? failure('INVALID_INPUT', CHAT_HISTORY_TOO_LONG_MESSAGE)
                        : failure('NOTHING_TO_RETRY', NOTHING_TO_RETRY_MESSAGE)
                }

                const request = buildRequest(history.messages)
                if (!request.ok) return request

                const reset = await repository.updateMessage(sessionId, last.id, {
                    content: '',
                    reasoning: '',
                    status: 'streaming'
                })
                if (!reset.ok) return failureFromCode(reset.error.code)

                // Bản trả về cho Renderer không mang lỗi/finishReason cũ (dù file vẫn còn field đó —
                // F4 không hỗ trợ xóa field; UI chỉ hiển thị lỗi khi status là `error`).
                const assistantMessage: StoredMessage = {
                    id: last.id,
                    role: 'assistant',
                    content: '',
                    reasoning: '',
                    status: 'streaming',
                    createdAt: last.createdAt
                }

                const started = await startStream({
                    sessionId,
                    target,
                    assistantMessage,
                    request: request.data
                })
                if (!started.ok) return started

                return ok({
                    assistantMessage,
                    requestId: started.data.requestId,
                    historyTruncated: history.truncated
                })
            })
        },

        getActive: () => {
            const streams: ChatActiveStream[] = []
            for (const entry of active.values()) {
                streams.push({
                    sessionId: entry.sessionId,
                    messageId: entry.messageId,
                    requestId: entry.requestId,
                    content: entry.content.slice(0, MAX_CHAT_SNAPSHOT_LENGTH),
                    reasoning: entry.reasoning.slice(0, MAX_CHAT_SNAPSHOT_LENGTH),
                    lastSeq: entry.lastSeq
                })
            }
            return { streams }
        },

        abortSessionAndWait: async (sessionId) => {
            await lock.run(sessionId, async () => {
                const entry = active.get(sessionId)
                if (!entry) return

                manager.abort({ requestId: entry.requestId, requesterId: entry.targetId })
                await waitForTerminal(entry, abortTimeoutMs)
                await forceInterrupted(entry)
                active.delete(sessionId)
            })
        },

        shutdown: async () => {
            const entries = Array.from(active.values())

            for (const entry of entries) {
                try {
                    manager.abort({ requestId: entry.requestId, requesterId: entry.targetId })
                } catch {
                    // Không thể hủy upstream không được chặn việc thoát.
                }
            }

            await Promise.race([
                Promise.all(entries.map((entry) => waitForTerminal(entry, shutdownTimeoutMs))),
                delay(shutdownTimeoutMs)
            ])

            for (const entry of entries) {
                await forceInterrupted(entry)
            }

            active.clear()
        },

        activeCount: () => active.size
    }
}
