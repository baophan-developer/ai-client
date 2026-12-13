import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { GENERATION_DEFAULTS } from '@/shared/constants/generation.constants'
import type { Result } from '@/shared/types/result'
import type { StreamEvent } from '@/shared/types/stream'
import type { StreamTarget } from '@main/services/ai/stream.manager'
import type { ChatSendRequest } from '@/shared/validators/chat.schema'
import { ok } from '@/shared/utils/result'
import { createChatService } from '@main/services/chat/chat.service'
import { silentLogger } from '@main/services/logger/logger.service'
import { createChatRepository } from '@main/services/storage/chat.repository'
import { createJsonFileStore } from '@main/services/storage/json.file-store'
import { createSessionService } from '@main/services/storage/session.service'
import {
    clearSessionDeleteHooksForTests,
    registerSessionDeleteHook
} from '@main/services/storage/session-deletion.hooks'
import { createStorageStatusTracker } from '@main/services/storage/storage.status'
import { resolveStorageRoot } from '@main/services/storage/storage.paths'
import { createTempDir, removeTempDir } from '../mocks/temp-dir'

const AT = Date.parse('2026-01-02T03:04:05.000Z')

/** Manager giả: giữ target và phát `aborted` khi abort. */
function createManager(): {
    start: (input: {
        request: ChatSendRequest
        target: StreamTarget
    }) => Result<{ requestId: string }>
    abort: (input: { requestId: string; requesterId: number }) => void
    canStart: () => boolean
    emit: (event: StreamEvent) => void
} {
    let requestId = ''
    let startedTarget: StreamTarget | null = null

    return {
        start: (input) => {
            requestId = 'request-1'
            startedTarget = input.target
            input.target.onGone(() => undefined)
            return ok({ requestId })
        },
        abort: (input) => {
            startedTarget?.send('test:channel', {
                requestId: input.requestId || requestId,
                seq: 99,
                type: 'aborted'
            })
        },
        canStart: () => true,
        emit: (event) => startedTarget?.send('test:channel', event)
    }
}

describe('F6 chat + F5 delete integration (D7)', () => {
    const tempDirs: string[] = []

    beforeEach(() => {
        clearSessionDeleteHooksForTests()
    })

    afterEach(async () => {
        clearSessionDeleteHooksForTests()
        while (tempDirs.length > 0) {
            const dir = tempDirs.pop()
            if (dir) await removeTempDir(dir)
        }
    })

    it('xóa session đang stream: abort trước, ghi interrupted, rồi mới xóa', async () => {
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
            sessionWriteDebounceMs: 5,
            sessionWriteMaxWaitMs: 20,
            indexWriteDebounceMs: 5,
            indexWriteMaxWaitMs: 20
        })
        repository.initialize({ sessions: [] })

        const sessions = createSessionService({ repository })
        const created = await sessions.create()
        expect(created.ok).toBe(true)
        if (!created.ok) return
        const sessionId = created.data.session.id

        const manager = createManager()
        const service = createChatService({
            repository,
            sessions,
            preferences: {
                get: () => ({ generationSettings: { ...GENERATION_DEFAULTS }, theme: 'light' })
            },
            credentials: {
                getStatus: async () => ({ configured: true, secureStorageAvailable: true })
            },
            isStorageReadOnly: () => false,
            isStorageWritable: () => true,
            manager,
            createId: (() => {
                let counter = 0
                return () => `00000000-0000-4000-8000-${String(++counter).padStart(12, '0')}`
            })(),
            now: () => (clock += 1),
            logger: silentLogger
        })
        registerSessionDeleteHook((id) => service.abortSessionAndWait(id))

        const target = {
            id: 9,
            isDestroyed: () => false,
            send: vi.fn(),
            onGone: () => () => undefined
        }

        const submitted = await service.submit({ sessionId, text: 'Xin chào', target })
        expect(submitted.ok).toBe(true)

        manager.emit({
            requestId: 'request-1',
            seq: 1,
            type: 'delta',
            content: 'Một nửa'
        })

        const order: string[] = []
        const originalUpdate = repository.updateMessage.bind(repository)
        repository.updateMessage = async (...args) => {
            const result = await originalUpdate(...args)
            if (result.ok && result.data.status === 'interrupted') order.push('interrupted')
            return result
        }
        const originalDelete = repository.deleteSession.bind(repository)
        repository.deleteSession = async (...args) => {
            order.push('delete')
            return originalDelete(...args)
        }

        const removed = await sessions.remove(sessionId)

        expect(removed.ok).toBe(true)
        expect(order[0]).toBe('interrupted')
        expect(order).toContain('delete')
        expect(order.indexOf('interrupted')).toBeLessThan(order.indexOf('delete'))

        const loaded = await repository.getSession(sessionId)
        expect(loaded).toEqual(ok(null))
    })

    it('sự kiện muộn sau khi xóa không tạo lại file hay ghi thêm', async () => {
        const userDataDir = await createTempDir()
        tempDirs.push(userDataDir)
        const status = createStorageStatusTracker()
        const store = createJsonFileStore({
            rootDir: resolveStorageRoot(userDataDir),
            logger: silentLogger,
            startedAt: 0
        })
        const repository = createChatRepository({ store, status, logger: silentLogger })
        repository.initialize({ sessions: [] })

        const sessions = createSessionService({ repository })
        const created = await sessions.create()
        if (!created.ok) throw new Error('tạo session thất bại')
        const sessionId = created.data.session.id

        const manager = createManager()
        const service = createChatService({
            repository,
            sessions,
            preferences: {
                get: () => ({ generationSettings: { ...GENERATION_DEFAULTS }, theme: 'light' })
            },
            credentials: {
                getStatus: async () => ({ configured: true, secureStorageAvailable: true })
            },
            isStorageReadOnly: () => false,
            isStorageWritable: () => true,
            manager,
            logger: silentLogger
        })
        registerSessionDeleteHook((id) => service.abortSessionAndWait(id))

        const target = {
            id: 9,
            isDestroyed: () => false,
            send: vi.fn(),
            onGone: () => () => undefined
        }
        await service.submit({ sessionId, text: 'Xin chào', target })

        const updateSpy = vi.spyOn(repository, 'updateMessage')
        await sessions.remove(sessionId)
        updateSpy.mockClear()

        manager.emit({
            requestId: 'request-1',
            seq: 2,
            type: 'delta',
            content: 'muộn'
        })
        manager.emit({ requestId: 'request-1', seq: 3, type: 'done' })

        expect(updateSpy).not.toHaveBeenCalled()
        expect(await repository.getSession(sessionId)).toEqual(ok(null))
    })
})
