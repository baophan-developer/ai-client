import { describe, expect, it } from 'vitest'
import {
    MAX_CHAT_MESSAGES,
    MAX_CHAT_MESSAGE_LENGTH,
    MAX_CHAT_TOTAL_LENGTH
} from '@/shared/constants/chat.constants'
import { chatSendRequestSchema } from '@/shared/validators/chat.schema'

const validSettings = {
    thinkingMode: 'on',
    temperature: 1,
    topP: 0.95,
    maxTokens: 1024
} as const

describe('chatSendRequestSchema', () => {
    it('chấp nhận hội thoại hợp lệ và trim nội dung', () => {
        const result = chatSendRequestSchema.safeParse({
            messages: [{ role: 'user', content: '  Xin chào  ' }],
            settings: validSettings
        })

        expect(result.success).toBe(true)
        if (!result.success) return
        expect(result.data.messages[0].content).toBe('Xin chào')
    })

    it('chấp nhận tin nhắn system ở đầu hội thoại', () => {
        const result = chatSendRequestSchema.safeParse({
            messages: [
                { role: 'system', content: 'Bạn là trợ lý tiếng Việt.' },
                { role: 'user', content: 'Xin chào' }
            ],
            settings: validSettings
        })

        expect(result.success).toBe(true)
    })

    it('từ chối hội thoại rỗng', () => {
        const result = chatSendRequestSchema.safeParse({ messages: [], settings: validSettings })

        expect(result.success).toBe(false)
    })

    it('từ chối khi tin nhắn cuối không phải của user', () => {
        const result = chatSendRequestSchema.safeParse({
            messages: [
                { role: 'user', content: 'Xin chào' },
                { role: 'assistant', content: 'Chào bạn' }
            ],
            settings: validSettings
        })

        expect(result.success).toBe(false)
        if (result.success) return
        expect(result.error.issues[0]?.message).toBe(
            'Tin nhắn cuối cùng phải của người dùng (user).'
        )
    })

    it('từ chối khi system không nằm ở đầu hội thoại', () => {
        const result = chatSendRequestSchema.safeParse({
            messages: [
                { role: 'user', content: 'Xin chào' },
                { role: 'system', content: 'Luật mới' },
                { role: 'user', content: 'Tiếp' }
            ],
            settings: validSettings
        })

        expect(result.success).toBe(false)
        if (result.success) return
        expect(result.error.issues[0]?.message).toBe(
            'Tin nhắn system chỉ được nằm ở đầu hội thoại.'
        )
    })

    it('từ chối nội dung rỗng, chỉ khoảng trắng hoặc quá dài', () => {
        for (const content of ['', '   ', 'a'.repeat(MAX_CHAT_MESSAGE_LENGTH + 1)]) {
            const result = chatSendRequestSchema.safeParse({
                messages: [{ role: 'user', content }],
                settings: validSettings
            })
            expect(result.success).toBe(false)
        }
    })

    it('chấp nhận nội dung dài đúng bằng giới hạn', () => {
        const result = chatSendRequestSchema.safeParse({
            messages: [{ role: 'user', content: 'a'.repeat(MAX_CHAT_MESSAGE_LENGTH) }],
            settings: validSettings
        })

        expect(result.success).toBe(true)
    })

    it('từ chối quá số tin nhắn cho phép', () => {
        const messages = Array.from({ length: MAX_CHAT_MESSAGES + 1 }, (_, index) => ({
            role: index % 2 === 0 ? 'user' : 'assistant',
            content: 'x'
        }))

        const result = chatSendRequestSchema.safeParse({ messages, settings: validSettings })

        expect(result.success).toBe(false)
    })

    it('từ chối hội thoại vượt tổng độ dài cho phép', () => {
        // Mỗi tin nhắn đúng giới hạn nhưng cộng lại vượt tổng giới hạn của cả hội thoại.
        const count = Math.ceil(MAX_CHAT_TOTAL_LENGTH / MAX_CHAT_MESSAGE_LENGTH) + 1
        expect(count).toBeLessThanOrEqual(MAX_CHAT_MESSAGES)
        const messages = Array.from({ length: count }, (_, index) => ({
            role: index % 2 === 0 ? 'user' : 'assistant',
            content: 'a'.repeat(MAX_CHAT_MESSAGE_LENGTH)
        }))

        const result = chatSendRequestSchema.safeParse({ messages, settings: validSettings })

        expect(result.success).toBe(false)
        if (result.success) return
        expect(result.error.issues.map((issue) => issue.message)).toContain(
            `Tổng độ dài hội thoại tối đa ${MAX_CHAT_TOTAL_LENGTH} ký tự.`
        )
    })

    it('từ chối role lạ, field lạ và reasoning trong tin nhắn', () => {
        expect(
            chatSendRequestSchema.safeParse({
                messages: [{ role: 'tool', content: 'x' }],
                settings: validSettings
            }).success
        ).toBe(false)

        expect(
            chatSendRequestSchema.safeParse({
                messages: [{ role: 'user', content: 'x', reasoning: 'bí mật' }],
                settings: validSettings
            }).success
        ).toBe(false)
    })

    it('từ chối payload có field lạ ở cấp yêu cầu', () => {
        const result = chatSendRequestSchema.safeParse({
            messages: [{ role: 'user', content: 'x' }],
            settings: validSettings,
            modelId: 'model-khác'
        })

        expect(result.success).toBe(false)
    })

    it('từ chối thiết lập sinh nội dung không hợp lệ', () => {
        const result = chatSendRequestSchema.safeParse({
            messages: [{ role: 'user', content: 'x' }],
            settings: { ...validSettings, temperature: 2 }
        })

        expect(result.success).toBe(false)
    })
})
