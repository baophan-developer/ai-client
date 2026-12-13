import { randomUUID } from 'node:crypto'
import type { ChatUsage } from '../../../renderer/src/shared/types/ai'
import type { AppError, Result } from '../../../renderer/src/shared/types/result'
import type {
    StreamDelta,
    StreamEvent,
    StreamStartRequest
} from '../../../renderer/src/shared/types/stream'
import { fail, ok } from '../../../renderer/src/shared/utils/result'
import {
    INVALID_REQUEST_MESSAGE,
    TOO_MANY_STREAMS_MESSAGE,
    UNEXPECTED_ERROR_MESSAGE
} from './ai.constants'
import type { ChatProvider } from './chat.provider'
import {
    MAX_ACTIVE_STREAMS,
    MAX_ACTIVE_STREAMS_PER_WINDOW,
    STREAM_DELTA_FLUSH_INTERVAL_MS
} from './stream.constants'

/**
 * Phần tối thiểu của `webContents` mà manager cần.
 *
 * Nhờ interface này, manager không import `electron` và test được bằng target giả; adapter thật
 * nằm ở `stream.provider.ts`.
 */
export interface StreamTarget {
    /** `webContents.id` của cửa sổ đã bắt đầu stream. */
    readonly id: number
    /** Cửa sổ còn sống hay không. */
    isDestroyed(): boolean
    /** Gửi một sự kiện tới chính cửa sổ này. */
    send(channel: string, event: StreamEvent): void
    /**
     * Đăng ký nhận tin khi cửa sổ không còn dùng được: bị hủy, renderer crash, hoặc frame chính
     * điều hướng/reload. Trả về hàm gỡ đăng ký (gọi được nhiều lần, không ném lỗi).
     */
    onGone(listener: () => void): () => void
}

/** Tùy chọn của stream manager. */
export interface StreamManagerOptions {
    /** Provider dùng để mở luồng. */
    provider: ChatProvider
    /** Kênh IPC để đẩy sự kiện; manager không tự biết tên kênh. */
    eventChannel: string
    /** Sinh requestId; Main là bên quyết định (mặc định `randomUUID`). */
    createRequestId?: () => string
    /** Nhịp gộp delta (ms). */
    flushIntervalMs?: number
    /** Giới hạn toàn app. */
    maxActiveStreams?: number
    /** Giới hạn mỗi cửa sổ. */
    maxActiveStreamsPerWindow?: number
}

/** Tham số `start`; `request` đã được IPC handler validate. */
export interface StartStreamInput {
    request: StreamStartRequest
    target: StreamTarget
}

/** Tham số `abort`. */
export interface AbortStreamInput {
    requestId: string
    /** `webContents.id` của cửa sổ yêu cầu hủy. */
    requesterId: number
}

/** Hợp đồng của stream manager. */
export interface StreamManager {
    /** Đăng ký và bắt đầu một luồng; trả `requestId` ngay, không chờ mạng. */
    start(input: StartStreamInput): Result<{ requestId: string }>
    /**
     * Có thể mở thêm một luồng cho cửa sổ này hay không (kiểm tra giới hạn toàn app + mỗi cửa sổ).
     *
     * Tách khỏi `start` để tầng gọi kiểm tra điều kiện TRƯỚC khi ghi bất kỳ dữ liệu nào (F6 D2).
     */
    canStart(targetId: number): boolean
    /** Hủy một luồng; idempotent, chỉ cửa sổ sở hữu mới hủy được. */
    abort(input: AbortStreamInput): void
    /** Hủy toàn bộ luồng (dùng khi app thoát). */
    dispose(): void
    /** Số luồng đang hoạt động — dùng cho test rò rỉ và chẩn đoán. */
    activeStreamCount(): number
}

/** Một mẩu văn bản đang chờ gộp; giữ thứ tự giữa reasoning và content. */
type PendingDelta = { kind: 'reasoning' | 'content'; text: string }

/** Payload của sự kiện kết thúc (chưa có requestId/seq). */
type TerminalPayload =
    | { type: 'done'; finishReason?: string; usage?: ChatUsage }
    | { type: 'error'; error: AppError; partial: boolean }
    | { type: 'aborted' }

/** Payload mọi sự kiện (chưa có requestId/seq). */
type EventPayload = { type: 'started' } | ({ type: 'delta' } & StreamDelta) | TerminalPayload

/** Trạng thái của một luồng đang chạy. */
interface ActiveStream {
    requestId: string
    target: StreamTarget
    controller: AbortController
    seq: number
    pending: PendingDelta[]
    timer: ReturnType<typeof setInterval> | null
    terminal: boolean
}

/** Listener vòng đời đã gắn cho một cửa sổ. */
interface TargetBinding {
    target: StreamTarget
    activeCount: number
    /** Gỡ mọi listener vòng đời đã gắn cho cửa sổ. */
    stopWatching: () => void
}

