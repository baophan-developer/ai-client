import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { StreamEvent } from '@/shared/types/stream'

vi.mock('electron', () => ({
    contextBridge: { exposeInMainWorld: vi.fn() },
    ipcRenderer: {
        invoke: vi.fn(),
        on: vi.fn(),
        removeListener: vi.fn()
    }
}))

import { contextBridge, ipcRenderer } from 'electron'
import type { AppApi } from '../../src/preload/types'
import { createStreamEventSubscription, type StreamEventIpc } from '../../src/preload/stream.bridge'

/** Nguồn sự kiện giả thay cho `ipcRenderer` của Electron. */
function createIpc(): {
    ipc: StreamEventIpc
    emit: (channel: string, payload: unknown) => void
    listenerCount: (channel: string) => number
} {
    const listeners = new Map<string, Set<(event: unknown, payload: unknown) => void>>()

    const listenersOf = (channel: string): Set<(event: unknown, payload: unknown) => void> => {
        const existing = listeners.get(channel)
        if (existing) return existing
        const created = new Set<(event: unknown, payload: unknown) => void>()
        listeners.set(channel, created)
        return created
    }

    return {
        ipc: {
            on: (channel, listener) => {
                listenersOf(channel).add(listener)
            },
            removeListener: (channel, listener) => {
                listenersOf(channel).delete(listener)
            }
        },
        emit: (channel, payload) => {
            for (const listener of Array.from(listenersOf(channel)))
                listener({ sender: 'ipc' }, payload)
        },
        listenerCount: (channel) => listenersOf(channel).size
    }
}

const CHANNEL = 'ai:stream:event'

const STARTED: StreamEvent = { requestId: 'r1', seq: 0, type: 'started' }
const DELTA: StreamEvent = { requestId: 'r1', seq: 1, type: 'delta', content: 'Xin chào' }
const DONE: StreamEvent = { requestId: 'r1', seq: 2, type: 'done', finishReason: 'stop' }
const ERROR: StreamEvent = {
    requestId: 'r1',
    seq: 2,
    type: 'error',
    error: { code: 'NETWORK_ERROR', message: 'Mất kết nối.' },
    partial: true
}
const ABORTED: StreamEvent = { requestId: 'r1', seq: 2, type: 'aborted' }

describe('createStreamEventSubscription', () => {
    it('chỉ chuyển tiếp payload đã kiểm tra, không chuyển IpcRendererEvent', () => {
        const { ipc, emit } = createIpc()
        const received: StreamEvent[] = []
        const subscription = createStreamEventSubscription(ipc, CHANNEL)

        subscription.onEvent((event) => received.push(event))
        emit(CHANNEL, STARTED)

        expect(received).toEqual([STARTED])
    })

    it('chấp nhận mọi loại sự kiện hợp lệ', () => {
        const { ipc, emit } = createIpc()
        const received: StreamEvent[] = []
        createStreamEventSubscription(ipc, CHANNEL).onEvent((event) => received.push(event))

        for (const event of [STARTED, DELTA, DONE, ERROR, ABORTED]) emit(CHANNEL, event)

        expect(received).toEqual([STARTED, DELTA, DONE, ERROR, ABORTED])
    })

    it('bỏ payload sai hình dạng', () => {
        const { ipc, emit } = createIpc()
        const listener = vi.fn()
        createStreamEventSubscription(ipc, CHANNEL).onEvent(listener)

        for (const payload of [
            null,
            undefined,
            'text',
            42,
            [],
            {},
            { type: 'started' },
            { requestId: 'r1', seq: '0', type: 'started' },
            { requestId: 'r1', seq: -1, type: 'started' },
            { requestId: 'r1', seq: 0, type: 'unknown' },
            { requestId: 'r1', seq: 1, type: 'delta' },
            { requestId: 'r1', seq: 1, type: 'delta', content: 5 },
            { requestId: 'r1', seq: 2, type: 'error', error: {}, partial: 'yes' }
        ]) {
            emit(CHANNEL, payload)
        }

        expect(listener).not.toHaveBeenCalled()
    })

    it('không đăng ký trùng khi cùng callback được subscribe hai lần', () => {
        const { ipc, emit, listenerCount } = createIpc()
        const listener = vi.fn()
        const subscription = createStreamEventSubscription(ipc, CHANNEL)

        const unsubscribeFirst = subscription.onEvent(listener)
        subscription.onEvent(listener)
        emit(CHANNEL, STARTED)

        expect(listenerCount(CHANNEL)).toBe(1)
        expect(listener).toHaveBeenCalledTimes(1)

        unsubscribeFirst()
        expect(listenerCount(CHANNEL)).toBe(0)
    })

    it('unsubscribe gỡ đúng wrapper và gọi lại lần hai không làm gì', () => {
        const { ipc, emit, listenerCount } = createIpc()
        const first = vi.fn()
        const second = vi.fn()
        const subscription = createStreamEventSubscription(ipc, CHANNEL)

        const unsubscribeFirst = subscription.onEvent(first)
        subscription.onEvent(second)

        unsubscribeFirst()
        unsubscribeFirst()
        emit(CHANNEL, DELTA)

        expect(first).not.toHaveBeenCalled()
        expect(second).toHaveBeenCalledWith(DELTA)
        expect(listenerCount(CHANNEL)).toBe(1)
    })

    it('không tích lũy listener qua nhiều chu kỳ subscribe/unsubscribe', () => {
        const { ipc, listenerCount } = createIpc()
        const subscription = createStreamEventSubscription(ipc, CHANNEL)

        for (let index = 0; index < 20; index += 1) {
            const unsubscribe = subscription.onEvent(() => undefined)
            expect(listenerCount(CHANNEL)).toBe(1)
            unsubscribe()
            expect(listenerCount(CHANNEL)).toBe(0)
        }
    })
})

