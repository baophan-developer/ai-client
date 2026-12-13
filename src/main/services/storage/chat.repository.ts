import { STORAGE_LIMITS } from '../../../renderer/src/shared/constants/storage.constants'
import type { Result } from '../../../renderer/src/shared/types/result'
import { fail, ok } from '../../../renderer/src/shared/utils/result'
import {
    messagePatchSchema,
    sessionTitleSchema,
    storedMessageSchema,
    SESSION_INDEX_SCHEMA_VERSION,
    SESSION_SCHEMA_VERSION,
    type MessagePatch,
    type SessionIndexEntry,
    type StoredMessage,
    type StoredSession
} from '../../../renderer/src/shared/validators/session.schema'
import {
    createDebouncedTask,
    type DebouncedTask
} from '../../../renderer/src/shared/utils/debouncedTask'
import {
    SESSION_INDEX_FILE_KEY,
    STORAGE_LIMIT_EXCEEDED_MESSAGE,
    STORAGE_NOT_FOUND_MESSAGE,
    STORAGE_READ_ONLY_MESSAGE,
    STORAGE_READ_FAILED_MESSAGE,
    STORAGE_WRITE_FAILED_MESSAGE,
    INVALID_INPUT_MESSAGE
} from './storage.constants'
import { isValidSessionId, sessionFileKey } from './storage.paths'
import {
    createStorageRuntimeContext,
    loadStoredSession,
    type StorageRuntimeContext,
    type StorageRuntimeContextOptions
} from './storage.recovery'

/**
 * Repository chat (API nội bộ của Main, KHÔNG có IPC ở F4).
 *
 * Trách nhiệm:
 * - Giữ index session trong bộ nhớ (đủ cho sidebar của F5) và cache session đã đọc (có giới hạn).
 * - Ghi session theo debounce có trần chờ khi đang streaming; các thay đổi cấu trúc (tạo, đổi tên,
 *   xóa) và trạng thái kết thúc (`complete`/`interrupted`/`error`) được ghi ngay.
 * - Từ chối mọi thao tác ghi lên file thuộc phiên bản mới hơn (`STORAGE_READ_ONLY`).
 *
 * F5/F6 gọi trực tiếp các method dưới đây; F5 chỉ mở đúng những method cần thiết qua IPC.
 */

/** Dữ liệu tối thiểu cần cho một session trong cache. */
interface CachedSession {
    /** Bản đang là nguồn sự thật trong bộ nhớ. */
    session: StoredSession
    /** Ước lượng kích thước JSON hiện tại (byte), dùng để chặn trước khi vượt trần file. */
    bytes: number
}

/** Kết quả khởi tạo repository. */
export interface ChatRepositoryInit {
    /** Danh sách entry đã phục hồi từ `runStorageStartup`. */
    sessions: SessionIndexEntry[]
}

/** Tham số tạo session. */
export interface CreateSessionInput {
    /** Id UUID do nơi gọi sinh ra. */
    id: string
    /** Tiêu đề ban đầu. */
    title: string
}

/** Hợp đồng repository chat. */
export interface ChatRepository {
    /** Nạp index phục hồi được vào bộ nhớ (gọi một lần sau startup). */
    initialize(init: ChatRepositoryInit): void
    /** Toàn bộ entry của index, theo thứ tự đã lưu (F5 quyết định cách sắp xếp hiển thị). */
    listSessions(): SessionIndexEntry[]
    /** Đọc một session (có cache); `null` khi session không tồn tại. */
    getSession(id: string): Promise<Result<StoredSession | null>>
    /** Tạo session mới; ghi file và index ngay. */
    createSession(input: CreateSessionInput): Promise<Result<SessionIndexEntry>>
    /** Đổi tiêu đề; ghi file và index ngay. */
    renameSession(id: string, title: string): Promise<Result<SessionIndexEntry>>
    /** Xóa session (file + index); chịu được file đã biến mất. */
    deleteSession(id: string): Promise<Result<void>>
    /** Thêm một tin nhắn vào cuối; trạng thái kết thúc được ghi ngay. */
    appendMessage(sessionId: string, message: StoredMessage): Promise<Result<void>>
    /** Cập nhật nội dung/trạng thái một tin nhắn (chỉ các field cho phép). */
    updateMessage(
        sessionId: string,
        messageId: string,
        patch: MessagePatch
    ): Promise<Result<StoredMessage>>
    /** Ghi hết dữ liệu đang chờ (dùng khi thoát app). */
    flushAll(): Promise<void>
}

