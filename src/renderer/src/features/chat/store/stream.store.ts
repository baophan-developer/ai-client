import { create } from 'zustand'
import { MAX_RETAINED_FINISHED_STREAMS } from '@/shared/constants/stream.constants'
import type { ChatUsage } from '@/shared/types/ai'
import type { AppError } from '@/shared/types/result'
import type { StreamEvent, StreamRequestStatus } from '@/shared/types/stream'
import { aiClient } from '@/infrastructure/ai/ai.client'

/**
 * Trạng thái của một yêu cầu streaming trong Renderer.
 *
 * `content` và `reasoning` là chuỗi văn bản do model sinh ra — dữ liệu KHÔNG tin cậy. Store chỉ
 * giữ chúng dưới dạng chuỗi; không render HTML ở đây (F7 làm việc đó với sanitize).
 */
export type StreamRequestState = {
    /** `requestId` do Main sinh và trả về. */
    requestId: string
    /** `starting` cho tới sự kiện `started`, sau đó là trạng thái theo sự kiện. */
    status: StreamRequestStatus
    /** Văn bản trả lời đã cộng dồn. */
    content: string
    /** Văn bản suy luận đã cộng dồn (tách riêng khỏi content). */
    reasoning: string
    /** Lý do model dừng, khi có. */
    finishReason?: string
    /** Thống kê token, khi có. */
    usage?: ChatUsage
    /** Lỗi đã chuẩn hóa (không chứa key/header/body thô). */
    error?: AppError
    /** Với trạng thái `error`: đã có văn bản nào được nhận trước khi lỗi hay chưa. */
    partial?: boolean
    /** `seq` lớn nhất đã áp dụng; dùng để bỏ sự kiện trùng/đến muộn. */
    lastSeq: number
    /** Số sự kiện bị bỏ do trùng hoặc sai thứ tự (chẩn đoán). */
    ignoredEvents: number
    /** Thời điểm bắt đầu (ms). */
    startedAt: number
    /** Thời điểm nhận sự kiện kết thúc (ms), khi đã kết thúc. */
    finishedAt?: number
}

/** Trạng thái và action của store streaming. */
export interface StreamStoreState {
    /** Các yêu cầu đang giữ, theo `requestId`. */
    requests: Record<string, StreamRequestState>
    /** Số sự kiện bị bỏ vì `requestId` không xác định (chẩn đoán). */
    orphanEventCount: number
    /** Tạo (hoặc giữ nguyên) entry `starting` cho một requestId. */
    begin(requestId: string): void
    /** Áp dụng MỘT lô sự kiện trong một lần cập nhật state (throttling ở tầng service). */
    applyEvents(events: StreamEvent[]): void
    /** Áp dụng một sự kiện; tiện cho test và cho nơi chỉ có một sự kiện. */
    applyEvent(event: StreamEvent): void
    /** Gửi lệnh hủy stream tới Main (trạng thái chờ sự kiện `aborted`). */
    abort(requestId: string): Promise<void>
    /** Xóa một yêu cầu khỏi store. */
    clear(requestId: string): void
    /** Xóa mọi yêu cầu đã kết thúc. */
    clearFinished(): void
    /** Đưa store về trạng thái rỗng. */
    reset(): void
}

/** Trạng thái ban đầu, tách ra để `reset` không tạo object mới mỗi lần. */
const INITIAL_STATE = {
    requests: {} as Record<string, StreamRequestState>,
    orphanEventCount: 0
}

/** Trạng thái kết thúc? */
function isTerminalStatus(status: StreamRequestStatus): boolean {
    return status === 'done' || status === 'error' || status === 'aborted'
}

/** Tạo entry mới cho một requestId. */
function createRequestState(requestId: string, now: number): StreamRequestState {
    return {
        requestId,
        status: 'starting',
        content: '',
        reasoning: '',
        lastSeq: -1,
        ignoredEvents: 0,
        startedAt: now
    }
}

/**
 * Áp dụng một sự kiện lên entry hiện có (hoặc tạo mới từ `started`).
 *
 * Trả `null` khi sự kiện phải bị bỏ hoàn toàn (unknown requestId với sự kiện không phải `started`).
 */
function reduceEvent(
    current: StreamRequestState | undefined,
    event: StreamEvent,
    now: number
): StreamRequestState | null | 'ignored' {
    if (!current) {
        // `started` có thể đến trước khi lời gọi `stream.start` resolve ở Renderer; chấp nhận nó để
        // không mất trạng thái, còn mọi sự kiện khác cho id lạ đều bị bỏ.
        if (event.type !== 'started') return null
        return {
            ...createRequestState(event.requestId, now),
            status: 'streaming',
            lastSeq: event.seq
        }
    }

    if (isTerminalStatus(current.status) || event.seq <= current.lastSeq) return 'ignored'

    const next: StreamRequestState = { ...current, lastSeq: event.seq }

    switch (event.type) {
        case 'started':
            if (next.status === 'starting') next.status = 'streaming'
            return next
        case 'delta':
            if (next.status === 'starting') next.status = 'streaming'
            if (event.reasoning) next.reasoning += event.reasoning
            if (event.content) next.content += event.content
            return next
        case 'done':
            next.status = 'done'
            next.finishedAt = now
            if (event.finishReason !== undefined) next.finishReason = event.finishReason
            if (event.usage !== undefined) next.usage = event.usage
            return next
        case 'error':
            next.status = 'error'
            next.finishedAt = now
            next.error = event.error
            next.partial = event.partial
            return next
        case 'aborted':
            next.status = 'aborted'
            next.finishedAt = now
            return next
    }
}