/**
 * createStreamManager
 *
 * Chức năng chính: quản lý vòng đời mọi luồng streaming ở Main.
 *
 * Trách nhiệm:
 * - Đăng ký theo `requestId`, giới hạn số luồng toàn app/cửa sổ, từ chối id trùng.
 * - Gộp delta theo nhịp cố định và LUÔN đẩy hết delta trước sự kiện kết thúc.
 * - Bảo đảm đúng một sự kiện kết thúc (`done` | `error` | `aborted`), `seq` tăng dần từ 0.
 * - Dọn sạch registry, timer và listener khi stream xong, lỗi, bị hủy, cửa sổ bị hủy, renderer
 *   crash hoặc điều hướng lại.
 * - Chỉ gửi tới `webContents` đã bắt đầu stream; không bao giờ broadcast.
 *
 * @param options Provider, kênh sự kiện và các giới hạn.
 * @returns Manager dùng cho IPC handler.
 *
 * @example
 * ```ts
 * const manager = createStreamManager({ provider, eventChannel: IPC.AI_STREAM_EVENT })
 * const started = manager.start({ request, target })
 * ```
 */
export function createStreamManager(options: StreamManagerOptions): StreamManager {
    const {
        provider,
        eventChannel,
        createRequestId = randomUUID,
        flushIntervalMs = STREAM_DELTA_FLUSH_INTERVAL_MS,
        maxActiveStreams = MAX_ACTIVE_STREAMS,
        maxActiveStreamsPerWindow = MAX_ACTIVE_STREAMS_PER_WINDOW
    } = options

    const streams = new Map<string, ActiveStream>()
    const bindings = new Map<number, TargetBinding>()

    /** Gửi sự kiện nếu cửa sổ còn sống; trả `false` khi không gửi được. */
    function sendEvent(entry: ActiveStream, event: StreamEvent): boolean {
        if (entry.target.isDestroyed()) return false
        try {
            entry.target.send(eventChannel, event)
            return true
        } catch {
            return false
        }
    }

    /** Tạo sự kiện kế tiếp với `seq` tăng dần. */
    function nextEvent(entry: ActiveStream, payload: EventPayload): StreamEvent {
        entry.seq += 1
        const base = { requestId: entry.requestId, seq: entry.seq }

        switch (payload.type) {
            case 'started':
                return { ...base, type: 'started' }
            case 'delta': {
                const event: StreamEvent = { ...base, type: 'delta' }
                if (payload.reasoning !== undefined) event.reasoning = payload.reasoning
                if (payload.content !== undefined) event.content = payload.content
                return event
            }
            case 'done': {
                const event: StreamEvent = { ...base, type: 'done' }
                if (payload.finishReason !== undefined) event.finishReason = payload.finishReason
                if (payload.usage !== undefined) event.usage = payload.usage
                return event
            }
            case 'error':
                return { ...base, type: 'error', error: payload.error, partial: payload.partial }
            case 'aborted':
                return { ...base, type: 'aborted' }
        }
    }

    /** Dọn entry: dừng timer, xóa registry, nhả listener của cửa sổ nếu không còn luồng. */
    function disposeEntry(entry: ActiveStream): void {
        entry.terminal = true
        entry.pending = []
        if (entry.timer) {
            clearInterval(entry.timer)
            entry.timer = null
        }
        if (streams.get(entry.requestId) === entry) streams.delete(entry.requestId)
        releaseTarget(entry.target.id)
    }

    /** Hủy upstream rồi dọn entry (không gửi sự kiện nào). */
    function discardEntry(entry: ActiveStream): void {
        entry.controller.abort()
        disposeEntry(entry)
    }

    /** Đẩy phần delta đang gộp; trả `false` khi cửa sổ đã biến mất. */
    function flushPending(entry: ActiveStream): boolean {
        if (entry.pending.length === 0) return true

        const pending = entry.pending
        entry.pending = []

        for (const item of pending) {
            const event =
                item.kind === 'reasoning'
                    ? nextEvent(entry, { type: 'delta', reasoning: item.text })
                    : nextEvent(entry, { type: 'delta', content: item.text })
            if (!sendEvent(entry, event)) return false
        }

        return true
    }

    /** Kết thúc một luồng: flush delta trước, rồi phát đúng một sự kiện terminal. */
    function terminate(entry: ActiveStream, terminal: TerminalPayload): void {
        if (entry.terminal || streams.get(entry.requestId) !== entry) return

        if (!flushPending(entry)) {
            discardEntry(entry)
            return
        }

        if (entry.terminal) return

        entry.terminal = true
        sendEvent(entry, nextEvent(entry, terminal))
        disposeEntry(entry)
    }

    /** Gom delta vào buffer; gộp các mẩu liền nhau cùng loại để giảm số sự kiện IPC. */
    function queueDelta(entry: ActiveStream, delta: StreamDelta): void {
        if (entry.terminal || streams.get(entry.requestId) !== entry) return

        if (delta.reasoning) appendPending(entry, 'reasoning', delta.reasoning)
        if (delta.content) appendPending(entry, 'content', delta.content)
    }

    function appendPending(entry: ActiveStream, kind: PendingDelta['kind'], text: string): void {
        const last = entry.pending[entry.pending.length - 1]
        if (last && last.kind === kind) {
            last.text += text
            return
        }
        entry.pending.push({ kind, text })
    }

    /** Hủy mọi luồng của một cửa sổ mà không gửi sự kiện (cửa sổ đã chết/điều hướng). */
    function discardTargetStreams(targetId: number): void {
        for (const entry of Array.from(streams.values())) {
            if (entry.target.id === targetId) discardEntry(entry)
        }
    }

    /** Nhả một lượt dùng listener của cửa sổ; gỡ hết listener khi không còn luồng nào. */
    function releaseTarget(targetId: number): void {
        const binding = bindings.get(targetId)
        if (!binding) return

        binding.activeCount -= 1
        if (binding.activeCount > 0) return

        try {
            binding.stopWatching()
        } catch {
            // Cửa sổ đã bị hủy: gỡ listener thất bại không phải lỗi.
        }
        bindings.delete(targetId)
    }

    /** Gắn listener vòng đời cho cửa sổ (một lần cho tới khi không còn luồng nào). */
    function bindTarget(target: StreamTarget): TargetBinding {
        const existing = bindings.get(target.id)
        if (existing) {
            existing.activeCount += 1
            return existing
        }

        // Cửa sổ có thể đã ở trạng thái không đăng ký được listener; khi đó `sendEvent` sẽ phát
        // hiện `isDestroyed()` và dọn stream ngay ở sự kiện đầu tiên.
        let stopWatching: () => void = () => undefined
        try {
            stopWatching = target.onGone(() => discardTargetStreams(target.id))
        } catch {
            // Không có listener cũng không làm rò rỉ: stream vẫn được dọn theo terminal/isDestroyed.
        }

        const binding: TargetBinding = { target, activeCount: 1, stopWatching }
        bindings.set(target.id, binding)
        return binding
    }

    function canStart(targetId: number): boolean {
        if (streams.size >= maxActiveStreams) return false

        const binding = bindings.get(targetId)
        return !(binding && binding.activeCount >= maxActiveStreamsPerWindow)
    }

    function start(input: StartStreamInput): Result<{ requestId: string }> {
        const { request, target } = input

        if (!canStart(target.id)) {
            return fail('TOO_MANY_STREAMS', TOO_MANY_STREAMS_MESSAGE)
        }

        const requestId = createRequestId()
        if (streams.has(requestId)) {
            return fail('INVALID_INPUT', INVALID_REQUEST_MESSAGE)
        }

        const entry: ActiveStream = {
            requestId,
            target,
            controller: new AbortController(),
            seq: -1,
            pending: [],
            timer: null,
            terminal: false
        }

        streams.set(requestId, entry)
        bindTarget(target)

        // Sự kiện đầu tiên luôn là `started` (seq 0) để Renderer chuyển trạng thái ngay.
        if (!sendEvent(entry, nextEvent(entry, { type: 'started' }))) {
            discardEntry(entry)
            return ok({ requestId })
        }

        entry.timer = setInterval(() => {
            if (!flushPending(entry)) discardEntry(entry)
        }, flushIntervalMs)

        void provider
            .streamChat(
                request,
                {
                    onDelta: (delta) => queueDelta(entry, delta),
                    onDone: (completion) =>
                        terminate(entry, {
                            type: 'done',
                            finishReason: completion.finishReason,
                            usage: completion.usage
                        }),
                    onError: (error, partial) => terminate(entry, { type: 'error', error, partial })
                },
                entry.controller.signal
            )
            .catch(() => {
                // Provider không được ném lỗi; nếu vẫn ném thì đóng stream cho UI không treo.
                terminate(entry, {
                    type: 'error',
                    error: { code: 'UNKNOWN', message: UNEXPECTED_ERROR_MESSAGE },
                    partial: false
                })
            })

        return ok({ requestId })
    }

    function abort(input: AbortStreamInput): void {
        const entry = streams.get(input.requestId)
        // Chỉ cửa sổ đã bắt đầu stream mới hủy được; id lạ hoặc của cửa sổ khác là no-op.
        if (!entry || entry.target.id !== input.requesterId) return

        entry.controller.abort()
        terminate(entry, { type: 'aborted' })
    }

    function dispose(): void {
        for (const entry of Array.from(streams.values())) discardEntry(entry)
        streams.clear()
        bindings.clear()
    }

    return {
        start,
        canStart,
        abort,
        dispose,
        activeStreamCount: () => streams.size
    }
}
