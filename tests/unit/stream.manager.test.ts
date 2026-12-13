import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AppError } from '@/shared/types/result'
import type { StreamEvent, StreamStartRequest, StreamTerminalEvent } from '@/shared/types/stream'
import type { ChatProvider, ChatStreamHandlers } from '@main/services/ai/chat.provider'
import {
    createStreamManager,
    type StreamManager,
    type StreamTarget
} from '@main/services/ai/stream.manager'

const CHANNEL = 'test:stream:event'

/** Yêu cầu hợp lệ tối thiểu; manager không validate (IPC handler làm việc đó). */
function createRequest(content = 'Xin chào'): StreamStartRequest {
    return {
        messages: [{ role: 'user', content }],
        settings: { thinkingMode: 'on', temperature: 1, topP: 0.95, maxTokens: 1024 }
    }
}

/** Provider giả giữ lại handler/signal để test điều khiển được luồng. */
function createProvider(): {
    provider: ChatProvider
    calls: Array<{ request: StreamStartRequest; handlers: ChatStreamHandlers; signal: AbortSignal }>
} {
    const calls: Array<{
        request: StreamStartRequest
        handlers: ChatStreamHandlers
        signal: AbortSignal
    }> = []

    const streamChat = vi.fn<ChatProvider['streamChat']>((request, handlers, signal) => {
        calls.push({ request, handlers, signal })
        // Giữ promise mở: test tự kết thúc qua callback/abort giống provider thật.
        return new Promise<void>(() => undefined)
    })

    return {
        provider: {
            id: 'fake',
            send: vi.fn(),
            checkConnection: vi.fn(),
            streamChat
        },
        calls
    }
}

/** Target giả: ghi lại sự kiện, đếm listener vòng đời và mô phỏng cửa sổ chết. */
function createTarget(id = 1): {
    target: StreamTarget
    events: StreamEvent[]
    destroyWindow: () => void
    notifyGone: () => void
    markDestroyed: () => void
    hasGoneListener: () => boolean
    goneRegistrations: () => number
} {
    let destroyed = false
    const goneListeners = new Set<() => void>()
    const events: StreamEvent[] = []
    let registrations = 0

    const target: StreamTarget = {
        id,
        isDestroyed: () => destroyed,
        send: (channel, event) => {
            if (channel !== CHANNEL) throw new Error(`unexpected channel ${channel}`)
            events.push(event)
        },
        onGone: (listener) => {
            registrations += 1
            goneListeners.add(listener)
            return () => {
                goneListeners.delete(listener)
            }
        }
    }

    return {
        target,
        events,
        destroyWindow: () => {
            destroyed = true
            for (const listener of Array.from(goneListeners)) listener()
        },
        notifyGone: () => {
            for (const listener of Array.from(goneListeners)) listener()
        },
        markDestroyed: () => {
            destroyed = true
        },
        hasGoneListener: () => goneListeners.size > 0,
        goneRegistrations: () => registrations
    }
}

/** Manager với provider giả và requestId tuần tự. */
function createManager(options: Partial<Parameters<typeof createStreamManager>[0]> = {}): {
    manager: StreamManager
    calls: Array<{ request: StreamStartRequest; handlers: ChatStreamHandlers; signal: AbortSignal }>
} {
    const { provider, calls } = createProvider()
    let counter = 0

    const manager = createStreamManager({
        provider,
        eventChannel: CHANNEL,
        createRequestId: () => `id-${++counter}`,
        ...options
    })

    return { manager, calls }
}

/** Delta event đã gửi (bỏ `started`). */
function deltasOf(events: StreamEvent[]): StreamEvent[] {
    return events.filter((event) => event.type === 'delta')
}

/** Sự kiện cuối cùng. */
function lastOf(events: StreamEvent[]): StreamEvent {
    const last = events[events.length - 1]
    if (!last) throw new Error('chưa có sự kiện nào')
    return last
}

function isTerminal(event: StreamEvent): event is StreamTerminalEvent {
    return event.type === 'done' || event.type === 'error' || event.type === 'aborted'
}

