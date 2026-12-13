import { contextBridge, ipcRenderer } from 'electron'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { AppApi } from '../../src/preload/types'
import type { IpcEventSource } from '../../src/preload/ipc-event.bridge'
import type { SessionsChangedEvent } from '../../src/renderer/src/shared/types/session'

vi.mock('electron', () => ({
    contextBridge: { exposeInMainWorld: vi.fn() },
    ipcRenderer: { invoke: vi.fn(), on: vi.fn(), removeListener: vi.fn() }
}))

const SESSION_ID = '11111111-1111-4111-8111-111111111111'
const AT = '2026-01-02T03:04:05.000Z'

const VALID_EVENT = {
    type: 'upserted',
    session: {
        id: SESSION_ID,
        title: 'Cuộc trò chuyện mới',
        createdAt: AT,
        updatedAt: AT,
        messageCount: 0
    }
} satisfies SessionsChangedEvent

interface ListenerHandle {
    channel: string
    listener: (event: unknown, payload: unknown) => void
}

/** Tạo ipcRenderer giả có đếm listener theo kênh (kiểm tra rò rỉ). */
function createIpc(): {
    ipc: IpcEventSource
    listeners: ListenerHandle[]
} {
    const listeners: ListenerHandle[] = []

    const ipc = {
        on: vi.fn((channel: string, listener: (event: unknown, payload: unknown) => void) => {
            listeners.push({ channel, listener })
        }),
        removeListener: vi.fn(
            (channel: string, listener: (event: unknown, payload: unknown) => void) => {
                const index = listeners.findIndex(
                    (entry) => entry.channel === channel && entry.listener === listener
                )
                if (index >= 0) listeners.splice(index, 1)
            }
        )
    }

    return { ipc, listeners }
}

/** Đếm listener của một kênh. */
function listenerCount(listeners: ListenerHandle[], channel: string): number {
    return listeners.filter((entry) => entry.channel === channel).length
}

/** Gọi listener như Main đẩy sự kiện. */
function emit(listeners: ListenerHandle[], channel: string, payload: unknown): void {
    for (const entry of [...listeners]) {
        if (entry.channel === channel) entry.listener({ sender: 'main' }, payload)
    }
}

describe('session event bridge', () => {
    beforeEach(() => {
        vi.resetModules()
        vi.clearAllMocks()
    })

    it('chỉ chuyển tiếp payload đã kiểm tra, không chuyển IpcRendererEvent', async () => {
        const { ipc, listeners } = createIpc()

        const { createSessionsChangedSubscription } =
            await import('../../src/preload/session.bridge')
        const received: SessionsChangedEvent[] = []
        const subscription = createSessionsChangedSubscription(ipc, 'sessions:changed')

        const unsubscribe = subscription.onEvent((event) => received.push(event))

        emit(listeners, 'sessions:changed', VALID_EVENT)
        emit(listeners, 'sessions:changed', { ...VALID_EVENT, extra: true })
        emit(listeners, 'sessions:changed', { type: 'unknown' })
        emit(listeners, 'sessions:changed', { type: 'removed', id: 'not-a-uuid' })
        emit(listeners, 'sessions:changed', { type: 'removed', id: SESSION_ID, extra: true })
        emit(listeners, 'sessions:changed', { type: 'reloaded', extra: true })
        emit(listeners, 'sessions:changed', {
            type: 'upserted',
            session: { ...VALID_EVENT.session, extra: true }
        })
        emit(listeners, 'sessions:changed', null)

        expect(received).toEqual([VALID_EVENT])
        unsubscribe()
    })

    it('không đăng ký trùng khi cùng callback được subscribe hai lần', async () => {
        const { ipc, listeners } = createIpc()
        const { createSessionsChangedSubscription } =
            await import('../../src/preload/session.bridge')
        const subscription = createSessionsChangedSubscription(ipc, 'sessions:changed')
        const listener = vi.fn()

        const first = subscription.onEvent(listener)
        const second = subscription.onEvent(listener)

        expect(listenerCount(listeners, 'sessions:changed')).toBe(1)

        emit(listeners, 'sessions:changed', VALID_EVENT)
        expect(listener).toHaveBeenCalledTimes(1)

        first()
        second()
        expect(listenerCount(listeners, 'sessions:changed')).toBe(0)
    })

    it('unsubscribe gỡ đúng wrapper và gọi lại lần hai không làm gì', async () => {
        const { ipc, listeners } = createIpc()
        const { createSessionsChangedSubscription } =
            await import('../../src/preload/session.bridge')
        const subscription = createSessionsChangedSubscription(ipc, 'sessions:changed')

        const first = vi.fn()
        const second = vi.fn()
        const unsubscribeFirst = subscription.onEvent(first)
        subscription.onEvent(second)

        unsubscribeFirst()
        unsubscribeFirst()

        emit(listeners, 'sessions:changed', { type: 'reloaded' })

        expect(first).not.toHaveBeenCalled()
        expect(second).toHaveBeenCalledWith({ type: 'reloaded' })
    })

    it('không tích lũy listener qua nhiều chu kỳ subscribe/unsubscribe', async () => {
        const { ipc, listeners } = createIpc()
        const { createSessionsChangedSubscription } =
            await import('../../src/preload/session.bridge')
        const subscription = createSessionsChangedSubscription(ipc, 'sessions:changed')

        for (let index = 0; index < 20; index += 1) {
            const unsubscribe = subscription.onEvent(() => undefined)
            expect(listenerCount(listeners, 'sessions:changed')).toBe(1)
            unsubscribe()
            expect(listenerCount(listeners, 'sessions:changed')).toBe(0)
        }
    })
})

