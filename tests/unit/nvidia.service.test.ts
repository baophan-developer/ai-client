import { describe, expect, it, vi } from 'vitest'
import { ok, fail } from '@/shared/utils/result'
import type { AppErrorCode, Result } from '@/shared/types/result'
import type { ChatSendRequest } from '@/shared/validators/chat.schema'
import {
    CONNECTION_CHECK_MAX_TOKENS,
    NVIDIA_CONNECTION_CHECK_TIMEOUT_MS,
    NVIDIA_REQUEST_TIMEOUT_MS
} from '@main/services/ai/nvidia.constants'
import { createNvidiaChatProvider } from '@main/services/ai/nvidia.service'
import type { ChatStreamTransport, ChatTransport } from '@main/services/ai/nvidia.transport'

const API_KEY = 'nvapi-service-test-key'

/** Phản hồi hợp lệ tối thiểu (fixture theo OpenAPI của model). */
const SUCCESS_BODY = {
    id: 'chatcmpl-1',
    choices: [
        {
            index: 0,
            message: { role: 'assistant', content: 'Chào bạn' },
            finish_reason: 'stop'
        }
    ],
    usage: { prompt_tokens: 5, completion_tokens: 3, total_tokens: 8 }
}

function createRequest(): ChatSendRequest {
    return {
        messages: [{ role: 'user', content: 'Xin chào' }],
        settings: { thinkingMode: 'on', temperature: 1, topP: 0.95, maxTokens: 1024 }
    }
}

/** Tạo provider với hai phụ thuộc giả để không cần Electron, không cần mạng. */
function createProvider(): {
    provider: ReturnType<typeof createNvidiaChatProvider>
    postChat: ReturnType<typeof vi.fn<ChatTransport['postChat']>>
    postStream: ReturnType<typeof vi.fn<ChatStreamTransport['postStream']>>
    getApiKey: ReturnType<typeof vi.fn<() => Promise<Result<string>>>>
} {
    const postChat = vi.fn<ChatTransport['postChat']>()
    const postStream = vi.fn<ChatStreamTransport['postStream']>()
    const getApiKey = vi.fn<() => Promise<Result<string>>>()
    const transport: ChatTransport = { postChat }
    const streamTransport: ChatStreamTransport = { postStream }

    return {
        provider: createNvidiaChatProvider({ getApiKey, transport, streamTransport }),
        postChat,
        postStream,
        getApiKey
    }
}

describe('createNvidiaChatProvider', () => {
    it('trả kết quả đã chuẩn hóa khi gọi thành công', async () => {
        const { provider, postChat, getApiKey } = createProvider()
        getApiKey.mockResolvedValue(ok(API_KEY))
        postChat.mockResolvedValue({ ok: true, data: SUCCESS_BODY })

        const result = await provider.send(createRequest())

        expect(provider.id).toBe('nvidia')
        expect(result).toEqual({
            ok: true,
            data: {
                content: 'Chào bạn',
                finishReason: 'stop',
                usage: { promptTokens: 5, completionTokens: 3, totalTokens: 8 }
            }
        })
    })

    it('dùng timeout dài cho chat và timeout ngắn cho kiểm tra kết nối', async () => {
        const { provider, postChat, getApiKey } = createProvider()
        getApiKey.mockResolvedValue(ok(API_KEY))
        postChat.mockResolvedValue({ ok: true, data: SUCCESS_BODY })

        await provider.send(createRequest())
        await provider.checkConnection()

        expect(postChat.mock.calls[0][0].timeoutMs).toBe(NVIDIA_REQUEST_TIMEOUT_MS)
        expect(postChat.mock.calls[1][0].timeoutMs).toBe(NVIDIA_CONNECTION_CHECK_TIMEOUT_MS)
    })

    it('đọc lại key cho MỖI yêu cầu (không cache trong provider)', async () => {
        const { provider, postChat, getApiKey } = createProvider()
        getApiKey.mockResolvedValue(ok(API_KEY))
        postChat.mockResolvedValue({ ok: true, data: SUCCESS_BODY })

        await provider.send(createRequest())
        await provider.send(createRequest())

        expect(getApiKey).toHaveBeenCalledTimes(2)
    })

    const credentialFailures: Array<{ code: AppErrorCode; message: string }> = [
        { code: 'NOT_CONFIGURED', message: 'Chưa cấu hình NVIDIA API Key.' },
        { code: 'SECURE_STORAGE_UNAVAILABLE', message: 'Thiếu kho mã hóa an toàn.' },
        { code: 'STORAGE_FAILURE', message: 'File credential hỏng.' }
    ]

    it.each(credentialFailures)(
        'dừng trước khi gọi mạng khi credential lỗi $code',
        async ({ code, message }) => {
            const { provider, postChat, getApiKey } = createProvider()
            getApiKey.mockResolvedValue(fail<string>(code, message))

            const result = await provider.send(createRequest())

            expect(result).toEqual({ ok: false, error: { code, message } })
            expect(postChat).not.toHaveBeenCalled()
        }
    )

    it('map lỗi HTTP của transport sang mã lỗi ổn định', async () => {
        const { provider, postChat, getApiKey } = createProvider()
        getApiKey.mockResolvedValue(ok(API_KEY))
        postChat.mockResolvedValue({ ok: false, failure: { kind: 'http', status: 401 } })

        const result = await provider.send(createRequest())

        expect(result.ok).toBe(false)
        if (result.ok) return
        expect(result.error.code).toBe('AUTH_FAILED')
        expect(result.error.message).toContain('NVIDIA API Key')
    })

    it('map lỗi timeout và lỗi mạng', async () => {
        const { provider, postChat, getApiKey } = createProvider()
        getApiKey.mockResolvedValue(ok(API_KEY))

        postChat.mockResolvedValueOnce({ ok: false, failure: { kind: 'timeout' } })
        const timeout = await provider.send(createRequest())
        expect(timeout.ok).toBe(false)
        if (timeout.ok) return
        expect(timeout.error.code).toBe('TIMEOUT')

        postChat.mockResolvedValueOnce({
            ok: false,
            failure: { kind: 'network', code: 'ENOTFOUND' }
        })
        const network = await provider.send(createRequest())
        expect(network.ok).toBe(false)
        if (network.ok) return
        expect(network.error.code).toBe('NETWORK_ERROR')
    })

    it('báo RESPONSE_PARSE_ERROR khi phản hồi không đọc được', async () => {
        const { provider, postChat, getApiKey } = createProvider()
        getApiKey.mockResolvedValue(ok(API_KEY))
        postChat.mockResolvedValue({ ok: true, data: { unexpected: true } })

        const result = await provider.send(createRequest())

        expect(result.ok).toBe(false)
        if (result.ok) return
        expect(result.error.code).toBe('RESPONSE_PARSE_ERROR')
    })

    it('không để lộ key trong bất kỳ kết quả lỗi nào', async () => {
        for (const status of [401, 403, 429, 500]) {
            const { provider, postChat, getApiKey } = createProvider()
            getApiKey.mockResolvedValue(ok(API_KEY))
            postChat.mockResolvedValue({ ok: false, failure: { kind: 'http', status } })

            const result = await provider.send(createRequest())

            const serialized = JSON.stringify(result)
            expect(serialized).not.toContain(API_KEY)
            expect(serialized).not.toContain('Bearer')
            expect(serialized).not.toContain('Authorization')
        }
    })
})

