import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DEFAULT_SESSION_TITLE } from '@/shared/constants/session.constants'
import type { SessionsChangedEvent } from '@/shared/types/session'
import type { SessionIndexEntry } from '@/shared/validators/session.schema'
import { createChatRepository, type ChatRepository } from '@main/services/storage/chat.repository'
import { createJsonFileStore } from '@main/services/storage/json.file-store'
import { silentLogger } from '@main/services/logger/logger.service'
import { createSessionService, type SessionService } from '@main/services/storage/session.service'
import {
    clearSessionDeleteHooksForTests,
    registerSessionDeleteHook
} from '@main/services/storage/session-deletion.hooks'
import { resolveStorageRoot } from '@main/services/storage/storage.paths'
import {
    createStorageStatusTracker,
    type StorageStatusTracker
} from '@main/services/storage/storage.status'
import { createTempDir, removeTempDir } from '../mocks/temp-dir'

const AT = Date.parse('2026-01-02T03:04:05.000Z')
const SESSION_A = '11111111-1111-4111-8111-111111111111'
const SESSION_B = '22222222-2222-4222-8222-222222222222'
const MESSAGE_ID = '33333333-3333-4333-8333-333333333333'
const THIS_YEAR = '2026-01-02T03:04:05.000Z'

/** Tạo id UUID lần lượt từ danh sách định sẵn. */
function createIdGenerator(ids: readonly string[]): () => string {
    let index = 0
    return () => {
        const id = ids[index] ?? ids[ids.length - 1]
        index += 1
        return id
    }
}

/** Bối cảnh test: repository F4 thật trên thư mục tạm + service F5. */
interface Harness {
    repository: ChatRepository
    service: SessionService
    status: StorageStatusTracker
    advanceClock: (milliseconds: number) => void
    events: SessionsChangedEvent[]
    tempDirs: string[]
}

const tempDirs: string[] = []

afterEach(async () => {
    vi.useRealTimers()
    clearSessionDeleteHooksForTests()
    while (tempDirs.length > 0) {
        const dir = tempDirs.pop()
        if (dir) await removeTempDir(dir)
    }
})

async function createHarness(
    options: {
        createIds?: readonly string[]
        maxSessions?: number
        initialSessions?: SessionIndexEntry[]
    } = {}
): Promise<Harness> {
    const userDataDir = await createTempDir()
    tempDirs.push(userDataDir)

    const dataDir = resolveStorageRoot(userDataDir)
    const status = createStorageStatusTracker()
    const store = createJsonFileStore({ rootDir: dataDir, logger: silentLogger, startedAt: 0 })

    let clock = AT
    const repository = createChatRepository({
        store,
        status,
        logger: silentLogger,
        now: () => clock,
        sessionWriteDebounceMs: 10,
        sessionWriteMaxWaitMs: 40,
        indexWriteDebounceMs: 10,
        indexWriteMaxWaitMs: 40
    })
    repository.initialize({ sessions: options.initialSessions ?? [] })

    const service = createSessionService({
        repository,
        isStorageReadOnly: () => status.snapshot().readOnly,
        createId: createIdGenerator(
            options.createIds ?? [SESSION_A, SESSION_B, '44444444-4444-4444-8444-444444444444']
        ),
        maxSessions: options.maxSessions
    })

    const events: SessionsChangedEvent[] = []
    service.onChange((event) => events.push(event))

    return {
        repository,
        service,
        status,
        advanceClock: (milliseconds) => {
            clock += milliseconds
        },
        events,
        tempDirs
    }
}