describe('preload sessions API', () => {
    beforeEach(() => {
        vi.resetModules()
        vi.clearAllMocks()
    })

    /** Import Preload sau khi mock electron và trả về API đã expose. */
    async function importApi(): Promise<AppApi> {
        await import('../../src/preload/index')
        const exposed = vi.mocked(contextBridge.exposeInMainWorld).mock.calls[0]
        return exposed?.[1] as AppApi
    }

    it('gọi đúng kênh cho năm thao tác request/response', async () => {
        const api = await importApi()

        void api.sessions.list()
        void api.sessions.create()
        void api.sessions.rename({ id: SESSION_ID, title: 'Mới' })
        void api.sessions.delete({ id: SESSION_ID })
        void api.sessions.get({ id: SESSION_ID })

        expect(vi.mocked(ipcRenderer.invoke)).toHaveBeenNthCalledWith(1, 'sessions:list')
        expect(vi.mocked(ipcRenderer.invoke)).toHaveBeenNthCalledWith(2, 'sessions:create')
        expect(vi.mocked(ipcRenderer.invoke)).toHaveBeenNthCalledWith(3, 'sessions:rename', {
            id: SESSION_ID,
            title: 'Mới'
        })
        expect(vi.mocked(ipcRenderer.invoke)).toHaveBeenNthCalledWith(4, 'sessions:delete', {
            id: SESSION_ID
        })
        expect(vi.mocked(ipcRenderer.invoke)).toHaveBeenNthCalledWith(5, 'sessions:get', {
            id: SESSION_ID
        })
    })

    it('onChanged trả unsubscribe gỡ đúng listener', async () => {
        const api = await importApi()
        const listener = vi.fn()

        const unsubscribe = api.sessions.onChanged(listener)
        const registered = vi
            .mocked(ipcRenderer.on)
            .mock.calls.find(([channel]) => channel === 'sessions:changed')
        expect(registered?.[0]).toBe('sessions:changed')

        const wrapper = registered?.[1] as (event: unknown, payload: unknown) => void
        wrapper({ sender: 'main' }, VALID_EVENT)
        expect(listener).toHaveBeenCalledWith(VALID_EVENT)

        unsubscribe()
        expect(vi.mocked(ipcRenderer.removeListener)).toHaveBeenCalledWith(
            'sessions:changed',
            wrapper
        )
    })

    it('expose đúng sáu thao tác session, không lộ ipcRenderer', async () => {
        const api = await importApi()

        expect(Object.keys(api.sessions).sort()).toEqual([
            'create',
            'delete',
            'get',
            'list',
            'onChanged',
            'rename'
        ])
        expect(api).not.toHaveProperty('ipcRenderer')
        expect(api).not.toHaveProperty('invoke')
    })
})
