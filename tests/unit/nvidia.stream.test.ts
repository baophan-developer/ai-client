import { afterEach, describe, expect, it, vi } from 'vitest'
import { fail, ok } from '@/shared/utils/result'
import type { AppError, Result } from '@/shared/types/result'
import type { StreamCompletion, StreamDelta } from '@/shared/types/stream'
import type { ChatSendRequest } from '@/shared/validators/chat.schema'
import { NVIDIA_STREAM_MAX_TOTAL_BYTES } from '@main/services/ai/nvidia.constants'
import type { ChatStreamHandlers } from '@main/services/ai/chat.provider'
import { runNvidiaChatStream } from '@main/services/ai/nvidia.stream'
import type {
    ChatStreamTransport,
    StreamResponse,
    StreamTransportOutcome
} from '@main/services/ai/nvidia.transport'

const API_KEY = 'nvapi-stream-client-key'
const encoder = new TextEncoder()

/** Một dòng `data:` theo ĐỊNH DẠNG GIẢ ĐỊNH của SSE OpenAI-compatible. */
function sse(payload: unknown): Uint8Array {
    return encoder.encode(`data: ${JSON.stringify(payload)}\n\n`)
}

/** Terminator đã xác nhận bởi OpenAPI của model. */
const TERMINATOR = encoder.encode('data: [DONE]\n\n')

function createRequest(): ChatSendRequest {
    return {
        messages: [{ role: 'user', content: 'Xin chào' }],
        settings: { thinkingMode: 'on', temperature: 1, topP: 0.95, maxTokens: 1024 }
    }
}

/** Stream giả có thể điều khiển: yield lần lượt các chunk, sau đó treo hoặc kết thúc. */
function createStream(
    chunks: Uint8Array[],
    afterChunks: 'end' | 'hang' | 'throw' = 'end'
): {
    chunks: AsyncIterable<Uint8Array>
    destroy: ReturnType<typeof vi.fn<() => void>>
    destroyed: () => boolean
} {
    let index = 0
    let destroyed = false
    let release: (() => void) | null = null

    const destroy = vi.fn<() => void>((): void => {
        destroyed = true
        release?.()
    })

    const iterable: AsyncIterable<Uint8Array> = {
        [Symbol.asyncIterator]() {
            return {
                next: (): Promise<IteratorResult<Uint8Array>> => {
                    if (destroyed) return Promise.resolve({ done: true, value: undefined })

                    if (index < chunks.length) {
                        const value = chunks[index]
                        index += 1
                        return Promise.resolve({ done: false, value })
                    }

                    if (afterChunks === 'throw') {
                        return Promise.reject(new Error('kết nối bị đóng'))
                    }
                    if (afterChunks === 'end') {
                        return Promise.resolve({ done: true, value: undefined })
                    }

                    return new Promise<IteratorResult<Uint8Array>>((resolve) => {
                        release = () => resolve({ done: true, value: undefined })
                    })
                }
            }
        }
    }

    return { chunks: iterable, destroy, destroyed: () => destroyed }
}

/** Transport giả trả về một stream cho trước (hoặc một thất bại). */
function createTransport(
    stream: { chunks: AsyncIterable<Uint8Array>; destroy: () => void },
    failure?: Extract<StreamTransportOutcome, { ok: false }>['failure']
): {
    transport: ChatStreamTransport
    postStream: ReturnType<typeof vi.fn<ChatStreamTransport['postStream']>>
} {
    const postStream = vi.fn<ChatStreamTransport['postStream']>()
    postStream.mockResolvedValue(
        failure
            ? { ok: false, failure }
            : {
                  ok: true,
                  response: {
                      chunks: stream.chunks,
                      contentType: 'text/event-stream',
                      destroy: stream.destroy
                  } satisfies StreamResponse
              }
    )
    return { transport: { postStream }, postStream }
}

/** Bắt toàn bộ callback của provider để assert. */
function createHandlers(): {
    handlers: ChatStreamHandlers
    deltas: StreamDelta[]
    dones: StreamCompletion[]
    errors: Array<{ error: AppError; partial: boolean }>
} {
    const deltas: StreamDelta[] = []
    const dones: StreamCompletion[] = []
    const errors: Array<{ error: AppError; partial: boolean }> = []

    return {
        handlers: {
            onDelta: (delta) => deltas.push(delta),
            onDone: (completion) => dones.push(completion),
            onError: (error, partial) => errors.push({ error, partial })
        },
        deltas,
        dones,
        errors
    }
}

