import { describe, expect, it } from 'vitest'
import { isChatCompletionResponse, parseChatCompletion } from '@main/services/ai/nvidia.response'
import { RESPONSE_PARSE_ERROR_MESSAGE } from '@main/services/ai/ai.constants'
import { MAX_FINISH_REASON_LENGTH } from '@main/services/ai/nvidia.constants'

/**
 * Fixture lấy theo ví dụ "response" trong OpenAPI của model (đã xác nhận) và bổ sung
 * `reasoning_content` theo snippet đọc `message.reasoning_content` của chính tài liệu đó.
 */
function completion(overrides: Record<string, unknown> = {}): unknown {
    return {
        id: 'chatcmpl-123',
        object: 'chat.completion',
        created: 1_677_652_288,
        model: 'nvidia/nemotron-3-ultra-550b-a55b',
        choices: [
            {
                index: 0,
                message: { role: 'assistant', content: 'Chào bạn, tôi có thể giúp gì?' },
                finish_reason: 'stop'
            }
        ],
        usage: { prompt_tokens: 9, completion_tokens: 12, total_tokens: 21 },
        ...overrides
    }
}

describe('parseChatCompletion', () => {
    it('đọc nội dung, finish_reason và usage', () => {
        const result = parseChatCompletion(completion())

        expect(result.ok).toBe(true)
        if (!result.ok) return
        expect(result.data).toEqual({
            content: 'Chào bạn, tôi có thể giúp gì?',
            finishReason: 'stop',
            usage: { promptTokens: 9, completionTokens: 12, totalTokens: 21 }
        })
    })

    it('đọc reasoning từ reasoning_content', () => {
        const result = parseChatCompletion(
            completion({
                choices: [
                    {
                        index: 0,
                        message: {
                            role: 'assistant',
                            content: 'Đáp án',
                            reasoning_content: 'Suy nghĩ các bước'
                        },
                        finish_reason: 'stop'
                    }
                ]
            })
        )

        expect(result.ok).toBe(true)
        if (!result.ok) return
        expect(result.data.reasoning).toBe('Suy nghĩ các bước')
        expect(result.data.content).toBe('Đáp án')
    })

    it('đọc reasoning từ trường reasoning (UNVERIFIED, để không mất dữ liệu)', () => {
        const result = parseChatCompletion(
            completion({
                choices: [
                    {
                        index: 0,
                        message: { role: 'assistant', content: '', reasoning: 'Suy nghĩ' },
                        finish_reason: 'length'
                    }
                ]
            })
        )

        expect(result.ok).toBe(true)
        if (!result.ok) return
        expect(result.data.reasoning).toBe('Suy nghĩ')
        expect(result.data.content).toBe('')
        expect(result.data.finishReason).toBe('length')
    })

    it('ưu tiên reasoning_content khi có cả hai trường', () => {
        const result = parseChatCompletion(
            completion({
                choices: [
                    {
                        index: 0,
                        message: {
                            role: 'assistant',
                            content: 'x',
                            reasoning_content: 'chính',
                            reasoning: 'phụ'
                        }
                    }
                ]
            })
        )

        expect(result.ok).toBe(true)
        if (!result.ok) return
        expect(result.data.reasoning).toBe('chính')
    })

    it('chấp nhận chỉ có reasoning, content rỗng', () => {
        const result = parseChatCompletion(
            completion({
                choices: [{ index: 0, message: { content: '', reasoning_content: 'Suy nghĩ' } }]
            })
        )

        expect(result.ok).toBe(true)
        if (!result.ok) return
        expect(result.data.content).toBe('')
        expect(result.data.reasoning).toBe('Suy nghĩ')
    })

    it('lỗi parse khi content và reasoning đều rỗng hoặc null', () => {
        for (const message of [
            { content: '', reasoning_content: '' },
            { content: null, reasoning_content: null },
            {},
            { content: '   ' }
        ]) {
            const result = parseChatCompletion(completion({ choices: [{ message }] }))

            expect(result.ok).toBe(false)
            if (result.ok) return
            expect(result.error.code).toBe('RESPONSE_PARSE_ERROR')
        }
    })

    it('bỏ usage khi API không báo', () => {
        const result = parseChatCompletion(completion({ usage: undefined }))

        expect(result.ok).toBe(true)
        if (!result.ok) return
        expect(result.data.usage).toBeUndefined()
    })

    it('bỏ finish_reason khi null hoặc rỗng', () => {
        for (const finishReason of [null, '', '   ']) {
            const result = parseChatCompletion(
                completion({
                    choices: [{ message: { content: 'x' }, finish_reason: finishReason }]
                })
            )

            expect(result.ok).toBe(true)
            if (!result.ok) return
            expect(result.data.finishReason).toBeUndefined()
        }
    })

    it('cắt ngắn finish_reason dài bất thường', () => {
        const result = parseChatCompletion(
            completion({
                choices: [
                    {
                        message: { content: 'x' },
                        finish_reason: 'a'.repeat(MAX_FINISH_REASON_LENGTH + 40)
                    }
                ]
            })
        )

        expect(result.ok).toBe(true)
        if (!result.ok) return
        expect(result.data.finishReason).toHaveLength(MAX_FINISH_REASON_LENGTH)
    })

    it('bỏ qua field lạ trong phản hồi', () => {
        const result = parseChatCompletion(
            completion({
                system_fingerprint: 'fp_x',
                choices: [
                    {
                        index: 0,
                        logprobs: null,
                        message: { role: 'assistant', content: 'x', tool_calls: null },
                        finish_reason: 'stop'
                    }
                ]
            })
        )

        expect(result.ok).toBe(true)
    })

    it('lỗi parse khi phản hồi không phải object, không có choices hoặc choices rỗng', () => {
        for (const data of [
            null,
            undefined,
            'string',
            '{"choices": [', // JSON hỏng
            42,
            {},
            { choices: [] },
            { choices: 'không phải mảng' }
        ]) {
            const result = parseChatCompletion(data)

            expect(result.ok).toBe(false)
            if (result.ok) return
            expect(result.error).toEqual({
                code: 'RESPONSE_PARSE_ERROR',
                message: RESPONSE_PARSE_ERROR_MESSAGE
            })
        }
    })

    it('không đưa văn bản của server vào message lỗi', () => {
        const result = parseChatCompletion({
            choices: [{ message: null, error: '<html>Bí mật</html>' }]
        })

        expect(result.ok).toBe(false)
        if (result.ok) return
        expect(JSON.stringify(result)).not.toContain('Bí mật')
        expect(JSON.stringify(result)).not.toContain('<html>')
    })
})

describe('isChatCompletionResponse', () => {
    it('đúng với phong bì hợp lệ kể cả khi message rỗng nội dung', () => {
        expect(isChatCompletionResponse(completion())).toBe(true)
        expect(isChatCompletionResponse({ choices: [{ message: { content: '' } }] })).toBe(true)
    })

    it('sai khi thiếu choices hoặc choices rỗng', () => {
        expect(isChatCompletionResponse({})).toBe(false)
        expect(isChatCompletionResponse({ choices: [] })).toBe(false)
        expect(isChatCompletionResponse(null)).toBe(false)
    })
})
