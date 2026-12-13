import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
    NVIDIA_AUTHORIZATION_HEADER,
    NVIDIA_BASE_URL,
    NVIDIA_CHAT_COMPLETIONS_PATH,
    NVIDIA_STREAM_RESPONSE_TIMEOUT_MS
} from '@main/services/ai/nvidia.constants'
import { createNvidiaTransport, type ChatStreamSender } from '@main/services/ai/nvidia.transport'

const API_KEY = 'nvapi-stream-transport-key'

/** Stream giả: async iterable + `destroy` để kiểm tra kết nối có bị đóng hay không. */
function createFakeReadable(): {
    data: AsyncIterable<Uint8Array> & { destroy: ReturnType<typeof vi.fn> }
    destroy: ReturnType<typeof vi.fn>
} {
    const destroy = vi.fn()
    const data = {
        destroy,
        // Transport không đọc nội dung; chỉ cần đúng protocol của một Readable.
        async *[Symbol.asyncIterator](): AsyncGenerator<Uint8Array> {
            // Không yield gì trong test này.
        }
    }
    return { data, destroy }
}

describe('createNvidiaTransport.postStream', () => {
    let sendStream: ReturnType<typeof vi.fn<ChatStreamSender>>

    beforeEach(() => {
        sendStream = vi.fn<ChatStreamSender>()
    })

    afterEach(() => {
        vi.useRealTimers()
    })

    it('gửi POST streaming tới đúng endpoint với header xác thực của riêng lời gọi', async () => {
        const { data } = createFakeReadable()
        sendStream.mockResolvedValue({ data, headers: { 'content-type': 'text/event-stream' } })
        const transport = createNvidiaTransport(vi.fn().mockResolvedValue({ data: {} }), sendStream)
        const controller = new AbortController()

        const outcome = await transport.postStream({
            body: { stream: true },
            apiKey: API_KEY,
            signal: controller.signal
        })

        expect(sendStream).toHaveBeenCalledTimes(1)
        const [url, body, config] = sendStream.mock.calls[0]
        expect(url).toBe(`${NVIDIA_BASE_URL}${NVIDIA_CHAT_COMPLETIONS_PATH}`)
        expect(body).toEqual({ stream: true })
        expect(config.headers).toMatchObject({
            [NVIDIA_AUTHORIZATION_HEADER]: `Bearer ${API_KEY}`,
            Accept: 'text/event-stream'
        })
        expect(config.responseType).toBe('stream')
        // Không dùng timeout của Axios: stream có thể im lặng lâu giữa các chunk.
        expect(config.timeout).toBeUndefined()
        expect(outcome.ok).toBe(true)
        if (!outcome.ok) return
        expect(outcome.response.chunks).toBe(data)
        expect(outcome.response.contentType).toBe('text/event-stream')
    })

    it('map lỗi HTTP thành trạng thái, hủy body lỗi và không lộ secret', async () => {
        const { data, destroy } = createFakeReadable()
        sendStream.mockRejectedValue({
            response: { status: 401, data },
            config: { headers: { [NVIDIA_AUTHORIZATION_HEADER]: `Bearer ${API_KEY}` } },
            message: `Unauthorized for ${API_KEY}`
        })
        const transport = createNvidiaTransport(vi.fn(), sendStream)

        const outcome = await transport.postStream({
            body: {},
            apiKey: API_KEY,
            signal: new AbortController().signal
        })

        expect(outcome).toEqual({ ok: false, failure: { kind: 'http', status: 401 } })
        expect(destroy).toHaveBeenCalledTimes(1)
        const serialized = JSON.stringify(outcome)
        expect(serialized).not.toContain(API_KEY)
        expect(serialized).not.toContain('Bearer')
        expect(serialized).not.toContain('Unauthorized for')
    })

    it('báo timeout khi chờ header quá lâu', async () => {
        vi.useFakeTimers()
        sendStream.mockImplementation(
            (_url, _body, config) =>
                new Promise((_resolve, reject) => {
                    config.signal?.addEventListener?.('abort', () =>
                        reject({ code: 'ERR_CANCELED' })
                    )
                })
        )
        const transport = createNvidiaTransport(vi.fn(), sendStream)

        const pending = transport.postStream({
            body: {},
            apiKey: API_KEY,
            signal: new AbortController().signal
        })

        await vi.advanceTimersByTimeAsync(NVIDIA_STREAM_RESPONSE_TIMEOUT_MS)

        await expect(pending).resolves.toEqual({ ok: false, failure: { kind: 'timeout' } })
    })

    it('không gọi mạng khi signal đã bị hủy trước đó', async () => {
        const transport = createNvidiaTransport(vi.fn(), sendStream)
        const controller = new AbortController()
        controller.abort()

        const outcome = await transport.postStream({
            body: {},
            apiKey: API_KEY,
            signal: controller.signal
        })

        expect(outcome).toEqual({ ok: false, failure: { kind: 'network', code: 'ERR_CANCELED' } })
        expect(sendStream).not.toHaveBeenCalled()
    })

    it('hủy từ bên ngoài trong lúc chờ header thì trả lỗi hủy, không phải timeout', async () => {
        sendStream.mockImplementation(
            (_url, _body, config) =>
                new Promise((_resolve, reject) => {
                    config.signal?.addEventListener?.('abort', () =>
                        reject({ code: 'ERR_CANCELED' })
                    )
                })
        )
        const transport = createNvidiaTransport(vi.fn(), sendStream)
        const controller = new AbortController()

        const pending = transport.postStream({
            body: {},
            apiKey: API_KEY,
            signal: controller.signal
        })
        controller.abort()

        await expect(pending).resolves.toEqual({
            ok: false,
            failure: { kind: 'network', code: 'ERR_CANCELED' }
        })
    })

    it('báo unexpected-response khi 200 không trả về stream đọc được', async () => {
        const { data, destroy } = createFakeReadable()
        sendStream.mockResolvedValue({ data: { json: true } })
        const transport = createNvidiaTransport(vi.fn(), sendStream)

        const outcome = await transport.postStream({
            body: {},
            apiKey: API_KEY,
            signal: new AbortController().signal
        })

        expect(outcome).toEqual({ ok: false, failure: { kind: 'unexpected-response' } })
        expect(destroy).not.toHaveBeenCalled()
        void data
    })

    it('destroy của response đóng stream bên dưới', async () => {
        const { data, destroy } = createFakeReadable()
        sendStream.mockResolvedValue({ data })
        const transport = createNvidiaTransport(vi.fn(), sendStream)

        const outcome = await transport.postStream({
            body: {},
            apiKey: API_KEY,
            signal: new AbortController().signal
        })
        expect(outcome.ok).toBe(true)
        if (!outcome.ok) return

        outcome.response.destroy()

        expect(destroy).toHaveBeenCalledTimes(1)
    })

    it('dọn timer sau khi nhận được stream', async () => {
        vi.useFakeTimers()
        const { data } = createFakeReadable()
        sendStream.mockResolvedValue({ data })
        const transport = createNvidiaTransport(vi.fn(), sendStream)

        await transport.postStream({
            body: {},
            apiKey: API_KEY,
            signal: new AbortController().signal
        })

        expect(vi.getTimerCount()).toBe(0)
    })

    it('không bao giờ ném lỗi ra ngoài', async () => {
        sendStream.mockRejectedValue(new Error('hỏng bất ngờ'))
        const transport = createNvidiaTransport(vi.fn(), sendStream)

        await expect(
            transport.postStream({
                body: {},
                apiKey: API_KEY,
                signal: new AbortController().signal
            })
        ).resolves.toEqual({ ok: false, failure: { kind: 'network', code: null } })
    })
})
