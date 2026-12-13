import type { ChatUsage } from '../../../renderer/src/shared/types/ai'
import type { AppError, Result } from '../../../renderer/src/shared/types/result'
import type { StreamCompletion, StreamDelta } from '../../../renderer/src/shared/types/stream'
import type { ChatSendRequest } from '../../../renderer/src/shared/validators/chat.schema'
import {
    NETWORK_ERROR_MESSAGE,
    RESPONSE_PARSE_ERROR_MESSAGE,
    TIMEOUT_MESSAGE
} from './ai.constants'
import type { ChatStreamHandlers } from './chat.provider'
import { mapTransportFailure } from './nvidia.errors'
import { buildChatStreamRequestBody } from './nvidia.request'
import {
    NVIDIA_STREAM_IDLE_TIMEOUT_MS,
    NVIDIA_STREAM_MAX_CONSECUTIVE_MALFORMED,
    NVIDIA_STREAM_MAX_DURATION_MS,
    NVIDIA_STREAM_MAX_EVENT_CHARACTERS,
    NVIDIA_STREAM_MAX_TOTAL_BYTES,
    NVIDIA_STREAM_TERMINATOR
} from './nvidia.constants'
import { parseStreamChunkData } from './nvidia.stream.chunk'
import type { ChatStreamTransport } from './nvidia.transport'
import { createSseParser, SseEventTooLargeError, type SseEvent } from './sse.parser'

/** Phụ thuộc của luồng streaming NVIDIA. */
export interface NvidiaStreamDeps {
    /** Getter key CHỈ dùng trong Main; gọi lại cho mỗi yêu cầu, không cache. */
    getApiKey: () => Promise<Result<string>>
    /** Tầng HTTP streaming; test truyền bản giả. */
    transport: ChatStreamTransport
}

/** Kết quả một bước đọc từ stream. */
type NextChunk =
    { kind: 'value'; value: IteratorResult<Uint8Array> } | { kind: 'timeout' } | { kind: 'failure' }

/**
 * Đọc `iterator.next()` với giới hạn thời gian.
 *
 * Tách khỏi vòng lặp để idle timeout và overall timeout dùng chung một cơ chế, và để timer luôn
 * được dọn dù đọc xong hay timeout.
 */
function nextWithTimeout(
    iterator: AsyncIterator<Uint8Array>,
    timeoutMs: number
): Promise<NextChunk> {
    return new Promise<NextChunk>((resolve) => {
        let settled = false
        const finish = (result: NextChunk): void => {
            if (settled) return
            settled = true
            clearTimeout(timer)
            resolve(result)
        }

        const timer = setTimeout(() => finish({ kind: 'timeout' }), timeoutMs)

        iterator.next().then(
            (value) => finish({ kind: 'value', value }),
            () => finish({ kind: 'failure' })
        )
    })
}

/** Lỗi chuẩn hóa của một stream (message luôn do app viết sẵn). */
function streamError(code: AppError['code'], message: string): AppError {
    return { code, message }
}

/**
 * runNvidiaChatStream
 *
 * Chức năng chính: mở và đọc một luồng SSE của NVIDIA, chuyển từng mẩu văn bản cho `handlers`.
 *
 * Quy tắc:
 * - Key được đọc lại từ getter của Main ở MỖI lời gọi; thiếu key thì báo lỗi TRƯỚC khi gọi mạng.
 * - `reasoning_content` và `content` được cộng dồn riêng (không trộn, không bóc thẻ `<think>`).
 * - Một sự kiện hỏng bị bỏ qua và đếm; quá `NVIDIA_STREAM_MAX_CONSECUTIVE_MALFORMED` thì dừng
 *   stream với `RESPONSE_PARSE_ERROR` để không trả về câu trả lời thiếu chữ.
 * - Stream kết thúc KHÔNG có `[DONE]` nhưng đã có văn bản vẫn được coi là xong (dung nạp); kết
 *   thúc mà chưa có chữ nào là lỗi `RESPONSE_PARSE_ERROR`.
 * - Khi `signal` bị hủy: đóng kết nối rồi trả về, không gọi callback nào (manager phát `aborted`).
 *
 * @param deps Getter key và tầng HTTP streaming.
 * @param request Yêu cầu đã validate.
 * @param handlers Callback nhận delta/kết thúc/lỗi.
 * @param signal Signal do stream manager tạo riêng cho luồng này.
 *
 * @example
 * ```ts
 * await runNvidiaChatStream({ getApiKey, transport }, request, handlers, signal)
 * ```
 */
