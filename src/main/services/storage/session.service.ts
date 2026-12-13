import { randomUUID } from 'node:crypto'
import {
    DEFAULT_SESSION_TITLE,
    MAX_SESSIONS
} from '../../../renderer/src/shared/constants/session.constants'
import type { AppErrorCode, Result } from '../../../renderer/src/shared/types/result'
import type { SessionsChangedEvent } from '../../../renderer/src/shared/types/session'
import type {
    SessionIndexEntry,
    StoredSession
} from '../../../renderer/src/shared/validators/session.schema'
import { fail, ok } from '../../../renderer/src/shared/utils/result'
import { sortSessionsByActivity } from '../../../renderer/src/shared/utils/sessionOrder'
import { validateSessionTitle } from '../../../renderer/src/shared/utils/sessionTitle'
import { deriveTitle } from './auto-title'
import type { ChatRepository } from './chat.repository'
import { createKeyedLock } from './keyed-lock'
import { runSessionDeleteHooks } from './session-deletion.hooks'
import {
    INVALID_INPUT_MESSAGE,
    INVALID_TITLE_MESSAGE,
    SESSION_LIMIT_REACHED_MESSAGE,
    SESSION_NOT_FOUND_MESSAGE,
    STORAGE_LIMIT_EXCEEDED_MESSAGE,
    STORAGE_READ_FAILED_MESSAGE,
    STORAGE_READ_ONLY_MESSAGE,
    STORAGE_WRITE_FAILED_MESSAGE,
    UNEXPECTED_ERROR_MESSAGE
} from './storage.constants'

/**
 * Service session của Main (F5) — lớp nghiệp vụ mỏng trên repository của F4.
 *
 * Trách nhiệm:
 * - Sắp xếp danh sách theo D1 (`updatedAt` → `createdAt` → `id`).
 * - Tạo session với id UUID do Main sinh và tiêu đề mặc định của D4.
 * - Validate/làm sạch tiêu đề trước khi ghi (D5, `INVALID_TITLE`).
 * - Chặn khi kho ở chế độ chỉ đọc (D9) hoặc chạm trần số session (D8).
 * - Tuần tự hóa thao tác trên cùng một id (rename chạy chồng delete vẫn xác định).
 * - Phát sự kiện thay đổi tối thiểu (index entry, không có nội dung tin nhắn).
 * - Cung cấp `maybeAutoTitle` cho F6; KHÔNG tự gọi nó ở F5.
 *
 * Service không biết đường dẫn file, không tự đọc/ghi đĩa: mọi persistence nằm ở F4.
 */

/** Tùy chọn tạo service. */
export interface SessionServiceOptions {
    /** Repository chat của F4. */
    repository: ChatRepository
    /** Kho đang ở chế độ chỉ đọc (F4 báo) — khi đó mọi thao tác ghi bị từ chối. */
    isStorageReadOnly?: () => boolean
    /** Sinh id session; mặc định `randomUUID` của Node. */
    createId?: () => string
    /** Trần số session; mặc định theo hằng số F5. */
    maxSessions?: number
}

/** Hợp đồng của service session (dùng bởi IPC và F6). */
export interface SessionService {
    /** Danh sách session đã sắp xếp theo D1. */
    list: () => SessionIndexEntry[]
    /** Tạo session mới với id do Main sinh và tiêu đề mặc định. */
    create: () => Promise<Result<{ session: SessionIndexEntry }>>
    /** Đổi tên session (đã làm sạch/validate). */
    rename: (id: string, title: string) => Promise<Result<{ session: SessionIndexEntry }>>
    /** Xóa session; id không tồn tại vẫn trả thành công (idempotent) và không phát sự kiện. */
    remove: (id: string) => Promise<Result<{ id: string }>>
    /** Đọc một session đầy đủ (chỉ đọc, F6 dùng để tải tin nhắn). */
    get: (id: string) => Promise<Result<{ session: StoredSession }>>
    /**
     * Sinh tiêu đề từ tin nhắn đầu tiên nếu đủ điều kiện D5.
     *
     * F6 gọi TRƯỚC khi append tin nhắn đầu tiên (để session còn 0 tin nhắn) và truyền nội dung tin
     * nhắn đầu tiên của người dùng. Kết quả `null` nghĩa là giữ tiêu đề mặc định.
     */
    maybeAutoTitle: (
        sessionId: string,
        firstUserMessageText: string
    ) => Promise<Result<{ session: SessionIndexEntry } | null>>
    /** Phát `reloaded` để Renderer tải lại danh sách (gọi sau khi index được dựng lại). */
    notifyIndexReloaded: () => void
    /** Đăng ký nhận sự kiện thay đổi; trả hàm gỡ đăng ký. */
    onChange: (listener: (event: SessionsChangedEvent) => void) => () => void
}

/** Thông điệp an toàn theo mã lỗi đã chuẩn hóa. */
const MESSAGES_BY_CODE: Partial<Record<AppErrorCode, string>> = {
    INVALID_INPUT: INVALID_INPUT_MESSAGE,
    INVALID_TITLE: INVALID_TITLE_MESSAGE,
    SESSION_NOT_FOUND: SESSION_NOT_FOUND_MESSAGE,
    SESSION_LIMIT_REACHED: SESSION_LIMIT_REACHED_MESSAGE,
    STORAGE_READ_ONLY: STORAGE_READ_ONLY_MESSAGE,
    STORAGE_READ_FAILED: STORAGE_READ_FAILED_MESSAGE,
    STORAGE_WRITE_FAILED: STORAGE_WRITE_FAILED_MESSAGE,
    STORAGE_LIMIT_EXCEEDED: STORAGE_LIMIT_EXCEEDED_MESSAGE
}

