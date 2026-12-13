import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createChatRepository, type ChatRepository } from '@main/services/storage/chat.repository'
import { createJsonFileStore, type JsonFileStore } from '@main/services/storage/json.file-store'
import { silentLogger } from '@main/services/logger/logger.service'
import { sessionFileKey, resolveStorageRoot } from '@main/services/storage/storage.paths'
import {
    createStorageStatusTracker,
    type StorageStatusTracker
} from '@main/services/storage/storage.status'
import { FakeStorageFs } from '../mocks/storage-fs'
import { createTempDir, removeTempDir } from '../mocks/temp-dir'
import type { StoredMessage, StoredSession } from '@/shared/validators/session.schema'
import { SESSION_INDEX_SCHEMA_VERSION } from '@/shared/validators/session.schema'

const SESSION_A = '11111111-1111-4111-8111-111111111111'
const SESSION_B = '22222222-2222-4222-8222-222222222222'
const MESSAGE_A = '33333333-3333-4333-8333-333333333333'
const MESSAGE_B = '44444444-4444-4444-8444-444444444444'
const AT = '2026-01-02T03:04:05.000Z'

/** Tạo tin nhắn hợp lệ. */
function createMessage(id: string, overrides: Partial<StoredMessage> = {}): StoredMessage {
    return {
        id,
        role: 'user',
        content: 'Xin chào',
        status: 'complete',
        createdAt: AT,
        ...overrides
    }
}

/** Bối cảnh repository dùng fs thật trên thư mục tạm. */
interface Harness {
    dataDir: string
    userDataDir: string
    repository: ChatRepository
    status: StorageStatusTracker
    store: JsonFileStore
    advanceClock: (ms: number) => void
}

const tempDirs: string[] = []

afterEach(async () => {
    vi.useRealTimers()
    while (tempDirs.length > 0) {
        const dir = tempDirs.pop()
        if (dir) await removeTempDir(dir)
    }
})

async function createHarness(
    overrides: {
        maxMessagesPerSession?: number
        maxCachedSessions?: number
    } = {}
): Promise<Harness> {
    const userDataDir = await createTempDir()
    tempDirs.push(userDataDir)

    const dataDir = resolveStorageRoot(userDataDir)
    const status = createStorageStatusTracker()
    const store = createJsonFileStore({ rootDir: dataDir, logger: silentLogger, startedAt: 0 })

    let clock = Date.parse(AT)
    const repository = createChatRepository({
        store,
        status,
        logger: silentLogger,
        now: () => clock,
        sessionWriteDebounceMs: 20,
        sessionWriteMaxWaitMs: 60,
        indexWriteDebounceMs: 20,
        indexWriteMaxWaitMs: 60,
        maxMessagesPerSession: overrides.maxMessagesPerSession,
        maxCachedSessions: overrides.maxCachedSessions
    })
    repository.initialize({ sessions: [] })

    return {
        dataDir,
        userDataDir,
        repository,
        status,
        store,
        advanceClock: (ms: number) => {
            clock += ms
        }
    }
}

/** Đọc JSON file session đã ghi. */
async function readSession(harness: Harness, id: string): Promise<StoredSession> {
    const raw = await readFile(path.join(harness.dataDir, 'sessions', `${id}.json`), 'utf8')
    return JSON.parse(raw) as StoredSession
}

/** Đọc index đã ghi. */
async function readIndex(harness: Harness): Promise<{
    schemaVersion: number
    sessions: Array<{ id: string; messageCount: number; updatedAt: string; title: string }>
}> {
    const raw = await readFile(path.join(harness.dataDir, 'sessions', 'index.json'), 'utf8')
    return JSON.parse(raw)
}