describe('preload stream API', () => {
    beforeEach(() => {
        // Mỗi test import lại Preload để `exposeInMainWorld` được gọi lại trên mock sạch.
        vi.resetModules()
        vi.clearAllMocks()
    })

    it('expose đúng namespace và chỉ ba thao tác stream', async () => {
        await import('../../src/preload/index')

        const exposed = vi.mocked(contextBridge.exposeInMainWorld).mock.calls[0]
        expect(exposed?.[0]).toBe('api')
        const api = exposed?.[1] as AppApi

        // F4 thêm `preferences`/`storage`, F5 thêm `sessions`, F7 thêm đúng `external`;
        // không có namespace đọc file.
        expect(Object.keys(api).sort()).toEqual([
            'chat',
            'connection',
            'credentials',
            'external',
            'preferences',
            'sessions',
            'storage',
            'stream'
        ])
        // F7: đúng MỘT thao tác mới — không mở được URL nào khác ngoài `external.open`.
        expect(Object.keys(api.external).sort()).toEqual(['open'])
        expect(Object.keys(api.stream).sort()).toEqual(['abort', 'onEvent', 'start'])
        expect(Object.keys(api.preferences).sort()).toEqual(['get', 'set'])
        expect(Object.keys(api.storage).sort()).toEqual(['dismissNotice', 'getStatus'])
        expect(Object.keys(api.sessions).sort()).toEqual([
            'create',
            'delete',
            'get',
            'list',
            'onChanged',
            'rename'
        ])
    })

    it('start và abort gọi đúng kênh với payload tường minh', async () => {
        await import('../../src/preload/index')
        const exposed = vi.mocked(contextBridge.exposeInMainWorld).mock.calls[0]
        expect(exposed).toBeDefined()
        const api = exposed?.[1] as AppApi

        const request: Parameters<AppApi['stream']['start']>[0] = {
            messages: [{ role: 'user', content: 'Xin chào' }],
            settings: { thinkingMode: 'on', temperature: 1, topP: 0.95, maxTokens: 64 }
        }

        api.stream.start(request)
        api.stream.abort('3fa85f64-5717-4562-b3fc-2c963f66afa6')

        expect(vi.mocked(ipcRenderer.invoke)).toHaveBeenNthCalledWith(1, 'ai:stream:start', request)
        expect(vi.mocked(ipcRenderer.invoke)).toHaveBeenNthCalledWith(2, 'ai:stream:abort', {
            requestId: '3fa85f64-5717-4562-b3fc-2c963f66afa6'
        })
    })
})
