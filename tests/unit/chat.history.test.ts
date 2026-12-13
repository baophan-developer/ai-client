import { describe, expect, it } from 'vitest'
import {
    MAX_CHAT_MESSAGE_LENGTH,
    MAX_CHAT_MESSAGES,
    MAX_CHAT_TOTAL_LENGTH
} from '@/shared/constants/chat.constants'
import type { StoredMessage } from '@/shared/validators/session.schema'
import { buildRetryHistory, buildSubmitHistory } from '@main/services/chat/history'

const AT = '2026-01-02T03:04:05.000Z'

/** Tạo id UUID hợp lệ theo chỉ số. */
function id(index: number): string {
    return `00000000-0000-4000-8000-${String(index).padStart(12, '0')}`
}

/** Tạo tin nhắn đã lưu. */
function message(
    index: number,
    role: 'user' | 'assistant' | 'system',
    content: string,
    status: StoredMessage['status'] = 'complete',
    reasoning?: string
): StoredMessage {
    return {
        id: id(index),
        role,
        content,
        status,
        createdAt: AT,
        ...(reasoning !== undefined ? { reasoning } : {})
    }
}

describe('buildSubmitHistory (D8)', () => {
    it('chỉ gồm user và assistant complete, không gửi reasoning, bỏ system', () => {
        const stored = [
            message(1, 'system', 'System prompt'),
            message(2, 'user', 'Câu hỏi 1'),
            message(3, 'assistant', 'Trả lời 1', 'complete', 'Suy nghĩ bí mật'),
            message(4, 'assistant', 'Trả lời lỗi', 'error'),
            message(5, 'assistant', 'Trả lời dở', 'interrupted'),
            message(6, 'assistant', '', 'streaming'),
            message(7, 'user', 'Câu hỏi 2'),
            message(8, 'assistant', '', 'complete')
        ]

        const result = buildSubmitHistory(stored, 'Câu hỏi 3')

        expect(result.ok).toBe(true)
        if (!result.ok) return
        expect(result.messages).toEqual([
            { role: 'user', content: 'Câu hỏi 1' },
            { role: 'assistant', content: 'Trả lời 1' },
            { role: 'user', content: 'Câu hỏi 2' },
            { role: 'user', content: 'Câu hỏi 3' }
        ])
        expect(result.truncated).toBe(false)
        expect(JSON.stringify(result.messages)).not.toContain('Suy nghĩ bí mật')
    })

    it('từ chối văn bản rỗng hoặc quá dài', () => {
        expect(buildSubmitHistory([], '   ')).toEqual({ ok: false, reason: 'EMPTY' })
        expect(buildSubmitHistory([], 'x'.repeat(MAX_CHAT_MESSAGE_LENGTH + 1))).toEqual({
            ok: false,
            reason: 'TOO_LONG'
        })
    })

    it('bỏ tin cũ nhất khi vượt số tin nhắn và luôn giữ tin mới', () => {
        const stored = Array.from({ length: MAX_CHAT_MESSAGES + 10 }, (_, index) =>
            message(index + 1, index % 2 === 0 ? 'user' : 'assistant', `nội dung ${index + 1}`)
        )

        const result = buildSubmitHistory(stored, 'tin mới')

        expect(result.ok).toBe(true)
        if (!result.ok) return
        expect(result.messages).toHaveLength(MAX_CHAT_MESSAGES)
        expect(result.messages[result.messages.length - 1]).toEqual({
            role: 'user',
            content: 'tin mới'
        })
        expect(result.truncated).toBe(true)
        expect(result.messages[0].content).not.toBe('nội dung 1')
    })

    it('bỏ tin cũ nhất khi vượt tổng độ dài', () => {
        const stored = Array.from({ length: 20 }, (_, index) =>
            message(index + 1, index % 2 === 0 ? 'user' : 'assistant', 'x'.repeat(30_000))
        )

        const result = buildSubmitHistory(stored, 'tin mới')

        expect(result.ok).toBe(true)
        if (!result.ok) return
        const total = result.messages.reduce((sum, item) => sum + item.content.length, 0)
        expect(total).toBeLessThanOrEqual(MAX_CHAT_TOTAL_LENGTH)
        expect(result.messages[result.messages.length - 1].content).toBe('tin mới')
        expect(result.truncated).toBe(true)
    })

    it('bỏ tin cũ quá dài theo giới hạn từng tin', () => {
        const stored = [
            message(1, 'user', 'x'.repeat(MAX_CHAT_MESSAGE_LENGTH + 10)),
            message(2, 'assistant', 'trả lời'),
            message(3, 'user', 'câu hỏi mới')
        ]

        const result = buildSubmitHistory(stored, 'tin mới')

        expect(result.ok).toBe(true)
        if (!result.ok) return
        expect(result.messages[0]).toEqual({ role: 'assistant', content: 'trả lời' })
        expect(result.messages[1]).toEqual({ role: 'user', content: 'câu hỏi mới' })
        expect(result.truncated).toBe(true)
    })
})

describe('buildRetryHistory (D9)', () => {
    it('dựng lịch sử kết thúc bằng tin người dùng, không gồm câu trả lời đang thử lại', () => {
        const beforeAnswer = [
            message(1, 'user', 'Câu hỏi'),
            message(2, 'assistant', 'Trả lời cũ', 'complete'),
            message(3, 'user', 'Câu hỏi 2')
        ]

        const result = buildRetryHistory(beforeAnswer)

        expect(result.ok).toBe(true)
        if (!result.ok) return
        expect(result.messages).toEqual([
            { role: 'user', content: 'Câu hỏi' },
            { role: 'assistant', content: 'Trả lời cũ' },
            { role: 'user', content: 'Câu hỏi 2' }
        ])
    })

    it('từ chối khi tin cuối không phải user', () => {
        const result = buildRetryHistory([message(1, 'assistant', 'Trả lời')])

        expect(result).toEqual({ ok: false, reason: 'INVALID_INPUT' })
    })

    it('từ chối khi không có tin nào', () => {
        expect(buildRetryHistory([])).toEqual({ ok: false, reason: 'INVALID_INPUT' })
    })

    it('bỏ tin cũ khi lịch sử quá dài nhưng vẫn giữ tin user cuối', () => {
        const stored = Array.from({ length: 250 }, (_, index) =>
            message(index + 1, 'user', `tin ${index + 1}`)
        )

        const result = buildRetryHistory(stored)

        expect(result.ok).toBe(true)
        if (!result.ok) return
        expect(result.messages).toHaveLength(MAX_CHAT_MESSAGES)
        expect(result.messages[result.messages.length - 1].content).toBe('tin 250')
        expect(result.truncated).toBe(true)
    })
})