describe('createStreamManager', () => {
    beforeEach(() => {
        vi.useFakeTimers()
    })

    afterEach(() => {
        vi.useRealTimers()
    })

    it('đăng ký stream và phát `started` với seq 0 ngay lập tức', () => {
        const { manager, calls } = createManager()
        const window = createTarget()

        const result = manager.start({ request: createRequest(), target: window.target })

        expect(result).toEqual({ ok: true, data: { requestId: 'id-1' } })
        expect(window.events).toEqual([{ requestId: 'id-1', seq: 0, type: 'started' }])
        expect(calls).toHaveLength(1)
        expect(calls[0].request).toEqual(createRequest())
        expect(calls[0].signal.aborted).toBe(false)
        expect(manager.activeStreamCount()).toBe(1)
        expect(vi.getTimerCount()).toBe(1)
    })

    it('gộp delta theo nhịp và không mất chữ nào', () => {
        const { manager, calls } = createManager()
        const window = createTarget()
        manager.start({ request: createRequest(), target: window.target })

        calls[0].handlers.onDelta({ reasoning: 'a' })
        calls[0].handlers.onDelta({ reasoning: 'b' })
        expect(window.events).toHaveLength(1) // chưa tới nhịp gộp

        vi.advanceTimersByTime(50)
        expect(window.events).toHaveLength(2)
        expect(window.events[1]).toEqual({
            requestId: 'id-1',
            seq: 1,
            type: 'delta',
            reasoning: 'ab'
        })

        calls[0].handlers.onDelta({ content: 'Xin ' })
        calls[0].handlers.onDelta({ content: 'chào' })
        calls[0].handlers.onDone({ finishReason: 'stop' })

        const deltas = deltasOf(window.events)
        expect(deltas.map((event) => (event.type === 'delta' ? event.content : undefined))).toEqual(
            [undefined, 'Xin chào']
        )
        expect(lastOf(window.events)).toEqual({
            requestId: 'id-1',
            seq: 3,
            type: 'done',
            finishReason: 'stop'
        })
        expect(vi.getTimerCount()).toBe(0)
        expect(manager.activeStreamCount()).toBe(0)
        expect(window.hasGoneListener()).toBe(false)
    })

    it('giữ đúng thứ tự giữa reasoning và content khi gửi', () => {
        const { manager, calls } = createManager()
        const window = createTarget()
        manager.start({ request: createRequest(), target: window.target })

        calls[0].handlers.onDelta({ reasoning: 'r1' })
        calls[0].handlers.onDelta({ content: 'c1' })
        calls[0].handlers.onDelta({ reasoning: 'r2' })
        calls[0].handlers.onDone({})

        const payloads = window.events.map((event) => {
            if (event.type !== 'delta') return event.type
            return event.reasoning !== undefined ? `r:${event.reasoning}` : `c:${event.content}`
        })
        expect(payloads).toEqual(['started', 'r:r1', 'c:c1', 'r:r2', 'done'])
        expect(window.events.map((event) => event.seq)).toEqual([0, 1, 2, 3, 4])
    })

    it('chỉ có đúng một sự kiện kết thúc dù callback đến nhiều lần', () => {
        const { manager, calls } = createManager()
        const window = createTarget()
        const { data } = manager.start({ request: createRequest(), target: window.target }) as {
            data: { requestId: string }
        }

        calls[0].handlers.onDone({})
        calls[0].handlers.onDone({})
        calls[0].handlers.onError({ code: 'UNKNOWN', message: 'x' }, false)
        manager.abort({ requestId: data.requestId, requesterId: window.target.id })

        expect(window.events.filter(isTerminal)).toHaveLength(1)
        expect(manager.activeStreamCount()).toBe(0)
    })

    it('flush delta trước sự kiện lỗi và đặt partial đúng', () => {
        const { manager, calls } = createManager()
        const window = createTarget()
        manager.start({ request: createRequest(), target: window.target })

        calls[0].handlers.onDelta({ content: 'một phần' })
        const error: AppError = { code: 'NETWORK_ERROR', message: 'Mất kết nối.' }
        calls[0].handlers.onError(error, true)

        expect(window.events).toHaveLength(3)
        expect(window.events[1]).toMatchObject({ type: 'delta', content: 'một phần' })
        expect(window.events[2]).toEqual({
            requestId: 'id-1',
            seq: 2,
            type: 'error',
            error,
            partial: true
        })
    })

    it('hủy bởi cửa sổ sở hữu: abort upstream, flush delta, phát đúng một `aborted`', () => {
        const { manager, calls } = createManager()
        const window = createTarget()
        const result = manager.start({ request: createRequest(), target: window.target })
        if (!result.ok) throw new Error('start failed')

        calls[0].handlers.onDelta({ content: 'đang viết' })
        manager.abort({ requestId: result.data.requestId, requesterId: window.target.id })

        expect(calls[0].signal.aborted).toBe(true)
        expect(window.events.map((event) => event.type)).toEqual(['started', 'delta', 'aborted'])
        expect(lastOf(window.events)).toEqual({
            requestId: 'id-1',
            seq: 2,
            type: 'aborted'
        })
        expect(manager.activeStreamCount()).toBe(0)
        expect(vi.getTimerCount()).toBe(0)
    })

    it('cửa sổ khác không hủy được stream của cửa sổ này', () => {
        const { manager, calls } = createManager()
        const window = createTarget(1)
        const result = manager.start({ request: createRequest(), target: window.target })
        if (!result.ok) throw new Error('start failed')

        manager.abort({ requestId: result.data.requestId, requesterId: 999 })

        expect(calls[0].signal.aborted).toBe(false)
        expect(window.events).toHaveLength(1)
        expect(manager.activeStreamCount()).toBe(1)
    })

    it('hủy id không tồn tại là no-op', () => {
        const { manager } = createManager()

        expect(() => manager.abort({ requestId: 'không-có', requesterId: 1 })).not.toThrow()
        expect(manager.activeStreamCount()).toBe(0)
    })

    it('trả TOO_MANY_STREAMS khi vượt giới hạn toàn app, không gọi provider', () => {
        const { manager, calls } = createManager({ maxActiveStreams: 2 })
        const first = createTarget(1)
        const second = createTarget(2)
        const third = createTarget(3)

        expect(manager.start({ request: createRequest(), target: first.target }).ok).toBe(true)
        expect(manager.start({ request: createRequest(), target: second.target }).ok).toBe(true)

        const result = manager.start({ request: createRequest(), target: third.target })

        expect(result.ok).toBe(false)
        if (result.ok) return
        expect(result.error.code).toBe('TOO_MANY_STREAMS')
        expect(calls).toHaveLength(2)
        expect(third.events).toEqual([])
    })

    it('trả TOO_MANY_STREAMS khi vượt giới hạn của một cửa sổ', () => {
        const { manager, calls } = createManager({
            maxActiveStreams: 10,
            maxActiveStreamsPerWindow: 1
        })
        const window = createTarget(1)

        expect(manager.start({ request: createRequest(), target: window.target }).ok).toBe(true)
        const result = manager.start({ request: createRequest(), target: window.target })

        expect(result.ok).toBe(false)
        if (result.ok) return
        expect(result.error.code).toBe('TOO_MANY_STREAMS')
        expect(calls).toHaveLength(1)
    })

    it('từ chối requestId trùng của stream đang chạy', () => {
        const { manager, calls } = createManager({ createRequestId: () => 'trùng' })
        const window = createTarget()

        expect(manager.start({ request: createRequest(), target: window.target }).ok).toBe(true)
        const result = manager.start({ request: createRequest(), target: window.target })

        expect(result.ok).toBe(false)
        if (result.ok) return
        expect(result.error.code).toBe('INVALID_INPUT')
        expect(calls).toHaveLength(1)
    })

    it('hai stream đồng thời không trộn sự kiện', () => {
        const { manager, calls } = createManager()
        const first = createTarget(1)
        const second = createTarget(2)
        const firstStart = manager.start({ request: createRequest('một'), target: first.target })
        const secondStart = manager.start({ request: createRequest('hai'), target: second.target })
        if (!firstStart.ok || !secondStart.ok) throw new Error('start failed')

        calls[0].handlers.onDelta({ content: 'của một' })
        calls[1].handlers.onDelta({ content: 'của hai' })
        vi.advanceTimersByTime(50)

        expect(first.events.map((event) => event.requestId)).toEqual([
            firstStart.data.requestId,
            firstStart.data.requestId
        ])
        expect(second.events.map((event) => event.requestId)).toEqual([
            secondStart.data.requestId,
            secondStart.data.requestId
        ])
        expect(deltasOf(first.events)[0]).toMatchObject({ content: 'của một' })
        expect(deltasOf(second.events)[0]).toMatchObject({ content: 'của hai' })
    })

    it('dọn sạch khi cửa sổ bị hủy: abort upstream, không gửi gì thêm, hết timer/listener', () => {
        const { manager, calls } = createManager()
        const window = createTarget()
        manager.start({ request: createRequest(), target: window.target })
        calls[0].handlers.onDelta({ content: 'chưa kịp gửi' })

        window.destroyWindow()

        expect(calls[0].signal.aborted).toBe(true)
        expect(manager.activeStreamCount()).toBe(0)
        expect(vi.getTimerCount()).toBe(0)
        expect(window.hasGoneListener()).toBe(false)
        expect(window.events).toHaveLength(1) // chỉ còn `started`
    })

    it('dọn sạch khi renderer crash hoặc điều hướng lại', () => {
        const { manager, calls } = createManager()
        const window = createTarget()
        manager.start({ request: createRequest(), target: window.target })

        window.notifyGone()

        expect(calls[0].signal.aborted).toBe(true)
        expect(manager.activeStreamCount()).toBe(0)
        expect(vi.getTimerCount()).toBe(0)
        expect(window.hasGoneListener()).toBe(false)
    })

    it('không ném lỗi khi webContents đã bị hủy mà không báo sự kiện', () => {
        const { manager, calls } = createManager()
        const window = createTarget()
        manager.start({ request: createRequest(), target: window.target })

        window.markDestroyed()

        expect(() => {
            calls[0].handlers.onDelta({ content: 'x' })
            calls[0].handlers.onDone({})
        }).not.toThrow()
        expect(manager.activeStreamCount()).toBe(0)
        expect(vi.getTimerCount()).toBe(0)
    })

    it('provider ném lỗi thì stream vẫn kết thúc bằng sự kiện error', async () => {
        const streamChat = vi.fn<ChatProvider['streamChat']>().mockRejectedValue(new Error('hỏng'))
        const manager = createStreamManager({
            provider: { id: 'fake', send: vi.fn(), checkConnection: vi.fn(), streamChat },
            eventChannel: CHANNEL,
            createRequestId: () => 'id-1'
        })
        const window = createTarget()
        manager.start({ request: createRequest(), target: window.target })

        await vi.runAllTicks()

        expect(lastOf(window.events)).toMatchObject({ type: 'error', partial: false })
        expect(manager.activeStreamCount()).toBe(0)
    })

    it('gắn lại listener đúng một lần cho mỗi luồng và gỡ khi xong', () => {
        const { manager, calls } = createManager()
        const window = createTarget()
        manager.start({ request: createRequest(), target: window.target })
        manager.start({ request: createRequest(), target: window.target })

        expect(window.goneRegistrations()).toBe(1)

        calls[0].handlers.onDone({})
        expect(window.hasGoneListener()).toBe(true)

        calls[1].handlers.onDone({})
        expect(window.hasGoneListener()).toBe(false)
    })

    it('dispose hủy toàn bộ stream và dọn tài nguyên', () => {
        const { manager, calls } = createManager()
        const first = createTarget(1)
        const second = createTarget(2)
        manager.start({ request: createRequest(), target: first.target })
        manager.start({ request: createRequest(), target: second.target })

        manager.dispose()

        expect(calls[0].signal.aborted).toBe(true)
        expect(calls[1].signal.aborted).toBe(true)
        expect(manager.activeStreamCount()).toBe(0)
        expect(vi.getTimerCount()).toBe(0)
        expect(first.hasGoneListener()).toBe(false)
        expect(second.hasGoneListener()).toBe(false)
    })

    it('sự kiện không chứa key, header hay nội dung yêu cầu', () => {
        const { manager, calls } = createManager()
        const window = createTarget()
        manager.start({ request: createRequest('nội dung bí mật'), target: window.target })
        calls[0].handlers.onDelta({ content: 'x' })
        calls[0].handlers.onDone({})

        const serialized = JSON.stringify(window.events)
        expect(serialized).not.toContain('nội dung bí mật')
        expect(serialized).not.toContain('Bearer')
        expect(serialized).not.toContain('Authorization')
        expect(serialized).not.toContain('nvapi-')
    })

    it('canStart phản ánh giới hạn toàn app và giới hạn mỗi cửa sổ', () => {
        const { manager } = createManager({ maxActiveStreams: 1, maxActiveStreamsPerWindow: 1 })
        const firstWindow = createTarget(1)
        const secondWindow = createTarget(2)

        expect(manager.canStart(firstWindow.target.id)).toBe(true)
        expect(manager.canStart(secondWindow.target.id)).toBe(true)

        manager.start({ request: createRequest(), target: firstWindow.target })

        expect(manager.canStart(firstWindow.target.id)).toBe(false)
        expect(manager.canStart(secondWindow.target.id)).toBe(false)
    })

    it('canStart chặn thêm luồng khi một cửa sổ đã đạt giới hạn riêng', () => {
        const { manager } = createManager({ maxActiveStreams: 4, maxActiveStreamsPerWindow: 1 })
        const window = createTarget(1)
        const otherWindow = createTarget(2)

        manager.start({ request: createRequest(), target: window.target })

        expect(manager.canStart(window.target.id)).toBe(false)
        expect(manager.canStart(otherWindow.target.id)).toBe(true)
    })
})
