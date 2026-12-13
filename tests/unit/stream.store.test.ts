import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { StreamEvent } from '@/shared/types/stream'
import { MAX_RETAINED_FINISHED_STREAMS } from '@/shared/constants/stream.constants'

const abortStream = vi.hoisted(() => vi.fn())

vi.mock('@/infrastructure/ai/ai.client', () => ({
    aiClient: { abortStream }
}))

import {
    selectIsStreaming,
    selectStreamRequest,
    useStreamStore
} from '@/features/chat/store/stream.store'

/** Sự kiện `started`. */
function started(requestId: string, seq = 0): StreamEvent {
    return { requestId, seq, type: 'started' }
}

/** Sự kiện delta. */
function delta(
    requestId: string,
    seq: number,
    payload: { reasoning?: string; content?: string }
): StreamEvent {
    return { requestId, seq, type: 'delta', ...payload }
}

/** Sự kiện `done`. */
function done(requestId: string, seq: number): StreamEvent {
    return {
        requestId,
        seq,
        type: 'done',
        finishReason: 'stop',
        usage: { totalTokens: 42 }
    }
}

/** Sự kiện `error`. */
function failed(requestId: string, seq: number, partial = false): StreamEvent {
    return {
        requestId,
        seq,
        type: 'error',
        error: { code: 'NETWORK_ERROR', message: 'Mất kết nối.' },
        partial
    }
}

