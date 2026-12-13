import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
    NVIDIA_AUTHORIZATION_HEADER,
    NVIDIA_BASE_URL,
    NVIDIA_CHAT_COMPLETIONS_PATH,
    NVIDIA_MAX_RESPONSE_BYTES
} from '@main/services/ai/nvidia.constants'
import { createNvidiaTransport, type ChatRequestSender } from '@main/services/ai/nvidia.transport'

const API_KEY = 'nvapi-transport-test-key'

describe('createNvidiaTransport', () => {
    let send: ReturnType<typeof vi.fn<ChatRequestSender>>

    beforeEach(() => {
        send = vi.fn<ChatRequestSender>()
    })

    it('gửi POST tới đúng endpoint với body nguyên vẹn', async () => {
        send.mockResolvedValue({ data: { choices: [] } })
        const transport = createNvidiaTransport(send)

        const outcome = await transport.postChat({
            body: { model: 'x' },
            apiKey: API_KEY,
            timeoutMs: 1234
        })

        expect(send).toHaveBeenCalledTimes(1)
        expect(send.mock.calls[0][0]).toBe(`${NVIDIA_BASE_URL}${NVIDIA_CHAT_COMPLETIONS_PATH}`)
        expect(send.mock.calls[0][1]).toEqual({ model: 'x' })
        expect(outcome).toEqual({ ok: true, data: { choices: [] } })
    })

    it('dựng header Authorization theo từng lời gọi, không dùng biến toàn cục', async () => {
        send.mockResolvedValue({ data: {} })
        const transport = createNvidiaTransport(send)

        await transport.postChat({ body: {}, apiKey: 'key-1', timeoutMs: 1000 })
        await transport.postChat({ body: {}, apiKey: 'key-2', timeoutMs: 1000 })

        expect(send.mock.calls[0][2].headers).toMatchObject({
            [NVIDIA_AUTHORIZATION_HEADER]: 'Bearer key-1'
        })
        expect(send.mock.calls[1][2].headers).toMatchObject({
            [NVIDIA_AUTHORIZATION_HEADER]: 'Bearer key-2'
        })
    })

    it('áp timeout và giới hạn kích thước phản hồi cho mỗi yêu cầu', async () => {
        send.mockResolvedValue({ data: {} })
        const transport = createNvidiaTransport(send)

        await transport.postChat({ body: {}, apiKey: API_KEY, timeoutMs: 4321 })

        expect(send.mock.calls[0][2].timeout).toBe(4321)
        expect(send.mock.calls[0][2].maxContentLength).toBe(NVIDIA_MAX_RESPONSE_BYTES)
        expect(send.mock.calls[0][2].maxBodyLength).toBe(NVIDIA_MAX_RESPONSE_BYTES)
    })

    it('bắt lỗi HTTP và chỉ trả về mã trạng thái đã khử secret', async () => {
        const logSpies = [
            vi.spyOn(console, 'log').mockImplementation(() => undefined),
            vi.spyOn(console, 'warn').mockImplementation(() => undefined),
            vi.spyOn(console, 'error').mockImplementation(() => undefined)
        ]
        // Lỗi giả lập đúng hình dạng AxiosError: có `response` và `config.headers`.
        send.mockRejectedValue({
            response: { status: 401, data: 'Unauthorized' },
            config: { headers: { [NVIDIA_AUTHORIZATION_HEADER]: `Bearer ${API_KEY}` } },
            message: 'Request failed with status code 401'
        })
        const transport = createNvidiaTransport(send)

        const outcome = await transport.postChat({ body: {}, apiKey: API_KEY, timeoutMs: 1000 })

        expect(outcome).toEqual({ ok: false, failure: { kind: 'http', status: 401 } })
        expect(JSON.stringify(outcome)).not.toContain(API_KEY)
        expect(JSON.stringify(outcome)).not.toContain('Unauthorized')
        expect(JSON.stringify(outcome)).not.toContain(NVIDIA_AUTHORIZATION_HEADER)
        // Không có gì bị ghi log trong toàn bộ quá trình.
        for (const spy of logSpies) {
            expect(JSON.stringify(spy.mock.calls)).not.toContain(API_KEY)
            expect(spy).not.toHaveBeenCalled()
            spy.mockRestore()
        }
    })

    it('bắt lỗi timeout và lỗi mạng rồi chuẩn hóa', async () => {
        const transport = createNvidiaTransport(send)

        send.mockRejectedValueOnce({ code: 'ECONNABORTED' })
        expect(await transport.postChat({ body: {}, apiKey: API_KEY, timeoutMs: 10 })).toEqual({
            ok: false,
            failure: { kind: 'timeout' }
        })

        send.mockRejectedValueOnce({ code: 'ENOTFOUND' })
        expect(await transport.postChat({ body: {}, apiKey: API_KEY, timeoutMs: 10 })).toEqual({
            ok: false,
            failure: { kind: 'network', code: 'ENOTFOUND' }
        })

        // Yêu cầu bị hủy (chưa dùng ở F2 nhưng client phải chịu được): vẫn là lỗi mạng.
        send.mockRejectedValueOnce({ code: 'ERR_CANCELED' })
        expect(await transport.postChat({ body: {}, apiKey: API_KEY, timeoutMs: 10 })).toEqual({
            ok: false,
            failure: { kind: 'network', code: 'ERR_CANCELED' }
        })
    })

    it('không bao giờ ném lỗi ra ngoài', async () => {
        send.mockRejectedValue(new Error('hỏng bất ngờ'))
        const transport = createNvidiaTransport(send)

        await expect(
            transport.postChat({ body: {}, apiKey: API_KEY, timeoutMs: 10 })
        ).resolves.toEqual({ ok: false, failure: { kind: 'network', code: null } })
    })
})