describe('chat repository', () => {
    beforeEach(() => {
        vi.useFakeTimers()
    })

    it('tạo session: ghi file và index ngay, nội dung đúng schema', async () => {
        const harness = await createHarness()

        const result = await harness.repository.createSession({
            id: SESSION_A,
            title: '  Trò chuyện mới  '
        })

        expect(result.ok).toBe(true)
        if (!result.ok) return
        expect(result.data).toMatchObject({
            id: SESSION_A,
            title: 'Trò chuyện mới',
            messageCount: 0
        })

        const stored = await readSession(harness, SESSION_A)
        expect(stored).toMatchObject({
            schemaVersion: 1,
            id: SESSION_A,
            title: 'Trò chuyện mới',
            messages: []
        })
        expect((await readIndex(harness)).sessions).toHaveLength(1)
    })

    it('từ chối tạo session với id không phải UUID hoặc tiêu đề không hợp lệ', async () => {
        const harness = await createHarness()

        expect((await harness.repository.createSession({ id: '../x', title: 'x' })).ok).toBe(false)
        expect((await harness.repository.createSession({ id: SESSION_A, title: '   ' })).ok).toBe(
            false
        )
        expect(
            (
                await harness.repository.createSession({
                    id: SESSION_A,
                    title: 'x'.repeat(201)
                })
            ).ok
        ).toBe(false)
        expect(harness.repository.listSessions()).toEqual([])
    })

    it('từ chối tạo trùng id', async () => {
        const harness = await createHarness()
        await harness.repository.createSession({ id: SESSION_A, title: 'A' })

        const duplicate = await harness.repository.createSession({ id: SESSION_A, title: 'B' })

        expect(duplicate).toMatchObject({ ok: false, error: { code: 'INVALID_INPUT' } })
    })

    it('đổi tên: cập nhật file, index và updatedAt', async () => {
        const harness = await createHarness()
        await harness.repository.createSession({ id: SESSION_A, title: 'Cũ' })
        harness.advanceClock(1_000)

        const renamed = await harness.repository.renameSession(SESSION_A, '  Mới  ')

        expect(renamed.ok).toBe(true)
        if (!renamed.ok) return
        expect(renamed.data.title).toBe('Mới')
        expect(renamed.data.updatedAt).not.toBe(AT)

        const stored = await readSession(harness, SESSION_A)
        expect(stored.title).toBe('Mới')
        expect((await readIndex(harness)).sessions[0].title).toBe('Mới')
    })

    it('không đổi updatedAt khi đổi tên thành đúng tiêu đề cũ', async () => {
        const harness = await createHarness()
        const created = await harness.repository.createSession({
            id: SESSION_A,
            title: 'Giữ nguyên'
        })
        if (!created.ok) throw new Error('setup failed')

        const renamed = await harness.repository.renameSession(SESSION_A, 'Giữ nguyên')

        expect(renamed.ok).toBe(true)
        if (!renamed.ok) return
        expect(renamed.data.updatedAt).toBe(created.data.updatedAt)
    })

    it('xóa session: bỏ file và entry trong index, chịu được file đã mất', async () => {
        const harness = await createHarness()
        await harness.repository.createSession({ id: SESSION_A, title: 'A' })
        await harness.repository.createSession({ id: SESSION_B, title: 'B' })

        const deleted = await harness.repository.deleteSession(SESSION_A)
        expect(deleted.ok).toBe(true)
        expect(await harness.repository.getSession(SESSION_A)).toEqual({ ok: true, data: null })
        expect((await readIndex(harness)).sessions.map((entry) => entry.id)).toEqual([SESSION_B])

        const again = await harness.repository.deleteSession(SESSION_A)
        expect(again.ok).toBe(true)
    })

    it('thêm tin nhắn: giữ đúng thứ tự và cập nhật messageCount của index', async () => {
        const harness = await createHarness()
        await harness.repository.createSession({ id: SESSION_A, title: 'A' })

        await harness.repository.appendMessage(
            SESSION_A,
            createMessage(MESSAGE_A, { content: 'một' })
        )
        await harness.repository.appendMessage(
            SESSION_A,
            createMessage(MESSAGE_B, { role: 'assistant', content: 'hai', status: 'complete' })
        )

        const session = await harness.repository.getSession(SESSION_A)
        expect(session.ok).toBe(true)
        if (!session.ok || !session.data) return
        expect(session.data.messages.map((message) => message.content)).toEqual(['một', 'hai'])

        const entry = harness.repository.listSessions().find((item) => item.id === SESSION_A)
        expect(entry?.messageCount).toBe(2)
    })

    it('từ chối tin nhắn sai schema, trùng id hoặc quá giới hạn số lượng', async () => {
        const harness = await createHarness({ maxMessagesPerSession: 1 })
        await harness.repository.createSession({ id: SESSION_A, title: 'A' })

        const invalidId = await harness.repository.appendMessage(
            SESSION_A,
            createMessage('not-a-uuid')
        )
        expect(invalidId).toMatchObject({ ok: false, error: { code: 'INVALID_INPUT' } })

        const tooLong = await harness.repository.appendMessage(
            SESSION_A,
            createMessage(MESSAGE_A, { content: 'x'.repeat(200_001) })
        )
        expect(tooLong).toMatchObject({ ok: false, error: { code: 'INVALID_INPUT' } })

        expect(
            (await harness.repository.appendMessage(SESSION_A, createMessage(MESSAGE_A))).ok
        ).toBe(true)

        const duplicate = await harness.repository.appendMessage(
            SESSION_A,
            createMessage(MESSAGE_A)
        )
        expect(duplicate).toMatchObject({ ok: false, error: { code: 'INVALID_INPUT' } })

        const overLimit = await harness.repository.appendMessage(
            SESSION_A,
            createMessage(MESSAGE_B)
        )
        expect(overLimit).toMatchObject({ ok: false, error: { code: 'STORAGE_LIMIT_EXCEEDED' } })
    })

    it('cập nhật tin nhắn: chỉ các field cho phép, có kiểm tra tồn tại', async () => {
        const harness = await createHarness()
        await harness.repository.createSession({ id: SESSION_A, title: 'A' })
        await harness.repository.appendMessage(SESSION_A, createMessage(MESSAGE_A))

        const updated = await harness.repository.updateMessage(SESSION_A, MESSAGE_A, {
            content: 'Nội dung mới',
            status: 'complete',
            finishReason: 'stop',
            usage: { totalTokens: 12 }
        })

        expect(updated.ok).toBe(true)
        if (!updated.ok) return
        expect(updated.data).toMatchObject({
            content: 'Nội dung mới',
            finishReason: 'stop',
            usage: { totalTokens: 12 }
        })

        const unknown = await harness.repository.updateMessage(SESSION_A, MESSAGE_B, {
            content: 'x'
        })
        expect(unknown).toMatchObject({ ok: false, error: { code: 'STORAGE_NOT_FOUND' } })

        const forbidden = await harness.repository.updateMessage(SESSION_A, MESSAGE_A, {
            role: 'assistant'
        } as never)
        expect(forbidden).toMatchObject({ ok: false, error: { code: 'INVALID_INPUT' } })
    })

    it('không đổi updatedAt khi patch không thay đổi gì', async () => {
        const harness = await createHarness()
        const created = await harness.repository.createSession({ id: SESSION_A, title: 'A' })
        if (!created.ok) throw new Error('setup failed')
        await harness.repository.appendMessage(SESSION_A, createMessage(MESSAGE_A))
        const before = (await harness.repository.getSession(SESSION_A)) as {
            ok: true
            data: StoredSession
        }
        harness.advanceClock(5_000)

        await harness.repository.updateMessage(SESSION_A, MESSAGE_A, { content: 'Xin chào' })

        const after = (await harness.repository.getSession(SESSION_A)) as {
            ok: true
            data: StoredSession
        }
        expect(after.data.updatedAt).toBe(before.data.updatedAt)
    })

    it('debounce: nhiều cập nhật streaming chỉ ghi file session một lần', async () => {
        const harness = await createHarness()
        await harness.repository.createSession({ id: SESSION_A, title: 'A' })

        const writeSpy = vi.spyOn(harness.store, 'writeJson')

        await harness.repository.appendMessage(
            SESSION_A,
            createMessage(MESSAGE_A, { role: 'assistant', status: 'streaming', content: '' })
        )
        await harness.repository.updateMessage(SESSION_A, MESSAGE_A, { content: 'a' })
        await harness.repository.updateMessage(SESSION_A, MESSAGE_A, { content: 'ab' })

        await vi.advanceTimersByTimeAsync(25)
        await harness.store.flush()

        const sessionWrites = writeSpy.mock.calls.filter(
            ([key]) => key === sessionFileKey(SESSION_A)
        )
        expect(sessionWrites).toHaveLength(1)
        expect((await readSession(harness, SESSION_A)).messages[0].content).toBe('ab')
    })

    it('max wait: stream liên tục vẫn buộc ghi trong khoảng trần chờ', async () => {
        const harness = await createHarness()
        await harness.repository.createSession({ id: SESSION_A, title: 'A' })
        await harness.repository.appendMessage(
            SESSION_A,
            createMessage(MESSAGE_A, { role: 'assistant', status: 'streaming', content: '' })
        )

        const writeSpy = vi.spyOn(harness.store, 'writeJson')
        writeSpy.mockClear()

        // Mỗi 10 ms thêm một ký tự; trần chờ là 60 ms nên phải có ít nhất một lần ghi.
        for (let index = 0; index < 10; index += 1) {
            await harness.repository.updateMessage(SESSION_A, MESSAGE_A, {
                content: 'x'.repeat(index + 1)
            })
            await vi.advanceTimersByTimeAsync(10)
        }

        const sessionWrites = writeSpy.mock.calls.filter(
            ([key]) => key === sessionFileKey(SESSION_A)
        )
        expect(sessionWrites.length).toBeGreaterThan(0)
    })

    it('trạng thái kết thúc được ghi ngay, không cần chờ debounce', async () => {
        const harness = await createHarness()
        await harness.repository.createSession({ id: SESSION_A, title: 'A' })
        await harness.repository.appendMessage(
            SESSION_A,
            createMessage(MESSAGE_A, { role: 'assistant', status: 'streaming', content: 'dở' })
        )

        const updated = await harness.repository.updateMessage(SESSION_A, MESSAGE_A, {
            status: 'complete'
        })

        expect(updated.ok).toBe(true)
        const stored = await readSession(harness, SESSION_A)
        expect(stored.messages[0].status).toBe('complete')
    })

    it('flushAll ghi mọi thay đổi đang chờ', async () => {
        const harness = await createHarness()
        await harness.repository.createSession({ id: SESSION_A, title: 'A' })
        await harness.repository.appendMessage(
            SESSION_A,
            createMessage(MESSAGE_A, { role: 'assistant', status: 'streaming', content: 'dở' })
        )

        await harness.repository.flushAll()

        const stored = await readSession(harness, SESSION_A)
        expect(stored.messages).toHaveLength(1)
        expect(stored.messages[0].content).toBe('dở')
    })

    it('từ chối ghi khi file thuộc phiên bản mới hơn', async () => {
        const harness = await createHarness()
        harness.status.markReadOnly(sessionFileKey(SESSION_A))
        harness.repository.initialize({
            sessions: [
                {
                    id: SESSION_A,
                    title: 'Mới hơn',
                    createdAt: AT,
                    updatedAt: AT,
                    messageCount: 0
                }
            ]
        })

        const append = await harness.repository.appendMessage(SESSION_A, createMessage(MESSAGE_A))
        expect(append).toMatchObject({ ok: false, error: { code: 'STORAGE_READ_ONLY' } })

        const rename = await harness.repository.renameSession(SESSION_A, 'x')
        expect(rename).toMatchObject({ ok: false, error: { code: 'STORAGE_READ_ONLY' } })

        const removed = await harness.repository.deleteSession(SESSION_A)
        expect(removed).toMatchObject({ ok: false, error: { code: 'STORAGE_READ_ONLY' } })
    })

    it('trả DANH SÁCH theo thứ tự đã lưu và getSession null với id lạ', async () => {
        const harness = await createHarness()
        await harness.repository.createSession({ id: SESSION_B, title: 'B' })
        await harness.repository.createSession({ id: SESSION_A, title: 'A' })

        expect(harness.repository.listSessions().map((entry) => entry.id)).toEqual([
            SESSION_B,
            SESSION_A
        ])
        expect(await harness.repository.getSession('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa')).toEqual(
            { ok: true, data: null }
        )
        expect(await harness.repository.getSession('../etc/passwd')).toMatchObject({
            ok: false,
            error: { code: 'INVALID_INPUT' }
        })
    })

    it('giữ nguyên unicode qua vòng ghi/đọc', async () => {
        const harness = await createHarness()
        const content = 'Tiếng Việt — 你好 🚀 \n dòng hai'
        await harness.repository.createSession({ id: SESSION_A, title: 'Tiêu đề có dấu — 你好' })
        await harness.repository.appendMessage(
            SESSION_A,
            createMessage(MESSAGE_A, { content, reasoning: 'Suy luận — 🚀' })
        )
        await harness.repository.flushAll()

        const stored = await readSession(harness, SESSION_A)
        expect(stored.title).toBe('Tiêu đề có dấu — 你好')
        expect(stored.messages[0]).toEqual({
            ...createMessage(MESSAGE_A, { content, reasoning: 'Suy luận — 🚀' })
        })
    })

    it('index và file session luôn khớp updatedAt/messageCount', async () => {
        const harness = await createHarness()
        await harness.repository.createSession({ id: SESSION_A, title: 'A' })
        await harness.repository.appendMessage(SESSION_A, createMessage(MESSAGE_A))
        await harness.repository.flushAll()

        const stored = await readSession(harness, SESSION_A)
        const index = await readIndex(harness)
        const entry = index.sessions.find((item) => item.id === SESSION_A)

        expect(index.schemaVersion).toBe(SESSION_INDEX_SCHEMA_VERSION)
        expect(entry?.messageCount).toBe(stored.messages.length)
        expect(entry?.updatedAt).toBe(stored.updatedAt)
    })

    it('giữ dữ liệu trong bộ nhớ khi ghi đĩa thất bại và bật cờ writeHealthy', async () => {
        const fakeFs = new FakeStorageFs()
        const dataDir = path.resolve('fake-repository-root')
        const status = createStorageStatusTracker()
        const store = createJsonFileStore({
            rootDir: dataDir,
            fs: fakeFs,
            logger: silentLogger,
            startedAt: 0,
            onWriteFailure: (reason, key) => status.markWriteFailure(reason, key),
            onWriteSuccess: (key) => status.markWriteSuccess(key)
        })
        const repository = createChatRepository({
            store,
            status,
            logger: silentLogger,
            sessionWriteDebounceMs: 20,
            sessionWriteMaxWaitMs: 60
        })
        repository.initialize({ sessions: [] })

        await repository.createSession({ id: SESSION_A, title: 'A' })
        fakeFs.writeFailure = 'ENOSPC'

        const appended = await repository.appendMessage(
            SESSION_A,
            createMessage(MESSAGE_A, { status: 'complete' })
        )

        expect(appended.ok).toBe(true)
        expect(status.snapshot().writeHealthy).toBe(false)
        expect(status.snapshot().notices.map((notice) => notice.kind)).toContain('WRITE_FAILING')

        const session = await repository.getSession(SESSION_A)
        expect(session.ok).toBe(true)
        if (!session.ok || !session.data) return
        expect(session.data.messages).toHaveLength(1)
    })
})
