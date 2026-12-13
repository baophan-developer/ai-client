import { describe, expect, it } from 'vitest'
import { MODEL_ID } from '@/shared/constants/model.constants'
import type { ChatSendRequest } from '@/shared/validators/chat.schema'
import {
    CONNECTION_CHECK_MAX_TOKENS,
    CONNECTION_CHECK_PROMPT
} from '@main/services/ai/nvidia.constants'
import {
    buildChatRequestBody,
    buildConnectionCheckRequestBody,
    thinkingKwargs
} from '@main/services/ai/nvidia.request'

/** Yêu cầu hợp lệ dùng làm gốc, mỗi test chỉ đổi phần cần kiểm tra. */
function createRequest(overrides: Partial<ChatSendRequest> = {}): ChatSendRequest {
    return {
        messages: [
            { role: 'system', content: 'Bạn là trợ lý.' },
            { role: 'user', content: 'Xin chào' }
        ],
        settings: { thinkingMode: 'on', temperature: 0.7, topP: 0.9, maxTokens: 2048 },
        ...overrides
    }
}

describe('thinkingKwargs', () => {
    it('tắt suy luận khi chọn off', () => {
        expect(thinkingKwargs('off')).toEqual({ enable_thinking: false })
    })

    it('bật suy luận đầy đủ khi chọn on', () => {
        expect(thinkingKwargs('on')).toEqual({ enable_thinking: true })
    })

    it('bật medium_effort khi chọn medium (đúng bảng dịch của reasoning_effort)', () => {
        expect(thinkingKwargs('medium')).toEqual({ enable_thinking: true, medium_effort: true })
    })
})

describe('buildChatRequestBody', () => {
    it('dựng body với model cố định và stream tắt', () => {
        const body = buildChatRequestBody(createRequest())

        expect(body.model).toBe(MODEL_ID)
        expect(body.stream).toBe(false)
        expect(body.temperature).toBe(0.7)
        expect(body.top_p).toBe(0.9)
        expect(body.max_tokens).toBe(2048)
    })

    it('chỉ gửi đúng các field API cần, không gửi field thừa', () => {
        const body = buildChatRequestBody(createRequest())

        expect(Object.keys(body).sort()).toEqual([
            'chat_template_kwargs',
            'max_tokens',
            'messages',
            'model',
            'stream',
            'temperature',
            'top_p'
        ])
    })

    it('messages chỉ gồm role và content', () => {
        const body = buildChatRequestBody(createRequest())

        for (const message of body.messages) {
            expect(Object.keys(message).sort()).toEqual(['content', 'role'])
        }
    })

    it('không gửi reasoning của lượt trước dù caller đưa vào tin nhắn', () => {
        // Gọi thẳng builder (bỏ qua validate) để chứng minh bước map loại bỏ reasoning.
        const smuggledMessage = {
            role: 'assistant' as const,
            content: 'Câu trả lời',
            reasoning: 'suy luận'
        }
        const body = buildChatRequestBody(
            createRequest({
                messages: [smuggledMessage, { role: 'user', content: 'Tiếp theo' }]
            })
        )

        expect(body.messages).toEqual([
            { role: 'assistant', content: 'Câu trả lời' },
            { role: 'user', content: 'Tiếp theo' }
        ])
        expect(JSON.stringify(body)).not.toContain('suy luận')
    })

    it('gắn chat_template_kwargs theo mức suy luận', () => {
        const request = createRequest()

        expect(
            buildChatRequestBody({
                ...request,
                settings: { ...request.settings, thinkingMode: 'off' }
            }).chat_template_kwargs
        ).toEqual({ enable_thinking: false })
        expect(
            buildChatRequestBody({
                ...request,
                settings: { ...request.settings, thinkingMode: 'medium' }
            }).chat_template_kwargs
        ).toEqual({ enable_thinking: true, medium_effort: true })
    })
})

describe('buildConnectionCheckRequestBody', () => {
    it('dùng yêu cầu tối giản: một tin nhắn user, tắt suy luận, ít token', () => {
        const body = buildConnectionCheckRequestBody()

        expect(body.model).toBe(MODEL_ID)
        expect(body.stream).toBe(false)
        expect(body.messages).toEqual([{ role: 'user', content: CONNECTION_CHECK_PROMPT }])
        expect(body.max_tokens).toBe(CONNECTION_CHECK_MAX_TOKENS)
        expect(body.chat_template_kwargs).toEqual({ enable_thinking: false })
        expect(body.temperature).toBeGreaterThan(0)
        expect(body.temperature).toBeLessThanOrEqual(1)
    })
})
