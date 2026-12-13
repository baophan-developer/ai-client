import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Result } from '@/shared/types/result'
import type { StreamEvent, StreamStartRequest } from '@/shared/types/stream'
import { STREAM_STORE_FLUSH_MS } from '@/shared/constants/stream.constants'
import { useStreamStore } from '@/features/chat/store/stream.store'
import { createChatStreamService, type StreamApi } from '@/features/chat/services/stream.service'

function createRequest(): StreamStartRequest {
    return {
        messages: [{ role: 'user', content: 'Xin chào' }],
        settings: { thinkingMode: 'on', temperature: 1, topP: 0.95, maxTokens: 64 }
    }
}

/** Cầu nối Preload giả, có thể điều khiển kết quả `start` và phát sự kiện. */
function createApi(): {
    api: StreamApi
    startStream: ReturnType<typeof vi.fn<StreamApi['startStream']>>
    emit: (event: StreamEvent) => void
    listenerCount: () => number
} {
    const listeners = new Set<(event: StreamEvent) => void>()
    const startStream = vi.fn<StreamApi['startStream']>()

    return {
        api: {
            startStream,
            onStreamEvent: (listener) => {
                listeners.add(listener)
                return () => {
                    listeners.delete(listener)
                }
            }
        },
        startStream,
        emit: (event) => {
            for (const listener of Array.from(listeners)) listener(event)
        },
        listenerCount: () => listeners.size
    }
}

function started(requestId: string, seq = 0): StreamEvent {
    return { requestId, seq, type: 'started' }
}

function delta(
    requestId: string,
    seq: number,
    payload: { reasoning?: string; content?: string }
): StreamEvent {
    return { requestId, seq, type: 'delta', ...payload }
}

function done(requestId: string, seq: number): StreamEvent {
    return { requestId, seq, type: 'done', finishReason: 'stop' }
}

async function startOk(
    service: ReturnType<typeof createChatStreamService>,
    startStream: ReturnType<typeof vi.fn<StreamApi['startStream']>>,
    requestId: string
): Promise<void> {
    startStream.mockResolvedValue({ ok: true, data: { requestId } })
    const result = await service.start(createRequest())
    expect(result).toEqual({ ok: true, data: { requestId } })
}

