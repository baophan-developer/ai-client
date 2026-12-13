import { aiClient } from '@/infrastructure/ai/ai.client'
import { STREAM_STORE_FLUSH_MS } from '@/shared/constants/stream.constants'
import type { Result } from '@/shared/types/result'
import type { StreamEvent, StreamStartRequest } from '@/shared/types/stream'
import { isTerminalStreamEvent } from '@/shared/validators/stream.guard'
import { useStreamStore } from '../store/stream.store'

/** Phần API Preload mà service cần; tách ra để test không cần `window.api`. */
export interface StreamApi {
    startStream(request: StreamStartRequest): Promise<Result<{ requestId: string }>>
    onStreamEvent(listener: (event: StreamEvent) => void): () => void
}

/** Tùy chọn của stream service. */
export interface ChatStreamServiceOptions {
    /** Cầu nối Preload, mặc định là `aiClient`. */
    api?: StreamApi
    /** Khoảng gộp sự kiện trước khi ghi store (ms). */
    flushMs?: number
}

/** Hợp đồng của stream service. */
export interface ChatStreamService {
    /** Bắt đầu một luồng; đăng ký key và đưa entry vào store khi Main trả `requestId`. */
    start(request: StreamStartRequest): Promise<Result<{ requestId: string }>>
    /** Gỡ subscription và xóa buffer (gọi khi unmount/teardown của app). */
    dispose(): void
}

/**
 * createChatStreamService
 *
 * Chức năng chính: cầu nối giữa sự kiện streaming của Main và store Renderer.
 *
 * Vì sao cần lớp này thay vì mỗi component tự đăng ký:
 * - Chỉ có MỘT subscription dùng chung, gỡ đi khi không còn stream nào (không tích lũy listener).
 * - Sự kiện được gộp theo nhịp `flushMs` rồi ghi store trong một lần, nên N delta không gây N lần
 *   re-render; sự kiện kết thúc luôn ghi ngay và kéo theo mọi delta đang chờ (không mất chữ).
 * - Sự kiện đến trước khi `stream.start` resolve được giữ trong buffer, tránh mất `started`/`done`.
 *
 * @param options Cầu nối API và nhịp gộp.
 * @returns Service dùng cho hook/store.
 *
 * @example
 * ```ts
 * const service = createChatStreamService()
 * const started = await service.start({ messages, settings })
 * ```
 */
export function createChatStreamService(options: ChatStreamServiceOptions = {}): ChatStreamService {
    const api = options.api ?? aiClient
    const flushMs = options.flushMs ?? STREAM_STORE_FLUSH_MS

    /** Sự kiện đang chờ ghi store. */
    let pending: StreamEvent[] = []
    let timer: ReturnType<typeof setTimeout> | null = null
    let unsubscribe: (() => void) | null = null
    /** requestId đang chạy; dùng để biết khi nào được gỡ subscription. */
    const active = new Set<string>()

    function clearTimer(): void {
        if (!timer) return
        clearTimeout(timer)
        timer = null
    }

    function maybeReleaseSubscription(): void {
        if (active.size > 0 || pending.length > 0 || !unsubscribe) return
        unsubscribe()
        unsubscribe = null
    }

    function flush(): void {
        clearTimer()
        if (pending.length === 0) return

        const batch = pending
        pending = []
        useStreamStore.getState().applyEvents(batch)

        for (const event of batch) {
            if (isTerminalStreamEvent(event)) active.delete(event.requestId)
        }

        maybeReleaseSubscription()
    }

    function scheduleFlush(): void {
        if (timer) return
        timer = setTimeout(flush, flushMs)
    }

    function handleEvent(event: StreamEvent): void {
        pending.push(event)

        // Chỉ ghi ngay khi stream đã được service biết tới; nếu chưa (event đến trước kết quả
        // `stream.start`) thì để buffer chờ, tránh bỏ mất sự kiện của requestId chưa đăng ký.
        if (isTerminalStreamEvent(event) && active.has(event.requestId)) {
            flush()
            return
        }

        scheduleFlush()
    }

    function ensureSubscribed(): void {
        if (unsubscribe) return
        // Luôn chuẩn hóa về `null`: nếu cầu nối trả về `undefined` (ví dụ mock thiếu), lần đăng ký
        // sau vẫn phải gắn listener mới thay vì tưởng đã có.
        unsubscribe = api.onStreamEvent(handleEvent) ?? null
    }

    async function start(request: StreamStartRequest): Promise<Result<{ requestId: string }>> {
        ensureSubscribed()

        const result = await api.startStream(request)
        if (!result.ok) {
            maybeReleaseSubscription()
            return result
        }

        const { requestId } = result.data
        active.add(requestId)
        useStreamStore.getState().begin(requestId)

        // Có thể đã có sự kiện của chính requestId này trong buffer: ghi ngay để không trễ.
        if (pending.some((event) => event.requestId === requestId)) flush()

        return result
    }

    function dispose(): void {
        clearTimer()
        pending = []
        active.clear()
        if (unsubscribe) {
            unsubscribe()
            unsubscribe = null
        }
    }

    return { start, dispose }
}

/**
 * Instance dùng chung cho toàn Renderer.
 *
 * F6 nên dùng instance này (hoặc `useStreamRequest`) thay vì tự đăng ký sự kiện, để chỉ có một
 * subscription.
 */
export const chatStreamService = createChatStreamService()