/** Chạy provider với key giả và transport giả. */
function run(
    transport: ChatStreamTransport,
    signal = new AbortController().signal,
    handlers = createHandlers()
): {
    result: Promise<void>
    deltas: StreamDelta[]
    dones: StreamCompletion[]
    errors: Array<{ error: AppError; partial: boolean }>
} {
    const getApiKey = vi.fn<() => Promise<Result<string>>>().mockResolvedValue(ok(API_KEY))
    const result = runNvidiaChatStream(
        { getApiKey, transport },
        createRequest(),
        handlers.handlers,
        signal
    )
    return { result, ...handlers }
}

describe('runNvidiaChatStream', () => {
    afterEach(() => {
        vi.useRealTimers()
    })

    it('gửi reasoning và content thành delta riêng, rồi done kèm metadata', async () => {
        const stream = createStream([
            sse({ choices: [{ delta: { reasoning_content: 'Nghĩ ' } }] }),
            sse({ choices: [{ delta: { reasoning_content: 'tiếp' } }] }),
            sse({ choices: [{ delta: { content: 'Xin' } }] }),
            sse({ choices: [{ delta: { content: ' chào' } }] }),
            sse({
                choices: [{ delta: {}, finish_reason: 'stop' }],
                usage: { prompt_tokens: 5, completion_tokens: 4, total_tokens: 9 }
            }),
            TERMINATOR
        ])
        const { transport, postStream } = createTransport(stream)

        const { result, deltas, dones, errors } = await run(transport)
        await result

        expect(deltas).toEqual([
            { reasoning: 'Nghĩ ' },
            { reasoning: 'tiếp' },
            { content: 'Xin' },
            { content: ' chào' }
        ])
        expect(dones).toEqual([
            {
                finishReason: 'stop',
                usage: { promptTokens: 5, completionTokens: 4, totalTokens: 9 }
            }
        ])
        expect(errors).toEqual([])

        const request = postStream.mock.calls[0][0]
        expect(request.body).toMatchObject({
            stream: true,
            model: 'nvidia/nemotron-3-ultra-550b-a55b'
        })
        expect(stream.destroy).toHaveBeenCalled()
    })

    it('đọc lại key cho mỗi lần stream', async () => {
        const getApiKey = vi.fn<() => Promise<Result<string>>>().mockResolvedValue(ok(API_KEY))
        const postStream = vi.fn<ChatStreamTransport['postStream']>()
        const stream = createStream([TERMINATOR])
        postStream.mockImplementation(async () => ({
            ok: true,
            response: {
                chunks: stream.chunks,
                contentType: 'text/event-stream',
                destroy: stream.destroy
            }
        }))
        const handlers = createHandlers()

        await runNvidiaChatStream(
            { getApiKey, transport: { postStream } },
            createRequest(),
            handlers.handlers,
            new AbortController().signal
        )
        await runNvidiaChatStream(
            { getApiKey, transport: { postStream } },
            createRequest(),
            handlers.handlers,
            new AbortController().signal
        )

        expect(getApiKey).toHaveBeenCalledTimes(2)
    })

    it('không gọi mạng và báo lỗi credential khi chưa có key', async () => {
        const transport = createTransport(createStream([])).transport
        const getApiKey = vi
            .fn<() => Promise<Result<string>>>()
            .mockResolvedValue(fail<string>('NOT_CONFIGURED', 'Chưa cấu hình NVIDIA API Key.'))
        const handlers = createHandlers()

        await runNvidiaChatStream(
            { getApiKey, transport },
            createRequest(),
            handlers.handlers,
            new AbortController().signal
        )

        expect(handlers.errors).toEqual([
            {
                error: { code: 'NOT_CONFIGURED', message: 'Chưa cấu hình NVIDIA API Key.' },
                partial: false
            }
        ])
    })

    it('kết thúc bình thường dù không có terminator nhưng đã có nội dung', async () => {
        const stream = createStream([sse({ choices: [{ delta: { content: 'Chào' } }] })])
        const { transport } = createTransport(stream)

        const { result, dones, errors } = await run(transport)
        await result

        expect(dones).toHaveLength(1)
        expect(errors).toEqual([])
    })

    it('báo RESPONSE_PARSE_ERROR khi stream rỗng', async () => {
        const { transport } = createTransport(createStream([]))

        const { result, dones, errors } = await run(transport)
        await result

        expect(dones).toEqual([])
        expect(errors).toMatchObject([{ error: { code: 'RESPONSE_PARSE_ERROR' }, partial: false }])
    })

    it('coi stream chỉ có [DONE] là phản hồi rỗng, không phải thành công', async () => {
        const { transport } = createTransport(createStream([TERMINATOR]))

        const { result, dones, errors } = await run(transport)
        await result

        expect(dones).toEqual([])
        expect(errors).toMatchObject([{ error: { code: 'RESPONSE_PARSE_ERROR' } }])
    })

    it('map lỗi HTTP trước khi stream thành mã lỗi ổn định, không lộ body', async () => {
        const { transport } = createTransport(createStream([]), { kind: 'http', status: 429 })

        const { result, errors } = await run(transport)
        await result

        expect(errors).toMatchObject([{ error: { code: 'RATE_LIMITED' }, partial: false }])
        expect(JSON.stringify(errors)).not.toContain(API_KEY)
    })

    it.each([
        [401, 'AUTH_FAILED'],
        [403, 'FORBIDDEN'],
        [404, 'MODEL_NOT_FOUND'],
        [422, 'BAD_REQUEST'],
        [429, 'RATE_LIMITED'],
        [503, 'SERVER_ERROR']
    ] as const)('map HTTP %i thành %s trước khi stream', async (status, code) => {
        const { transport } = createTransport(createStream([]), { kind: 'http', status })

        const { result, errors } = await run(transport)
        await result

        expect(errors).toMatchObject([{ error: { code }, partial: false }])
    })

    it('mất kết nối giữa stream là NETWORK_ERROR kèm partial và giữ phần đã nhận', async () => {
        const stream = createStream(
            [sse({ choices: [{ delta: { content: 'Một phần' } }] })],
            'throw'
        )
        const { transport } = createTransport(stream)

        const { result, deltas, errors } = await run(transport)
        await result

        expect(deltas).toEqual([{ content: 'Một phần' }])
        expect(errors).toMatchObject([{ error: { code: 'NETWORK_ERROR' }, partial: true }])
    })

    it('bỏ qua vài sự kiện hỏng nhưng vẫn hoàn tất stream', async () => {
        const stream = createStream([
            encoder.encode('data: { hỏng\n\n'),
            sse({ choices: [{ delta: { content: 'x' } }] }),
            encoder.encode('data: { cũng hỏng\n\n'),
            TERMINATOR
        ])
        const { transport } = createTransport(stream)

        const { result, deltas, errors } = await run(transport)
        await result

        expect(deltas).toEqual([{ content: 'x' }])
        expect(errors).toEqual([])
    })

    it('dừng stream khi có quá nhiều sự kiện hỏng liên tiếp', async () => {
        const bad = encoder.encode('data: { hỏng\n\n')
        const stream = createStream([bad, bad, bad, bad, bad, bad])
        const { transport } = createTransport(stream)

        const { result, errors } = await run(transport)
        await result

        expect(errors).toMatchObject([{ error: { code: 'RESPONSE_PARSE_ERROR' }, partial: false }])
    })

    it('dừng stream khi tổng số byte vượt giới hạn', async () => {
        // Mỗi chunk là một sự kiện hợp lệ ~200KB (dưới giới hạn MỘT sự kiện) để chỉ phần tổng
        // byte bị vượt.
        const payload = JSON.stringify({ choices: [{ delta: { content: 'x'.repeat(200_000) } }] })
        const chunk = encoder.encode(`data: ${payload}\n\n`)
        const chunkCount = Math.ceil(NVIDIA_STREAM_MAX_TOTAL_BYTES / chunk.byteLength) + 1
        const chunks = Array.from({ length: chunkCount }, () => chunk)
        const { transport } = createTransport(createStream(chunks))

        const { result, errors } = await run(transport)
        await result

        expect(errors).toMatchObject([{ error: { code: 'RESPONSE_PARSE_ERROR' } }])
    })

    it('báo lỗi khi một sự kiện vượt giới hạn kích thước', async () => {
        const huge = encoder.encode(`data: ${'x'.repeat(300 * 1024)}\n\n`)
        const { transport } = createTransport(createStream([huge]))

        const { result, errors } = await run(transport)
        await result

        expect(errors).toMatchObject([{ error: { code: 'RESPONSE_PARSE_ERROR' } }])
    })

    it('map lỗi server gửi trong stream và giữ partial', async () => {
        const stream = createStream([
            sse({ choices: [{ delta: { content: 'x' } }] }),
            sse({ error: { message: 'raw', status: 500 } })
        ])
        const { transport } = createTransport(stream)

        const { result, errors } = await run(transport)
        await result

        expect(errors).toMatchObject([{ error: { code: 'SERVER_ERROR' }, partial: true }])
        expect(JSON.stringify(errors)).not.toContain('raw')
    })

    it('không gọi callback nào khi bị hủy trong lúc chờ header', async () => {
        const controller = new AbortController()
        const postStream = vi.fn<ChatStreamTransport['postStream']>().mockImplementation(
            () =>
                new Promise((resolve) => {
                    controller.signal.addEventListener('abort', () =>
                        resolve({
                            ok: false,
                            failure: { kind: 'network', code: 'ERR_CANCELED' }
                        })
                    )
                })
        )
        const handlers = createHandlers()

        const pending = runNvidiaChatStream(
            { getApiKey: async () => ok(API_KEY), transport: { postStream } },
            createRequest(),
            handlers.handlers,
            controller.signal
        )
        controller.abort()
        await pending

        expect(handlers.deltas).toEqual([])
        expect(handlers.dones).toEqual([])
        expect(handlers.errors).toEqual([])
    })

    it('không gọi mạng khi signal đã bị hủy từ trước', async () => {
        const controller = new AbortController()
        controller.abort()
        const postStream = vi.fn<ChatStreamTransport['postStream']>()
        const handlers = createHandlers()

        await runNvidiaChatStream(
            { getApiKey: async () => ok(API_KEY), transport: { postStream } },
            createRequest(),
            handlers.handlers,
            controller.signal
        )

        expect(postStream).not.toHaveBeenCalled()
        expect(handlers.deltas).toEqual([])
        expect(handlers.dones).toEqual([])
        expect(handlers.errors).toEqual([])
    })

    it('hủy giữa stream thì đóng kết nối và không phát sự kiện kết thúc', async () => {
        const controller = new AbortController()
        const stream = createStream([sse({ choices: [{ delta: { content: 'x' } }] })], 'hang')
        const { transport } = createTransport(stream)
        const handlers = createHandlers()
        const originalOnDelta = handlers.handlers.onDelta
        handlers.handlers.onDelta = (delta) => {
            originalOnDelta(delta)
            controller.abort()
        }

        await runNvidiaChatStream(
            { getApiKey: async () => ok(API_KEY), transport },
            createRequest(),
            handlers.handlers,
            controller.signal
        )

        expect(handlers.deltas).toEqual([{ content: 'x' }])
        expect(handlers.dones).toEqual([])
        expect(handlers.errors).toEqual([])
        expect(stream.destroy).toHaveBeenCalled()
    })

    it('báo TIMEOUT kèm partial khi stream im lặng quá lâu', async () => {
        vi.useFakeTimers()
        const stream = createStream([sse({ choices: [{ delta: { content: 'x' } }] })], 'hang')
        const { transport } = createTransport(stream)
        const handlers = createHandlers()

        const pending = runNvidiaChatStream(
            { getApiKey: async () => ok(API_KEY), transport },
            createRequest(),
            handlers.handlers,
            new AbortController().signal
        )

        await vi.advanceTimersByTimeAsync(100_000)
        await pending

        expect(handlers.errors).toMatchObject([{ error: { code: 'TIMEOUT' }, partial: true }])
        expect(stream.destroy).toHaveBeenCalled()
    })

    it('không để lộ key trong bất kỳ lỗi nào', async () => {
        const cases: Array<Extract<StreamTransportOutcome, { ok: false }>['failure']> = [
            { kind: 'http', status: 401 },
            { kind: 'timeout' },
            { kind: 'network', code: 'ECONNRESET' },
            { kind: 'unexpected-response' }
        ]

        for (const failure of cases) {
            const { transport } = createTransport(createStream([]), failure)
            const { result, errors } = await run(transport)
            await result

            const serialized = JSON.stringify(errors)
            expect(serialized).not.toContain(API_KEY)
            expect(serialized).not.toContain('Bearer')
        }
    })
})
