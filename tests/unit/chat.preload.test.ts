import { contextBridge, ipcRenderer } from 'electron'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { AppApi } from '../../src/preload/types'
import type { ChatStreamEvent } from '../../src/renderer/src/shared/types/chat'

vi.mock('electron', () => ({
    contextBridge: { exposeInMainWorld: vi.fn() },
    ipcRenderer: { invoke: vi.fn(), on: vi.fn(), removeListener: vi.fn() }
}))

const SESSION_ID = '11111111-1111-4111-8111-111111111111'
const MESSAGE_ID = '22222222-2222-4222-8222-222222222222'

const VALID_EVENT: ChatStreamEvent = {
    requestId: 'request-1',
    seq: 2,
    type: 'delta',
    sessionId: SESSION_ID,
    messageId: MESSAGE_ID,
    content: 'Xin chào'
}

interface ListenerHandle {
    channel: string
    listener: (event: unknown, payload: unknown) => void
}

/** ipcRenderer giả có đếm listener theo kênh. */
function createIpc(): {
    ipc: {
        on: (channel: string, listener: (event: unknown, payload: unknown) => void) => void
        removeListener: (
            channel: string,
            listener: (event: unknown, payload: unknown) => void
        ) => void
    }
    listeners: ListenerHandle[]
} {
    const listeners: ListenerHandle[] = []

    return {
        ipc: {
            on: (channel, listener) => {
                listeners.push({ channel, listener })
            },
            removeListener: (channel, listener) => {
                const index = listeners.findIndex(
                    (entry) => entry.channel === channel && entry.listener === listener
                )
                if (index >= 0) listeners.splice(index, 1)
            }
        },
        listeners
    }
}

/** Đếm listener của một kênh. */
function listenerCount(listeners: ListenerHandle[], channel: string): number {
    return listeners.filter((entry) => entry.channel === channel).length
}

/** Phát một sự kiện tới listener của kênh. */
function emit(listeners: ListenerHandle[], channel: string, payload: unknown): void {
    for (const entry of [...listeners]) {
        if (entry.channel === channel) entry.listener({ sender: 'main' }, payload)
    }
}

describe('chat event bridge', () => {
    beforeEach(() => {
        vi.clearAllMocks()
    })

    it('chỉ chuyển tiếp sự kiện đúng hình dạng, không chuyển IpcRendererEvent', async () => {
        const { ipc, listeners } = createIpc()
        const { createChatStreamSubscription } = await import('../../src/preload/chat.bridge')
        const received: ChatStreamEvent[] = []
        const subscription = createChatStreamSubscription(ipc, 'chat:stream:event')
        const unsubscribe = subscription.onEvent((event) => received.push(event))

        emit(listeners, 'chat:stream:event', VALID_EVENT)
        emit(listeners, 'chat:stream:event', { ...VALID_EVENT, extra: true })
        emit(listeners, 'chat:stream:event', { ...VALID_EVENT, sessionId: 'bad' })
        emit(listeners, 'chat:stream:event', { ...VALID_EVENT, content: 42 })
        emit(listeners, 'chat:stream:event', { ...VALID_EVENT, type: 'unknown' })
        emit(listeners, 'chat:stream:event', null)

        expect(received).toEqual([VALID_EVENT])
        unsubscribe()
    })

    it('không đăng ký trùng khi cùng callback được subscribe hai lần', async () => {
        const { ipc, listeners } = createIpc()
        const { createChatStreamSubscription } = await import('../../src/preload/chat.bridge')
        const subscription = createChatStreamSubscription(ipc, 'chat:stream:event')
        const listener = vi.fn()

        const first = subscription.onEvent(listener)
        const second = subscription.onEvent(listener)

        expect(listenerCount(listeners, 'chat:stream:event')).toBe(1)
        emit(listeners, 'chat:stream:event', VALID_EVENT)
        expect(listener).toHaveBeenCalledTimes(1)

        first()
        second()
        expect(listenerCount(listeners, 'chat:stream:event')).toBe(0)
    })

    it('không tích lũy listener qua nhiều chu kỳ subscribe/unsubscribe', async () => {
        const { ipc, listeners } = createIpc()
        const { createChatStreamSubscription } = await import('../../src/preload/chat.bridge')
        const subscription = createChatStreamSubscription(ipc, 'chat:stream:event')

        for (let index = 0; index < 20; index += 1) {
            const unsubscribe = subscription.onEvent(() => undefined)
            expect(listenerCount(listeners, 'chat:stream:event')).toBe(1)
            unsubscribe()
            expect(listenerCount(listeners, 'chat:stream:event')).toBe(0)
        }
    })
})

describe('preload chat API', () => {
    beforeEach(() => {
        vi.resetModules()
        vi.clearAllMocks()
    })

    /** Import Preload sau khi mock electron và trả API đã expose. */
    async function importApi(): Promise<AppApi> {
        await import('../../src/preload/index')
        const exposed = vi.mocked(contextBridge.exposeInMainWorld).mock.calls[0]
        return exposed?.[1] as AppApi
    }

    it('gọi đúng kênh cho submit/abort/retry/getActive', async () => {
        const api = await importApi()

        void api.chat.submit({ sessionId: SESSION_ID, text: 'Xin chào' })
        void api.chat.abort({ sessionId: SESSION_ID })
        void api.chat.retry({ sessionId: SESSION_ID })
        void api.chat.getActive()

        expect(vi.mocked(ipcRenderer.invoke)).toHaveBeenNthCalledWith(1, 'chat:submit', {
            sessionId: SESSION_ID,
            text: 'Xin chào'
        })
        expect(vi.mocked(ipcRenderer.invoke)).toHaveBeenNthCalledWith(2, 'chat:abort', {
            sessionId: SESSION_ID
        })
        expect(vi.mocked(ipcRenderer.invoke)).toHaveBeenNthCalledWith(3, 'chat:retry', {
            sessionId: SESSION_ID
        })
        expect(vi.mocked(ipcRenderer.invoke)).toHaveBeenNthCalledWith(4, 'chat:get-active')
    })

    it('onEvent trả unsubscribe gỡ đúng listener', async () => {
        const api = await importApi()
        const listener = vi.fn()

        const unsubscribe = api.chat.onEvent(listener)
        const registered = vi
            .mocked(ipcRenderer.on)
            .mock.calls.find(([channel]) => channel === 'chat:stream:event')
        expect(registered).toBeDefined()

        const wrapper = registered?.[1] as (event: unknown, payload: unknown) => void
        wrapper({ sender: 'main' }, VALID_EVENT)
        expect(listener).toHaveBeenCalledWith(VALID_EVENT)

        unsubscribe()
        expect(vi.mocked(ipcRenderer.removeListener)).toHaveBeenCalledWith(
            'chat:stream:event',
            wrapper
        )
    })

    it('expose đúng các thao tác chat, không lộ ipcRenderer', async () => {
        const api = await importApi()

        expect(Object.keys(api.chat).sort()).toEqual([
            'abort',
            'getActive',
            'onEvent',
            'retry',
            'send',
            'submit'
        ])
        expect(api).not.toHaveProperty('ipcRenderer')
        expect(api).not.toHaveProperty('invoke')
    })
})