export async function runNvidiaChatStream(
    deps: NvidiaStreamDeps,
    request: ChatSendRequest,
    handlers: ChatStreamHandlers,
    signal: AbortSignal
): Promise<void> {
    const { getApiKey, transport } = deps

    const keyResult = await getApiKey()
    if (!keyResult.ok) {
        handlers.onError(keyResult.error, false)
        return
    }
    if (signal.aborted) return

    const outcome = await transport.postStream({
        body: buildChatStreamRequestBody(request),
        apiKey: keyResult.data,
        signal
    })

    if (!outcome.ok) {
        // Người dùng hủy trong lúc chờ header: manager tự phát `aborted`, không báo lỗi.
        if (signal.aborted) return
        handlers.onError(mapTransportFailure(outcome.failure), false)
        return
    }

    const response = outcome.response
    const parser = createSseParser({ maxEventCharacters: NVIDIA_STREAM_MAX_EVENT_CHARACTERS })
    const iterator = response.chunks[Symbol.asyncIterator]()

    // Hủy từ bên ngoài phải đóng kết nối HTTP thật sự (destroy), không chỉ bỏ vòng lặp.
    const destroyOnAbort = (): void => response.destroy()
    signal.addEventListener('abort', destroyOnAbort, { once: true })

    let reasoningSeen = false
    let contentSeen = false
    let finishReason: string | undefined
    let usage: ChatUsage | undefined

    let timedOut = false
    let readFailed = false
    let tooLarge = false
    let malformedExceeded = false
    let streamFailure: AppError | null = null
    let totalBytes = 0
    let malformedRun = 0

    const deadline = Date.now() + NVIDIA_STREAM_MAX_DURATION_MS

    /** Xử lý các sự kiện vừa tách được; trả `true` khi phải dừng đọc. */
    function handleEvents(events: SseEvent[]): boolean {
        for (const event of events) {
            if (event.data.trim() === NVIDIA_STREAM_TERMINATOR) {
                return true
            }

            const parsed = parseStreamChunkData(event.data)

            if (parsed.kind === 'malformed') {
                malformedRun += 1
                if (malformedRun > NVIDIA_STREAM_MAX_CONSECUTIVE_MALFORMED) {
                    malformedExceeded = true
                    return true
                }
                continue
            }

            malformedRun = 0

            if (parsed.kind === 'empty') continue

            if (parsed.kind === 'error') {
                streamFailure = parsed.error
                return true
            }

            if (parsed.finishReason !== undefined) finishReason = parsed.finishReason
            if (parsed.usage !== undefined) usage = parsed.usage

            const delta: StreamDelta = {}
            if (parsed.reasoning) {
                delta.reasoning = parsed.reasoning
                reasoningSeen = true
            }
            if (parsed.content) {
                delta.content = parsed.content
                contentSeen = true
            }
            if (delta.reasoning !== undefined || delta.content !== undefined)
                handlers.onDelta(delta)
        }

        return false
    }

    try {
        while (true) {
            if (signal.aborted) break

            const remaining = deadline - Date.now()
            if (remaining <= 0) {
                timedOut = true
                break
            }

            const next = await nextWithTimeout(
                iterator,
                Math.min(NVIDIA_STREAM_IDLE_TIMEOUT_MS, remaining)
            )

            if (next.kind === 'timeout') {
                timedOut = true
                break
            }
            if (next.kind === 'failure') {
                readFailed = true
                break
            }
            if (next.value.done) break

            const chunk = next.value.value
            totalBytes += chunk.byteLength
            if (totalBytes > NVIDIA_STREAM_MAX_TOTAL_BYTES) {
                tooLarge = true
                break
            }

            let events: SseEvent[]
            try {
                events = parser.push(chunk)
            } catch (error: unknown) {
                if (error instanceof SseEventTooLargeError) {
                    tooLarge = true
                    break
                }
                throw error
            }

            if (handleEvents(events)) break
        }

        // Server có thể đóng kết nối mà không gửi dòng trống cuối: vẫn xử lý phần còn lại thay vì
        // làm mất ký tự cuối của câu trả lời.
        if (
            !signal.aborted &&
            !timedOut &&
            !readFailed &&
            !tooLarge &&
            !malformedExceeded &&
            !streamFailure
        ) {
            try {
                handleEvents(parser.flush())
            } catch (error: unknown) {
                if (error instanceof SseEventTooLargeError) tooLarge = true
                else throw error
            }
        }
    } finally {
        signal.removeEventListener('abort', destroyOnAbort)
        // Luôn đóng Readable bên dưới: kết nối lỗi/treo không được giữ socket mở.
        response.destroy()
    }

    // Hủy do người dùng: manager là bên phát sự kiện terminal duy nhất.
    if (signal.aborted) return

    if (streamFailure) {
        handlers.onError(streamFailure, reasoningSeen || contentSeen)
        return
    }
    if (timedOut) {
        handlers.onError(streamError('TIMEOUT', TIMEOUT_MESSAGE), reasoningSeen || contentSeen)
        return
    }
    if (tooLarge) {
        handlers.onError(
            streamError('RESPONSE_PARSE_ERROR', RESPONSE_PARSE_ERROR_MESSAGE),
            reasoningSeen || contentSeen
        )
        return
    }
    if (malformedExceeded) {
        handlers.onError(
            streamError('RESPONSE_PARSE_ERROR', RESPONSE_PARSE_ERROR_MESSAGE),
            reasoningSeen || contentSeen
        )
        return
    }
    if (readFailed) {
        handlers.onError(
            streamError('NETWORK_ERROR', NETWORK_ERROR_MESSAGE),
            reasoningSeen || contentSeen
        )
        return
    }

    // Kết thúc bình thường: đã có chữ. Terminator chỉ là dấu hiệu kết thúc chứ không phải nội dung,
    // nên stream kết thúc mà không có chữ nào vẫn là phản hồi rỗng (giống cách F2 xử lý).
    if (reasoningSeen || contentSeen) {
        const completion: StreamCompletion = {}
        if (finishReason !== undefined) completion.finishReason = finishReason
        if (usage !== undefined) completion.usage = usage
        handlers.onDone(completion)
        return
    }

    handlers.onError(streamError('RESPONSE_PARSE_ERROR', RESPONSE_PARSE_ERROR_MESSAGE), false)
}