describe('stream store', () => {
    beforeEach(() => {
        useStreamStore.getState().reset()
        vi.clearAllMocks()
    })

    it('begin tạo entry ở trạng thái `starting`', () => {
        useStreamStore.getState().begin('r1')

        const request = useStreamStore.getState().requests.r1
        expect(request).toMatchObject({
            requestId: 'r1',
            status: 'starting',
            content: '',
            reasoning: '',
            lastSeq: -1,
            ignoredEvents: 0
        })
    })

    it('begin không reset entry đã có', () => {
        useStreamStore.getState().begin('r1')
        useStreamStore.getState().applyEvent(delta('r1', 1, { content: 'x' }))

        useStreamStore.getState().begin('r1')

        expect(useStreamStore.getState().requests.r1).toMatchObject({
            status: 'streaming',
            content: 'x',
            lastSeq: 1
        })
    })

    it('chuyển `starting` → `streaming` khi nhận `started` rồi cộng dồn delta', () => {
        useStreamStore.getState().begin('r1')
        useStreamStore.getState().applyEvent(started('r1', 0))
        useStreamStore.getState().applyEvent(delta('r1', 1, { reasoning: 'nghĩ' }))
        useStreamStore.getState().applyEvent(delta('r1', 2, { content: 'Xin ' }))
        useStreamStore.getState().applyEvent(delta('r1', 3, { content: 'chào' }))

        expect(useStreamStore.getState().requests.r1).toMatchObject({
            status: 'streaming',
            reasoning: 'nghĩ',
            content: 'Xin chào',
            lastSeq: 3
        })
    })

    it('bỏ và đếm sự kiện trùng `seq` hoặc đến muộn', () => {
        useStreamStore.getState().begin('r1')
        useStreamStore.getState().applyEvent(delta('r1', 2, { content: 'b' }))
        useStreamStore.getState().applyEvent(delta('r1', 2, { content: 'b nữa' }))
        useStreamStore.getState().applyEvent(delta('r1', 1, { content: 'a' }))

        expect(useStreamStore.getState().requests.r1).toMatchObject({
            content: 'b',
            lastSeq: 2,
            ignoredEvents: 2
        })
    })

    it('bỏ sự kiện của requestId không xác định và đếm vào orphanEventCount', () => {
        useStreamStore.getState().applyEvent(delta('lạ', 1, { content: 'x' }))
        useStreamStore.getState().applyEvent(done('lạ', 2))

        expect(useStreamStore.getState().orphanEventCount).toBe(2)
        expect(useStreamStore.getState().requests.lạ).toBeUndefined()
    })

    it('tự tạo entry khi `started` đến trước lời gọi stream.start', () => {
        useStreamStore.getState().applyEvent(started('r1', 0))

        expect(useStreamStore.getState().requests.r1).toMatchObject({
            status: 'streaming',
            lastSeq: 0
        })
    })

    it('ghi metadata khi `done` và bỏ delta đến sau', () => {
        useStreamStore.getState().begin('r1')
        useStreamStore.getState().applyEvent(delta('r1', 1, { content: 'x' }))
        useStreamStore.getState().applyEvent(done('r1', 2))
        useStreamStore.getState().applyEvent(delta('r1', 3, { content: 'muộn' }))

        expect(useStreamStore.getState().requests.r1).toMatchObject({
            status: 'done',
            content: 'x',
            finishReason: 'stop',
            usage: { totalTokens: 42 },
            ignoredEvents: 1
        })
        expect(useStreamStore.getState().requests.r1?.finishedAt).toBeTypeOf('number')
    })

    it('ghi lỗi đã chuẩn hóa kèm partial', () => {
        useStreamStore.getState().begin('r1')
        useStreamStore.getState().applyEvent(failed('r1', 1, true))

        expect(useStreamStore.getState().requests.r1).toMatchObject({
            status: 'error',
            partial: true,
            error: { code: 'NETWORK_ERROR', message: 'Mất kết nối.' }
        })
    })

    it('ghi trạng thái aborted', () => {
        useStreamStore.getState().begin('r1')
        useStreamStore.getState().applyEvent({ requestId: 'r1', seq: 1, type: 'aborted' })

        expect(useStreamStore.getState().requests.r1?.status).toBe('aborted')
    })

    it('một lô sự kiện chỉ gây MỘT thông báo cho subscriber', () => {
        useStreamStore.getState().begin('r1')
        let notifications = 0
        const unsubscribe = useStreamStore.subscribe(() => {
            notifications += 1
        })

        const events: StreamEvent[] = []
        for (let index = 1; index <= 100; index += 1)
            events.push(delta('r1', index, { content: 'x' }))
        events.push(done('r1', 101))

        useStreamStore.getState().applyEvents(events)
        unsubscribe()

        expect(notifications).toBe(1)
        expect(useStreamStore.getState().requests.r1).toMatchObject({
            status: 'done',
            content: 'x'.repeat(100),
            lastSeq: 101
        })
    })

    it('áp dụng delta trước sự kiện kết thúc trong cùng một lô', () => {
        useStreamStore.getState().begin('r1')

        useStreamStore
            .getState()
            .applyEvents([
                delta('r1', 1, { content: 'phần ' }),
                delta('r1', 2, { content: 'cuối' }),
                done('r1', 3)
            ])

        expect(useStreamStore.getState().requests.r1).toMatchObject({
            status: 'done',
            content: 'phần cuối'
        })
    })

    it('chỉ giữ số yêu cầu đã kết thúc trong giới hạn', () => {
        for (let index = 0; index <= MAX_RETAINED_FINISHED_STREAMS; index += 1) {
            const requestId = `r${index}`
            useStreamStore.getState().begin(requestId)
            useStreamStore
                .getState()
                .applyEvents([delta(requestId, 1, { content: 'x' }), done(requestId, 2)])
        }

        const requests = useStreamStore.getState().requests
        expect(Object.keys(requests)).toHaveLength(MAX_RETAINED_FINISHED_STREAMS)
        expect(requests.r0).toBeUndefined()
        expect(requests[`r${MAX_RETAINED_FINISHED_STREAMS}`]).toBeDefined()
    })

    it('không dọn yêu cầu đang chạy khi dọn bớt yêu cầu đã kết thúc', () => {
        useStreamStore.getState().begin('active')
        for (let index = 0; index <= MAX_RETAINED_FINISHED_STREAMS; index += 1) {
            const requestId = `r${index}`
            useStreamStore.getState().begin(requestId)
            useStreamStore.getState().applyEvent(done(requestId, 1))
        }

        expect(useStreamStore.getState().requests.active).toBeDefined()
    })

    it('clearFinished chỉ xóa yêu cầu đã kết thúc', () => {
        useStreamStore.getState().begin('active')
        useStreamStore.getState().begin('finished')
        useStreamStore.getState().applyEvent(done('finished', 1))

        useStreamStore.getState().clearFinished()

        expect(useStreamStore.getState().requests.active).toBeDefined()
        expect(useStreamStore.getState().requests.finished).toBeUndefined()
    })

    it('clear và reset xóa state', () => {
        useStreamStore.getState().begin('r1')
        useStreamStore.getState().clear('r1')
        expect(useStreamStore.getState().requests.r1).toBeUndefined()

        useStreamStore.getState().begin('r2')
        useStreamStore.getState().applyEvent(delta('lạ', 1, { content: 'x' }))
        useStreamStore.getState().reset()

        expect(useStreamStore.getState().requests).toEqual({})
        expect(useStreamStore.getState().orphanEventCount).toBe(0)
    })

    it('action abort đi qua infrastructure, không tự đổi trạng thái', async () => {
        useStreamStore.getState().begin('r1')
        abortStream.mockResolvedValue({ ok: true, data: undefined })

        await useStreamStore.getState().abort('r1')

        expect(abortStream).toHaveBeenCalledWith('r1')
        expect(useStreamStore.getState().requests.r1?.status).toBe('starting')
    })

    it('selector đọc đúng một yêu cầu và cờ đang chạy', () => {
        useStreamStore.getState().begin('r1')
        const state = useStreamStore.getState()

        expect(selectStreamRequest('r1')(state)?.requestId).toBe('r1')
        expect(selectStreamRequest('khác')(state)).toBeUndefined()
        expect(selectStreamRequest(null)(state)).toBeUndefined()
        expect(selectIsStreaming('r1')(state)).toBe(true)

        useStreamStore.getState().applyEvent(done('r1', 1))
        expect(selectIsStreaming('r1')(useStreamStore.getState())).toBe(false)
    })
})