/** Tạo `Result` lỗi từ mã lỗi F4/F5 với message tiếng Việt an toàn. */
function failWithCode(code: AppErrorCode): Result<never> {
    return fail(code, MESSAGES_BY_CODE[code] ?? UNEXPECTED_ERROR_MESSAGE)
}

/** Chuyển mã lỗi của repository sang miền session rồi trả `Result` lỗi. */
function failFromRepository(code: AppErrorCode): Result<never> {
    if (code === 'STORAGE_NOT_FOUND') return fail('SESSION_NOT_FOUND', SESSION_NOT_FOUND_MESSAGE)
    return failWithCode(code)
}

/**
 * createSessionService
 *
 * Chức năng chính: tạo service session với phụ thuộc inject được.
 *
 * @param options Repository F4, cổng đọc-trạng-thái, nguồn id và trần session.
 * @returns Service dùng cho IPC handler và F6.
 *
 * @example
 * ```ts
 * const service = createSessionService({ repository, isStorageReadOnly: () => false })
 * await service.create()
 * ```
 */
export function createSessionService(options: SessionServiceOptions): SessionService {
    const {
        repository,
        isStorageReadOnly = () => false,
        createId = randomUUID,
        maxSessions = MAX_SESSIONS
    } = options

    const lock = createKeyedLock()
    const listeners = new Set<(event: SessionsChangedEvent) => void>()

    /** Phát sự kiện tới mọi listener đang đăng ký; listener lỗi không được làm hỏng Main. */
    function emit(event: SessionsChangedEvent): void {
        for (const listener of listeners) {
            try {
                listener(event)
            } catch {
                // Không log nội dung: listener chỉ là cầu nối IPC, lỗi của nó không mang dữ liệu.
            }
        }
    }

    /** Entry hiện tại của một session trong index (đọc từ bộ nhớ của repository). */
    function findEntry(id: string): SessionIndexEntry | undefined {
        return repository.listSessions().find((entry) => entry.id === id)
    }

    return {
        list: () => sortSessionsByActivity(repository.listSessions()),

        create: async () => {
            if (isStorageReadOnly()) return failWithCode('STORAGE_READ_ONLY')

            if (repository.listSessions().length >= maxSessions) {
                return failWithCode('SESSION_LIMIT_REACHED')
            }

            const id = createId()
            const created = await repository.createSession({ id, title: DEFAULT_SESSION_TITLE })
            if (!created.ok) return failFromRepository(created.error.code)

            emit({ type: 'upserted', session: created.data })
            return ok({ session: created.data })
        },

        rename: (id, title) =>
            lock.run(id, async () => {
                if (isStorageReadOnly()) return failWithCode('STORAGE_READ_ONLY')

                const validation = validateSessionTitle(title)
                if (!validation.ok) return fail('INVALID_TITLE', INVALID_TITLE_MESSAGE)

                const before = findEntry(id)
                const renamed = await repository.renameSession(id, validation.value)
                if (!renamed.ok) return failFromRepository(renamed.error.code)

                // Chỉ phát sự kiện khi thật sự có thay đổi (đổi tên thành đúng tên cũ là no-op).
                const unchanged =
                    before !== undefined &&
                    before.title === renamed.data.title &&
                    before.updatedAt === renamed.data.updatedAt

                if (!unchanged) emit({ type: 'upserted', session: renamed.data })
                return ok({ session: renamed.data })
            }),

        remove: (id) =>
            lock.run(id, async () => {
                if (isStorageReadOnly()) return failWithCode('STORAGE_READ_ONLY')

                // D7 (F6): hủy luồng đang chạy và chờ ghi trạng thái `interrupted` trước khi xóa.
                // Orchestrator KHÔNG giữ khóa chat khi gọi vào session service (auto-title chạy
                // trước khóa), nên thứ tự khóa session → chat là an toàn.
                await runSessionDeleteHooks(id)

                const existed = findEntry(id) !== undefined
                const removed = await repository.deleteSession(id)
                if (!removed.ok) return failFromRepository(removed.error.code)

                if (existed) emit({ type: 'removed', id })
                return ok({ id })
            }),

        get: async (id) => {
            const loaded = await repository.getSession(id)
            if (!loaded.ok) return failFromRepository(loaded.error.code)
            if (loaded.data === null) return fail('SESSION_NOT_FOUND', SESSION_NOT_FOUND_MESSAGE)
            return ok({ session: loaded.data })
        },

        maybeAutoTitle: (sessionId, firstUserMessageText) =>
            lock.run(sessionId, async () => {
                if (isStorageReadOnly()) return failWithCode('STORAGE_READ_ONLY')

                const loaded = await repository.getSession(sessionId)
                if (!loaded.ok) return failFromRepository(loaded.error.code)
                if (loaded.data === null) {
                    return fail('SESSION_NOT_FOUND', SESSION_NOT_FOUND_MESSAGE)
                }

                const session = loaded.data

                // D5: chỉ auto-title khi tiêu đề vẫn là mặc định và session chưa có tin nhắn nào.
                if (session.title !== DEFAULT_SESSION_TITLE) return ok(null)
                if (session.messages.length > 0) return ok(null)

                const derived = deriveTitle(firstUserMessageText)
                if (derived === null || derived === session.title) return ok(null)

                const renamed = await repository.renameSession(sessionId, derived)
                if (!renamed.ok) return failFromRepository(renamed.error.code)

                emit({ type: 'upserted', session: renamed.data })
                return ok({ session: renamed.data })
            }),

        notifyIndexReloaded: () => {
            emit({ type: 'reloaded' })
        },

        onChange: (listener) => {
            listeners.add(listener)
            return () => {
                listeners.delete(listener)
            }
        }
    }
}