/** Trạng thái kết thúc: không còn stream nào có thể cập nhật thêm. */
function isTerminalStatus(status: StoredMessage['status']): boolean {
    return status !== 'streaming'
}

/** Suy ra entry index từ session (file là nguồn sự thật). */
function toIndexEntry(session: StoredSession): SessionIndexEntry {
    return {
        id: session.id,
        title: session.title,
        createdAt: session.createdAt,
        updatedAt: session.updatedAt,
        messageCount: session.messages.length
    }
}

/** Ước lượng kích thước JSON của một tin nhắn (byte UTF-8). */
function messageBytes(message: StoredMessage): number {
    return Buffer.byteLength(JSON.stringify(message), 'utf8')
}

/** So sánh nông hai tin nhắn để phát hiện patch không thay đổi gì. */
function messagesEqual(left: StoredMessage, right: StoredMessage): boolean {
    return JSON.stringify(left) === JSON.stringify(right)
}

/** Tạo bản sao độc lập để nơi gọi không sửa được trạng thái trong repository. */
function cloneSession(session: StoredSession): StoredSession {
    return structuredClone(session)
}

/**
 * createChatRepository
 *
 * Chức năng chính: tạo repository chat với phụ thuộc inject được (fs, đồng hồ, debounce).
 *
 * @param options Kho file, tracker trạng thái, logger; các tham số thời gian có thể ghi đè khi test.
 * @returns Repository dùng cho F5/F6.
 *
 * @example
 * ```ts
 * const repository = createChatRepository(context)
 * repository.initialize({ sessions })
 * await repository.appendMessage(sessionId, message)
 * ```
 */