describe('chat stream service', () => {
    beforeEach(() => {
        useStreamStore.getState().reset()
    })

    afterEach(() => {
        vi.useRealTimers()
    })

    it('đăng ký một subscription và tạo entry khi start thành công', async () => {
        const { api, startStream, listenerCount } = createApi()
        const service = createChatStreamService({ api })

        await startOk(service, startStream, 'r1')

        expect(listenerCount()).toBe(1)
        expect(startStream).toHaveBeenCalledWith(createRequest())
        expect(useStreamStore.getState().requests.r1?.status).toBe('starting')
    })

    it('không đăng ký khi start thất bại và không tạo entry', async () => {
        const { api, startStream, listenerCount } = createApi()
        const service = createChatStreamService({ api })
        startStream.mockResolvedValue({
            ok: false,
            error: { code: 'NOT_CONFIGURED', message: 'Chưa có key.' }
        })

        const result = await service.start(createRequest())

        expect(result.ok).toBe(false)
        expect(listenerCount()).toBe(0)
        expect(useStreamStore.getState().requests).toEqual({})
    })

    it('chỉ dùng MỘT subscription cho nhiều stream', async () => {
        const { api, startStream, listenerCount } = createApi()
        const service = createChatStreamService({ api })

        await startOk(service, startStream, 'r1')
        await startOk(service, startStream, 'r2')

        expect(listenerCount()).toBe(1)
        expect(useStreamStore.getState().requests.r2).toBeDefined()
    })

    it('gỡ subscription khi stream cuối cùng kết thúc và gắn lại khi có stream mới', async () => {
        const { api, startStream, emit, listenerCount } = createApi()
        const service = createChatStreamService({ api })

        await startOk(service, startStream, 'r1')
        emit(started('r1'))
        emit(delta('r1', 1, { content: 'x' }))
        emit(done('r1', 2))

        expect(listenerCount()).toBe(0)

        await startOk(service, startStream, 'r2')
        expect(listenerCount()).toBe(1)
    })

    it('giữ subscription khi còn stream chưa kết thúc', async () => {
        const { api, startStream, emit, listenerCount } = createApi()
        const service = createChatStreamService({ api })

        await startOk(service, startStream, 'r1')
        await startOk(service, startStream, 'r2')
        emit(done('r1', 1))

        expect(listenerCount()).toBe(1)
        expect(useStreamStore.getState().requests.r2?.status).toBe('starting')
    })

    it('gộp sự kiện: bùng nổ delta gây rất ít lần cập nhật nhưng không mất chữ', async () => {
        vi.useFakeTimers()
        const { api, startStream, emit } = createApi()
        const service = createChatStreamService({ api })
        await startOk(service, startStream, 'r1')

        let notifications = 0
        const unsubscribe = useStreamStore.subscribe(() => {
            notifications += 1
        })

        for (let index = 1; index <= 50; index += 1) emit(delta('r1', index, { content: 'a' }))
        expect(notifications).toBe(0)

        await vi.advanceTimersByTimeAsync(STREAM_STORE_FLUSH_MS)
        unsubscribe()

        expect(notifications).toBe(1)
        expect(useStreamStore.getState().requests.r1?.content).toBe('a'.repeat(50))
    })

    it('sự kiện kết thúc ghi ngay mọi delta đang chờ', async () => {
        vi.useFakeTimers()
        const { api, startStream, emit } = createApi()
        const service = createChatStreamService({ api })
        await startOk(service, startStream, 'r1')

        emit(delta('r1', 1, { content: 'một ' }))
        emit(delta('r1', 2, { content: 'hai' }))
        emit(done('r1', 3))

        expect(useStreamStore.getState().requests.r1).toMatchObject({
            status: 'done',
            content: 'một hai',
            finishReason: 'stop'
        })
        expect(vi.getTimerCount()).toBe(0)
    })

    it('giữ sự kiện đến trước khi start resolve rồi áp dụng đủ', async () => {
        vi.useFakeTimers()
        const { api, startStream, emit } = createApi()
        const service = createChatStreamService({ api })

        let resolveStart: (result: Result<{ requestId: string }>) => void = () => undefined
        startStream.mockReturnValue(
            new Promise((resolve) => {
                resolveStart = resolve
            })
        )

        const startPromise = service.start(createRequest())
        emit(started('r1'))
        emit(delta('r1', 1, { content: 'sớm' }))
        emit(done('r1', 2))

        resolveStart({ ok: true, data: { requestId: 'r1' } })
        await startPromise

        expect(useStreamStore.getState().requests.r1).toMatchObject({
            status: 'done',
            content: 'sớm'
        })
        expect(useStreamStore.getState().orphanEventCount).toBe(0)
    })

    it('bỏ qua sự kiện của requestId không do service bắt đầu', async () => {
        vi.useFakeTimers()
        const { api, startStream, emit } = createApi()
        const service = createChatStreamService({ api })
        await startOk(service, startStream, 'r1')

        emit(delta('lạ', 1, { content: 'x' }))
        await vi.advanceTimersByTimeAsync(STREAM_STORE_FLUSH_MS)

        expect(useStreamStore.getState().requests.lạ).toBeUndefined()
        expect(useStreamStore.getState().orphanEventCount).toBe(1)
    })

    it('dispose hủy timer, buffer và subscription', async () => {
        vi.useFakeTimers()
        const { api, startStream, emit, listenerCount } = createApi()
        const service = createChatStreamService({ api })
        await startOk(service, startStream, 'r1')

        emit(delta('r1', 1, { content: 'chưa ghi' }))
        service.dispose()

        expect(listenerCount()).toBe(0)
        expect(vi.getTimerCount()).toBe(0)

        emit(done('r1', 2))
        expect(useStreamStore.getState().requests.r1?.content).toBe('')
    })

    it('không gửi key hay nội dung tin nhắn ra khỏi service', async () => {
        const { api, startStream, emit } = createApi()
        const service = createChatStreamService({ api })
        await startOk(service, startStream, 'r1')
        emit(done('r1', 1))

        const serialized = JSON.stringify(useStreamStore.getState().requests)
        expect(serialized).not.toContain('Bearer')
        expect(serialized).not.toContain('Authorization')
        expect(serialized).not.toContain('nvapi-')
    })
})