describe('createNvidiaChatProvider.checkConnection', () => {
    it('thành công với yêu cầu tối giản và trả về độ trễ', async () => {
        const { provider, postChat, getApiKey } = createProvider()
        getApiKey.mockResolvedValue(ok(API_KEY))
        postChat.mockResolvedValue({ ok: true, data: SUCCESS_BODY })

        const result = await provider.checkConnection()

        expect(result.ok).toBe(true)
        if (!result.ok) return
        expect(result.data.latencyMs).toBeGreaterThanOrEqual(0)

        expect(postChat.mock.calls[0][0].body).toMatchObject({
            max_tokens: CONNECTION_CHECK_MAX_TOKENS,
            stream: false,
            chat_template_kwargs: { enable_thinking: false }
        })
    })

    it('coi phản hồi đúng cấu trúc nhưng rỗng nội dung là thành công', async () => {
        const { provider, postChat, getApiKey } = createProvider()
        getApiKey.mockResolvedValue(ok(API_KEY))
        postChat.mockResolvedValue({ ok: true, data: { choices: [{ message: { content: '' } }] } })

        const result = await provider.checkConnection()

        expect(result.ok).toBe(true)
    })

    it('429 là RATE_LIMITED, không phải key không hợp lệ', async () => {
        const { provider, postChat, getApiKey } = createProvider()
        getApiKey.mockResolvedValue(ok(API_KEY))
        postChat.mockResolvedValue({ ok: false, failure: { kind: 'http', status: 429 } })

        const result = await provider.checkConnection()

        expect(result.ok).toBe(false)
        if (result.ok) return
        expect(result.error.code).toBe('RATE_LIMITED')
    })

    it('lỗi mạng là NETWORK_ERROR', async () => {
        const { provider, postChat, getApiKey } = createProvider()
        getApiKey.mockResolvedValue(ok(API_KEY))
        postChat.mockResolvedValue({ ok: false, failure: { kind: 'network', code: null } })

        const result = await provider.checkConnection()

        expect(result.ok).toBe(false)
        if (result.ok) return
        expect(result.error.code).toBe('NETWORK_ERROR')
    })

    it('401 là AUTH_FAILED', async () => {
        const { provider, postChat, getApiKey } = createProvider()
        getApiKey.mockResolvedValue(ok(API_KEY))
        postChat.mockResolvedValue({ ok: false, failure: { kind: 'http', status: 401 } })

        const result = await provider.checkConnection()

        expect(result.ok).toBe(false)
        if (result.ok) return
        expect(result.error.code).toBe('AUTH_FAILED')
    })

    it('báo RESPONSE_PARSE_ERROR khi phản hồi không đúng cấu trúc', async () => {
        const { provider, postChat, getApiKey } = createProvider()
        getApiKey.mockResolvedValue(ok(API_KEY))
        postChat.mockResolvedValue({ ok: true, data: { detail: 'không phải chat completion' } })

        const result = await provider.checkConnection()

        expect(result.ok).toBe(false)
        if (result.ok) return
        expect(result.error.code).toBe('RESPONSE_PARSE_ERROR')
    })

    it('không gọi mạng khi chưa cấu hình key', async () => {
        const { provider, postChat, getApiKey } = createProvider()
        getApiKey.mockResolvedValue(fail<string>('NOT_CONFIGURED', 'Chưa cấu hình NVIDIA API Key.'))

        const result = await provider.checkConnection()

        expect(result.ok).toBe(false)
        expect(postChat).not.toHaveBeenCalled()
    })
})