export function createChatRepository(
    options: StorageRuntimeContextOptions & {
        /** Ghi đè debounce ghi session (ms). */
        sessionWriteDebounceMs?: number
        /** Ghi đè trần chờ ghi session (ms). */
        sessionWriteMaxWaitMs?: number
        /** Ghi đè debounce ghi index (ms). */
        indexWriteDebounceMs?: number
        /** Ghi đè trần chờ ghi index (ms). */
        indexWriteMaxWaitMs?: number
        /** Ghi đè số session trong cache. */
        maxCachedSessions?: number
        /** Ghi đè số tin nhắn tối đa mỗi session. */
        maxMessagesPerSession?: number
    }
): ChatRepository {
    const context: StorageRuntimeContext = createStorageRuntimeContext(options)
    const { store, status, logger, now } = context
    const {
        sessionWriteDebounceMs = STORAGE_LIMITS.sessionWriteDebounceMs,
        sessionWriteMaxWaitMs = STORAGE_LIMITS.sessionWriteMaxWaitMs,
        indexWriteDebounceMs = STORAGE_LIMITS.indexWriteDebounceMs,
        indexWriteMaxWaitMs = STORAGE_LIMITS.indexWriteMaxWaitMs,
        maxCachedSessions = STORAGE_LIMITS.maxCachedSessions,
        maxMessagesPerSession = STORAGE_LIMITS.maxMessagesPerSession
    } = options

    const entries = new Map<string, SessionIndexEntry>()
    const cache = new Map<string, CachedSession>()
    const dirty = new Set<string>()
    const sessionTasks = new Map<string, DebouncedTask>()
    let indexDirty = false

    /** Ghi index hiện tại; bỏ qua nếu đang bị khóa ghi vì phiên bản mới hơn. */
    async function writeIndex(): Promise<void> {
        if (!indexDirty) return

        if (status.isReadOnly(SESSION_INDEX_FILE_KEY)) {
            indexDirty = false
            logger.warn('chat.repository', 'index_write_skipped_read_only')
            return
        }

        const payload = {
            schemaVersion: SESSION_INDEX_SCHEMA_VERSION,
            sessions: Array.from(entries.values()).map((entry) => ({ ...entry }))
        }

        const written = await store.writeJson(
            SESSION_INDEX_FILE_KEY,
            payload,
            STORAGE_LIMITS.maxIndexFileBytes
        )

        if (written.ok) {
            indexDirty = false
            return
        }

        logger.error('chat.repository', 'index_write_failed', { reason: written.reason })
    }

    const indexTask: DebouncedTask = createDebouncedTask({
        delayMs: indexWriteDebounceMs,
        maxWaitMs: indexWriteMaxWaitMs,
        run: writeIndex
    })

    function scheduleIndexWrite(): void {
        indexDirty = true
        indexTask.schedule()
    }

    /** Ghi index ngay (dùng cho thay đổi cấu trúc và trạng thái kết thúc). */
    async function flushIndexNow(): Promise<void> {
        if (!indexDirty) return
        indexTask.cancel()
        await writeIndex()
    }

    /** Ghi một session từ cache xuống đĩa nếu còn thay đổi chưa ghi. */
    async function writeSession(id: string): Promise<void> {
        const cached = cache.get(id)
        if (!cached || !dirty.has(id)) return

        const key = sessionFileKey(id)
        if (status.isReadOnly(key)) {
            logger.warn('chat.repository', 'session_write_skipped_read_only')
            return
        }

        const written = await store.writeJson(key, cached.session, STORAGE_LIMITS.maxFileBytes)

        if (written.ok) {
            dirty.delete(id)
            return
        }

        logger.error('chat.repository', 'session_write_failed', { reason: written.reason })
    }

    function taskFor(id: string): DebouncedTask {
        const existing = sessionTasks.get(id)
        if (existing) return existing

        const created = createDebouncedTask({
            delayMs: sessionWriteDebounceMs,
            maxWaitMs: sessionWriteMaxWaitMs,
            run: () => writeSession(id)
        })
        sessionTasks.set(id, created)
        return created
    }

    function scheduleSessionWrite(id: string): void {
        dirty.add(id)
        taskFor(id).schedule()
    }

    async function flushSession(id: string): Promise<void> {
        if (!dirty.has(id)) {
            sessionTasks.delete(id)
            return
        }

        const task = sessionTasks.get(id)
        if (task) {
            await task.flush()
            if (!dirty.has(id)) sessionTasks.delete(id)
            return
        }

        await writeSession(id)
    }

    function touch(id: string, cached: CachedSession): void {
        cache.delete(id)
        cache.set(id, cached)

        while (cache.size > maxCachedSessions) {
            const oldest = cache.keys().next().value
            if (oldest === undefined) break
            // Không đẩy session đang có thay đổi chưa ghi ra khỏi bộ nhớ.
            if (dirty.has(oldest)) break
            cache.delete(oldest)
        }
    }

    function updateEntry(session: StoredSession): void {
        entries.set(session.id, toIndexEntry(session))
    }

    /** Đọc session (cache hoặc đĩa) và bảo đảm nó không thuộc phiên bản mới hơn. */
    async function ensureLoaded(id: string): Promise<Result<CachedSession>> {
        const cached = cache.get(id)
        if (cached) {
            touch(id, cached)
            return ok(cached)
        }

        const key = sessionFileKey(id)
        if (status.isReadOnly(key)) return fail('STORAGE_READ_ONLY', STORAGE_READ_ONLY_MESSAGE)

        const loaded = await loadStoredSession(context, id)

        if (loaded.status === 'ok') {
            const entry: CachedSession = {
                session: loaded.value.session,
                bytes: loaded.value.bytes
            }
            cache.set(id, entry)
            touch(id, entry)
            return ok(entry)
        }

        if (loaded.status === 'missing') {
            return fail('STORAGE_NOT_FOUND', STORAGE_NOT_FOUND_MESSAGE)
        }

        if (loaded.status === 'newer') {
            return fail('STORAGE_READ_ONLY', STORAGE_READ_ONLY_MESSAGE)
        }

        return fail('STORAGE_READ_FAILED', STORAGE_READ_FAILED_MESSAGE)
    }

    return {
        initialize: (init) => {
            entries.clear()
            for (const entry of init.sessions) entries.set(entry.id, { ...entry })
        },

        listSessions: () => Array.from(entries.values()).map((entry) => ({ ...entry })),

        getSession: async (id) => {
            if (!isValidSessionId(id)) return fail('INVALID_INPUT', INVALID_INPUT_MESSAGE)
            if (!entries.has(id)) return ok(null)

            const loaded = await ensureLoaded(id)
            if (!loaded.ok) return loaded
            return ok(cloneSession(loaded.data.session))
        },

        createSession: async ({ id, title }) => {
            if (!isValidSessionId(id)) return fail('INVALID_INPUT', INVALID_INPUT_MESSAGE)

            const parsedTitle = sessionTitleSchema.safeParse(title)
            if (!parsedTitle.success) return fail('INVALID_INPUT', INVALID_INPUT_MESSAGE)
            if (entries.has(id) || cache.has(id))
                return fail('INVALID_INPUT', INVALID_INPUT_MESSAGE)

            const key = sessionFileKey(id)
            if (status.isReadOnly(key)) return fail('STORAGE_READ_ONLY', STORAGE_READ_ONLY_MESSAGE)

            const timestamp = new Date(now()).toISOString()
            const session: StoredSession = {
                schemaVersion: SESSION_SCHEMA_VERSION,
                id,
                title: parsedTitle.data,
                createdAt: timestamp,
                updatedAt: timestamp,
                messages: []
            }

            const written = await store.writeJson(key, session, STORAGE_LIMITS.maxFileBytes)
            if (!written.ok) return fail('STORAGE_WRITE_FAILED', STORAGE_WRITE_FAILED_MESSAGE)

            entries.set(id, toIndexEntry(session))
            touch(id, { session, bytes: Buffer.byteLength(JSON.stringify(session), 'utf8') })
            scheduleIndexWrite()
            await flushIndexNow()

            return ok(toIndexEntry(session))
        },

        renameSession: async (id, title) => {
            if (!isValidSessionId(id)) return fail('INVALID_INPUT', INVALID_INPUT_MESSAGE)

            const parsedTitle = sessionTitleSchema.safeParse(title)
            if (!parsedTitle.success) return fail('INVALID_INPUT', INVALID_INPUT_MESSAGE)

            const loaded = await ensureLoaded(id)
            if (!loaded.ok) return loaded

            const current = loaded.data.session
            if (current.title === parsedTitle.data) {
                return ok(toIndexEntry(current))
            }

            const next: StoredSession = {
                ...current,
                title: parsedTitle.data,
                updatedAt: new Date(now()).toISOString()
            }

            const written = await store.writeJson(
                sessionFileKey(id),
                next,
                STORAGE_LIMITS.maxFileBytes
            )
            if (!written.ok) return fail('STORAGE_WRITE_FAILED', STORAGE_WRITE_FAILED_MESSAGE)

            touch(id, { session: next, bytes: loaded.data.bytes })
            updateEntry(next)
            scheduleIndexWrite()
            await flushIndexNow()

            return ok(toIndexEntry(next))
        },

        deleteSession: async (id) => {
            if (!isValidSessionId(id)) return fail('INVALID_INPUT', INVALID_INPUT_MESSAGE)

            const key = sessionFileKey(id)
            if (status.isReadOnly(key)) return fail('STORAGE_READ_ONLY', STORAGE_READ_ONLY_MESSAGE)

            const task = sessionTasks.get(id)
            if (task) {
                task.cancel()
                sessionTasks.delete(id)
            }

            dirty.delete(id)
            cache.delete(id)
            entries.delete(id)

            // `removeFile` đã bỏ qua lỗi khi file không tồn tại.
            await store.removeFile(key)

            scheduleIndexWrite()
            await flushIndexNow()

            return ok(undefined)
        },

        appendMessage: async (sessionId, message) => {
            if (!isValidSessionId(sessionId)) return fail('INVALID_INPUT', INVALID_INPUT_MESSAGE)

            const parsed = storedMessageSchema.safeParse(message)
            if (!parsed.success) return fail('INVALID_INPUT', INVALID_INPUT_MESSAGE)

            const key = sessionFileKey(sessionId)
            if (status.isReadOnly(key)) return fail('STORAGE_READ_ONLY', STORAGE_READ_ONLY_MESSAGE)

            const loaded = await ensureLoaded(sessionId)
            if (!loaded.ok) return loaded

            const current = loaded.data.session

            if (current.messages.some((existing) => existing.id === parsed.data.id)) {
                return fail('INVALID_INPUT', INVALID_INPUT_MESSAGE)
            }

            if (current.messages.length >= maxMessagesPerSession) {
                return fail('STORAGE_LIMIT_EXCEEDED', STORAGE_LIMIT_EXCEEDED_MESSAGE)
            }

            const nextBytes = loaded.data.bytes + messageBytes(parsed.data)
            if (nextBytes > STORAGE_LIMITS.maxFileBytes) {
                return fail('STORAGE_LIMIT_EXCEEDED', STORAGE_LIMIT_EXCEEDED_MESSAGE)
            }

            const next: StoredSession = {
                ...current,
                messages: [...current.messages, parsed.data],
                updatedAt: new Date(now()).toISOString()
            }

            touch(sessionId, { session: next, bytes: nextBytes })
            updateEntry(next)

            if (isTerminalStatus(parsed.data.status)) {
                dirty.add(sessionId)
                await writeSession(sessionId)
                scheduleIndexWrite()
                await flushIndexNow()
            } else {
                scheduleSessionWrite(sessionId)
                scheduleIndexWrite()
            }

            return ok(undefined)
        },

        updateMessage: async (sessionId, messageId, patch) => {
            if (!isValidSessionId(sessionId)) return fail('INVALID_INPUT', INVALID_INPUT_MESSAGE)
            if (!isValidSessionId(messageId)) return fail('INVALID_INPUT', INVALID_INPUT_MESSAGE)

            const parsedPatch = messagePatchSchema.safeParse(patch)
            if (!parsedPatch.success) return fail('INVALID_INPUT', INVALID_INPUT_MESSAGE)

            const key = sessionFileKey(sessionId)
            if (status.isReadOnly(key)) return fail('STORAGE_READ_ONLY', STORAGE_READ_ONLY_MESSAGE)

            const loaded = await ensureLoaded(sessionId)
            if (!loaded.ok) return loaded

            const current = loaded.data.session
            const index = current.messages.findIndex((message) => message.id === messageId)
            if (index < 0) return fail('STORAGE_NOT_FOUND', STORAGE_NOT_FOUND_MESSAGE)

            const existing = current.messages[index]
            const nextMessage: StoredMessage = { ...existing }
            const cleanPatch = parsedPatch.data

            if (cleanPatch.content !== undefined) nextMessage.content = cleanPatch.content
            if (cleanPatch.reasoning !== undefined) nextMessage.reasoning = cleanPatch.reasoning
            if (cleanPatch.status !== undefined) nextMessage.status = cleanPatch.status
            if (cleanPatch.finishReason !== undefined)
                nextMessage.finishReason = cleanPatch.finishReason
            if (cleanPatch.usage !== undefined) nextMessage.usage = cleanPatch.usage
            if (cleanPatch.error !== undefined) nextMessage.error = cleanPatch.error

            const validated = storedMessageSchema.safeParse(nextMessage)
            if (!validated.success) return fail('INVALID_INPUT', INVALID_INPUT_MESSAGE)

            if (messagesEqual(existing, validated.data)) {
                // Không có thay đổi thật: giữ nguyên `updatedAt` để thứ tự session không nhảy.
                return ok(cloneMessage(validated.data))
            }

            const messages = current.messages.slice()
            messages[index] = validated.data

            const nextBytes =
                loaded.data.bytes + messageBytes(validated.data) - messageBytes(existing)
            if (nextBytes > STORAGE_LIMITS.maxFileBytes) {
                return fail('STORAGE_LIMIT_EXCEEDED', STORAGE_LIMIT_EXCEEDED_MESSAGE)
            }

            const next: StoredSession = {
                ...current,
                messages,
                updatedAt: new Date(now()).toISOString()
            }

            touch(sessionId, { session: next, bytes: Math.max(0, nextBytes) })
            updateEntry(next)

            if (isTerminalStatus(validated.data.status)) {
                dirty.add(sessionId)
                await writeSession(sessionId)
                scheduleIndexWrite()
                await flushIndexNow()
            } else {
                scheduleSessionWrite(sessionId)
                scheduleIndexWrite()
            }

            return ok(cloneMessage(validated.data))
        },

        flushAll: async () => {
            for (const id of Array.from(sessionTasks.keys())) {
                await flushSession(id)
            }

            if (indexDirty) {
                indexTask.cancel()
                await writeIndex()
            }

            await store.flush()
        }
    }
}

/** Tạo bản sao độc lập của một tin nhắn. */
function cloneMessage(message: StoredMessage): StoredMessage {
    return structuredClone(message)
}