describe('session service', () => {
    beforeEach(() => {
        vi.useFakeTimers()
    })

    it('tạo session với id do Main sinh và tiêu đề mặc định', async () => {
        const harness = await createHarness()

        const result = await harness.service.create()

        expect(result.ok).toBe(true)
        if (!result.ok) return
        expect(result.data.session).toMatchObject({
            id: SESSION_A,
            title: DEFAULT_SESSION_TITLE,
            messageCount: 0
        })
        expect(harness.service.list()).toHaveLength(1)
        expect(harness.events).toEqual([{ type: 'upserted', session: result.data.session }])
    })

    it('sắp xếp theo updatedAt, createdAt rồi id (D1)', async () => {
        const sameTime = THIS_YEAR
        const initialSessions: SessionIndexEntry[] = [
            {
                id: SESSION_B,
                title: 'B',
                createdAt: sameTime,
                updatedAt: sameTime,
                messageCount: 0
            },
            {
                id: SESSION_A,
                title: 'A',
                createdAt: sameTime,
                updatedAt: sameTime,
                messageCount: 0
            }
        ]
        const harness = await createHarness({ initialSessions })

        expect(harness.service.list().map((entry) => entry.id)).toEqual([SESSION_A, SESSION_B])
    })

    it('đổi tên làm session nổi lên đầu và phát đúng một sự kiện', async () => {
        const harness = await createHarness({ createIds: [SESSION_A, SESSION_B] })
        await harness.service.create()
        harness.advanceClock(1_000)
        await harness.service.create()
        harness.events.length = 0

        harness.advanceClock(1_000)
        const renamed = await harness.service.rename(SESSION_A, '  Tên mới  ')

        expect(renamed.ok).toBe(true)
        if (!renamed.ok) return
        expect(renamed.data.session.title).toBe('Tên mới')
        expect(harness.service.list()[0].id).toBe(SESSION_A)
        expect(harness.events).toEqual([{ type: 'upserted', session: renamed.data.session }])
    })

    it('không phát sự kiện khi đổi tên thành đúng tên cũ', async () => {
        const harness = await createHarness()
        await harness.service.create()
        harness.events.length = 0

        const result = await harness.service.rename(SESSION_A, DEFAULT_SESSION_TITLE)

        expect(result.ok).toBe(true)
        expect(harness.events).toEqual([])
    })

    it('làm sạch tiêu đề trước khi lưu và từ chối tiêu đề không hợp lệ', async () => {
        const harness = await createHarness()
        await harness.service.create()

        const cleaned = await harness.service.rename(SESSION_A, '\u202E  Xin   chào  \n')
        expect(cleaned.ok).toBe(true)
        if (!cleaned.ok) return
        expect(cleaned.data.session.title).toBe('Xin chào')

        const empty = await harness.service.rename(SESSION_A, '   ')
        expect(empty).toMatchObject({ ok: false, error: { code: 'INVALID_TITLE' } })

        const tooLong = await harness.service.rename(SESSION_A, 'a'.repeat(201))
        expect(tooLong).toMatchObject({ ok: false, error: { code: 'INVALID_TITLE' } })
    })

    it('trả SESSION_NOT_FOUND cho get/rename session không tồn tại', async () => {
        const harness = await createHarness()

        expect(await harness.service.get(SESSION_A)).toMatchObject({
            ok: false,
            error: { code: 'SESSION_NOT_FOUND' }
        })
        expect(await harness.service.rename(SESSION_A, 'x')).toMatchObject({
            ok: false,
            error: { code: 'SESSION_NOT_FOUND' }
        })
    })

    it('get trả session đọc được (chỉ đọc) và không lộ dữ liệu thừa', async () => {
        const harness = await createHarness()
        await harness.service.create()
        await harness.repository.appendMessage(SESSION_A, {
            id: MESSAGE_ID,
            role: 'user',
            content: 'Xin chào',
            status: 'complete',
            createdAt: THIS_YEAR
        })

        const result = await harness.service.get(SESSION_A)

        expect(result.ok).toBe(true)
        if (!result.ok) return
        expect(result.data.session.messages).toHaveLength(1)
        expect(result.data.session.id).toBe(SESSION_A)
    })

    it('xóa session: idempotent và chỉ phát removed khi thật sự có session', async () => {
        const harness = await createHarness()
        await harness.service.create()
        harness.events.length = 0

        const first = await harness.service.remove(SESSION_A)
        const second = await harness.service.remove(SESSION_A)

        expect(first).toEqual({ ok: true, data: { id: SESSION_A } })
        expect(second).toEqual({ ok: true, data: { id: SESSION_A } })
        expect(harness.events).toEqual([{ type: 'removed', id: SESSION_A }])
        expect(harness.service.list()).toEqual([])
    })

    it('chặn tạo khi chạm trần session (D8)', async () => {
        const harness = await createHarness({ maxSessions: 1 })
        await harness.service.create()

        const second = await harness.service.create()

        expect(second).toMatchObject({ ok: false, error: { code: 'SESSION_LIMIT_REACHED' } })
        expect(harness.service.list()).toHaveLength(1)
    })

    it('từ chối mọi thao tác ghi khi kho chỉ đọc (D9)', async () => {
        const harness = await createHarness()
        await harness.service.create()
        harness.status.markReadOnly('sessions/index.json')

        expect(await harness.service.create()).toMatchObject({
            ok: false,
            error: { code: 'STORAGE_READ_ONLY' }
        })
        expect(await harness.service.rename(SESSION_A, 'x')).toMatchObject({
            ok: false,
            error: { code: 'STORAGE_READ_ONLY' }
        })
        expect(await harness.service.remove(SESSION_A)).toMatchObject({
            ok: false,
            error: { code: 'STORAGE_READ_ONLY' }
        })
        expect(await harness.service.maybeAutoTitle(SESSION_A, 'Xin chào')).toMatchObject({
            ok: false,
            error: { code: 'STORAGE_READ_ONLY' }
        })
    })

    it('tuần tự hóa rename chạy chồng delete trên cùng một id', async () => {
        const harness = await createHarness()
        await harness.service.create()
        harness.events.length = 0

        const rename = harness.service.rename(SESSION_A, 'Mới')
        const remove = harness.service.remove(SESSION_A)

        const [renameResult, removeResult] = await Promise.all([rename, remove])

        expect(renameResult.ok).toBe(true)
        expect(removeResult.ok).toBe(true)
        expect(harness.service.list()).toEqual([])
        expect(harness.events.map((event) => event.type)).toEqual(['upserted', 'removed'])
    })

    it('rename gọi sau delete trả SESSION_NOT_FOUND (thứ tự xác định)', async () => {
        const harness = await createHarness()
        await harness.service.create()

        const remove = harness.service.remove(SESSION_A)
        const rename = harness.service.rename(SESSION_A, 'Mới')

        const [removeResult, renameResult] = await Promise.all([remove, rename])

        expect(removeResult.ok).toBe(true)
        expect(renameResult).toMatchObject({ ok: false, error: { code: 'SESSION_NOT_FOUND' } })
    })

    it('hai lần tạo với cùng id cho kết quả xác định, không crash', async () => {
        const harness = await createHarness({ createIds: [SESSION_A, SESSION_A] })

        const first = await harness.service.create()
        const second = await harness.service.create()

        expect(first.ok).toBe(true)
        expect(second).toMatchObject({ ok: false, error: { code: 'INVALID_INPUT' } })
        expect(harness.service.list()).toHaveLength(1)
    })

    it('auto-title chỉ chạy khi tiêu đề mặc định và session chưa có tin nhắn (D5)', async () => {
        const harness = await createHarness()
        await harness.service.create()
        harness.events.length = 0

        const titled = await harness.service.maybeAutoTitle(
            SESSION_A,
            '## Giải thích async/await trong JavaScript'
        )

        expect(titled.ok).toBe(true)
        if (!titled.ok) return
        expect(titled.data?.session.title).toBe('Giải thích async/await trong JavaScript')
        expect(harness.events).toEqual([{ type: 'upserted', session: titled.data?.session }])

        // Lần thứ hai: tiêu đề không còn là mặc định nên không đổi.
        const again = await harness.service.maybeAutoTitle(SESSION_A, 'Một nội dung khác')
        expect(again).toEqual({ ok: true, data: null })
        expect(harness.events).toHaveLength(1)
    })

    it('auto-title không chạy khi người dùng đã đổi tên hoặc session đã có tin nhắn', async () => {
        const harness = await createHarness()
        await harness.service.create()
        await harness.service.rename(SESSION_A, 'Tên người dùng')
        harness.events.length = 0

        expect(await harness.service.maybeAutoTitle(SESSION_A, 'Xin chào')).toEqual({
            ok: true,
            data: null
        })

        const fresh = await createHarness({ createIds: [SESSION_B] })
        await fresh.service.create()
        await fresh.repository.appendMessage(SESSION_B, {
            id: MESSAGE_ID,
            role: 'user',
            content: 'Đã có tin nhắn',
            status: 'complete',
            createdAt: THIS_YEAR
        })
        fresh.events.length = 0

        expect(await fresh.service.maybeAutoTitle(SESSION_B, 'Xin chào')).toEqual({
            ok: true,
            data: null
        })
        expect(fresh.events).toEqual([])
    })

    it('auto-title không đổi khi tin nhắn không có nội dung có nghĩa', async () => {
        const harness = await createHarness()
        await harness.service.create()
        harness.events.length = 0

        expect(await harness.service.maybeAutoTitle(SESSION_A, '!!!')).toEqual({
            ok: true,
            data: null
        })
        expect(harness.events).toEqual([])
    })

    it('người dùng đổi tên đúng bằng tiêu đề mặc định thì vẫn có thể bị auto-title thay (D5)', async () => {
        const harness = await createHarness()
        await harness.service.create()
        await harness.service.rename(SESSION_A, DEFAULT_SESSION_TITLE)

        const titled = await harness.service.maybeAutoTitle(SESSION_A, 'Nội dung đầu tiên')

        expect(titled.ok).toBe(true)
        if (!titled.ok) return
        expect(titled.data?.session.title).toBe('Nội dung đầu tiên')
    })

    it('phát reloaded khi index được dựng lại', () => {
        return createHarness().then((harness) => {
            harness.events.length = 0

            harness.service.notifyIndexReloaded()

            expect(harness.events).toEqual([{ type: 'reloaded' }])
        })
    })

    it('xóa session rồi updateMessage muộn trả lỗi chuẩn hóa (tài liệu hóa D7)', async () => {
        const harness = await createHarness()
        await harness.service.create()
        await harness.service.remove(SESSION_A)

        const lateUpdate = await harness.repository.updateMessage(SESSION_A, MESSAGE_ID, {
            content: 'muộn'
        })

        expect(lateUpdate).toMatchObject({ ok: false, error: { code: 'STORAGE_NOT_FOUND' } })
    })

    it('listener lỗi không làm hỏng Main và không chặn listener khác', async () => {
        const harness = await createHarness()
        const received: SessionsChangedEvent[] = []
        harness.service.onChange(() => {
            throw new Error('listener hỏng')
        })
        harness.service.onChange((event) => received.push(event))

        await harness.service.create()

        expect(received).toHaveLength(1)
    })

    it('chạy hook xóa session trước khi xóa và truyền đúng id', async () => {
        const harness = await createHarness()
        await harness.service.create()

        const calls: string[] = []
        let existedDuringHook = false
        registerSessionDeleteHook((sessionId) => {
            calls.push(sessionId)
            existedDuringHook = harness.service.list().some((entry) => entry.id === sessionId)
        })

        const result = await harness.service.remove(SESSION_A)

        expect(result.ok).toBe(true)
        expect(calls).toEqual([SESSION_A])
        expect(existedDuringHook).toBe(true)
        expect(harness.service.list()).toEqual([])
    })

    it('hook xóa session lỗi không chặn việc xóa', async () => {
        const harness = await createHarness()
        await harness.service.create()

        registerSessionDeleteHook(() => {
            throw new Error('hook hỏng')
        })

        const result = await harness.service.remove(SESSION_A)

        expect(result.ok).toBe(true)
        expect(harness.service.list()).toEqual([])
    })
})