/**
 * Giữ số yêu cầu đã kết thúc trong giới hạn, bỏ cái cũ nhất trước.
 *
 * Chỉ đụng tới yêu cầu đã kết thúc; yêu cầu đang chạy không bao giờ bị dọn.
 */
function pruneFinished(
    requests: Record<string, StreamRequestState>
): Record<string, StreamRequestState> {
    const finished = Object.values(requests)
        .filter((request) => isTerminalStatus(request.status))
        .sort((a, b) => (a.finishedAt ?? 0) - (b.finishedAt ?? 0))

    const excess = finished.length - MAX_RETAINED_FINISHED_STREAMS
    if (excess <= 0) return requests

    const next = { ...requests }
    for (const request of finished.slice(0, excess)) delete next[request.requestId]
    return next
}

/**
 * useStreamStore
 *
 * Chức năng chính: giữ trạng thái streaming trong bộ nhớ Renderer, tách hoàn toàn khỏi dữ liệu
 * phiên được lưu (F4/F5).
 *
 * Tính năng:
 * - Áp dụng sự kiện theo `seq`, bỏ sự kiện trùng/đến muộn và đếm để chẩn đoán.
 * - `applyEvents` áp dụng cả lô trong MỘT lần `set` để React không re-render theo từng delta.
 * - Giữ tối đa `MAX_RETAINED_FINISHED_STREAMS` yêu cầu đã kết thúc.
 * - Không chứa key, header hay lỗi thô: chỉ `AppError` đã chuẩn hóa.
 *
 * Cách dùng:
 * @example
 * ```tsx
 * const state = useStreamStore((s) => s.requests[requestId])
 * ```
 */
export const useStreamStore = create<StreamStoreState>((set, get) => ({
    ...INITIAL_STATE,

    begin(requestId: string): void {
        set((state) => {
            if (state.requests[requestId]) return state
            return {
                ...state,
                requests: {
                    ...state.requests,
                    [requestId]: createRequestState(requestId, Date.now())
                }
            }
        })
    },

    applyEvents(events: StreamEvent[]): void {
        if (events.length === 0) return

        set((state) => {
            let requests = state.requests
            let orphanEventCount = state.orphanEventCount
            let changed = false

            for (const event of events) {
                const current = requests[event.requestId]
                const next = reduceEvent(current, event, Date.now())

                if (next === null) {
                    orphanEventCount += 1
                    continue
                }
                if (next === 'ignored') {
                    if (!current) continue
                    requests = {
                        ...requests,
                        [event.requestId]: {
                            ...current,
                            ignoredEvents: current.ignoredEvents + 1
                        }
                    }
                    changed = true
                    continue
                }

                requests = { ...requests, [event.requestId]: next }
                changed = true
            }

            if (!changed && orphanEventCount === state.orphanEventCount) return state

            if (changed) requests = pruneFinished(requests)
            return { ...state, requests, orphanEventCount }
        })
    },

    applyEvent(event: StreamEvent): void {
        get().applyEvents([event])
    },

    async abort(requestId: string): Promise<void> {
        // Kết quả chỉ là "đã gửi lệnh"; trạng thái thật đến từ sự kiện `aborted` của Main.
        await aiClient.abortStream(requestId)
    },

    clear(requestId: string): void {
        set((state) => {
            if (!state.requests[requestId]) return state
            const requests = { ...state.requests }
            delete requests[requestId]
            return { ...state, requests }
        })
    },

    clearFinished(): void {
        set((state) => {
            const requests = Object.fromEntries(
                Object.entries(state.requests).filter(
                    ([, request]) => !isTerminalStatus(request.status)
                )
            )
            return { ...state, requests }
        })
    },

    reset(): void {
        set({ ...INITIAL_STATE, requests: {} })
    }
}))

/**
 * Chọn trạng thái của một yêu cầu (theo id) để component subscribe đúng phần cần dùng.
 *
 * @param requestId `requestId` cần đọc, hoặc `null` khi chưa có.
 * @returns Selector cho `useStreamStore`.
 *
 * @example
 * ```tsx
 * const state = useStreamStore(selectStreamRequest(requestId))
 * ```
 */
export const selectStreamRequest =
    (requestId: string | null) =>
    (state: StreamStoreState): StreamRequestState | undefined =>
        requestId ? state.requests[requestId] : undefined

/**
 * Cho biết một yêu cầu đang chạy (đã gửi, chưa có sự kiện kết thúc).
 *
 * @param requestId `requestId` cần kiểm tra.
 * @returns Selector trả `boolean`.
 *
 * @example
 * ```tsx
 * const isStreaming = useStreamStore(selectIsStreaming(requestId))
 * ```
 */
export const selectIsStreaming =
    (requestId: string | null) =>
    (state: StreamStoreState): boolean => {
        const request = requestId ? state.requests[requestId] : undefined
        return request?.status === 'starting' || request?.status === 'streaming'
    }
