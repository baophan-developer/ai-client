import { describe, expect, it } from 'vitest'
import {
    MAX_CHAT_MESSAGE_LENGTH,
    MAX_CHAT_RAW_TEXT_LENGTH
} from '@/shared/constants/chat.constants'
import { normalizeChatText, validateChatText } from '@/shared/utils/chatText'

describe('normalizeChatText (D13)', () => {
    it('đổi CRLF/CR thành LF và bỏ dòng trống đầu/cuối', () => {
        expect(normalizeChatText('\r\n  \r\nDòng một\r\nDòng hai\r\n\r\n')).toBe(
            'Dòng một\nDòng hai'
        )
    })

    it('giữ khoảng trắng và dòng trống bên trong', () => {
        expect(normalizeChatText('A  B\n\nC\tD')).toBe('A  B\n\nC\tD')
    })

    it('bỏ NUL và ký tự điều khiển nhưng giữ tab/xuống dòng', () => {
        expect(normalizeChatText('a\u0000b\u0007c\tđ')).toBe('abc\tđ')
    })

    it('trả rỗng cho chuỗi chỉ có khoảng trắng/dòng trống', () => {
        expect(normalizeChatText('   \n\t\n ')).toBe('')
    })
})

describe('validateChatText (D13)', () => {
    it('chấp nhận văn bản hợp lệ và trả bản đã chuẩn hóa', () => {
        expect(validateChatText('  Xin chào  ')).toEqual({ ok: true, value: 'Xin chào' })
    })

    it('từ chối giá trị không phải chuỗi và văn bản rỗng', () => {
        expect(validateChatText(null)).toEqual({ ok: false, reason: 'INVALID_INPUT' })
        expect(validateChatText('   ')).toEqual({ ok: false, reason: 'EMPTY' })
    })

    it('từ chối văn bản thô hoặc đã chuẩn hóa quá dài', () => {
        expect(validateChatText('x'.repeat(MAX_CHAT_RAW_TEXT_LENGTH + 1))).toEqual({
            ok: false,
            reason: 'TOO_LONG'
        })
        expect(validateChatText('x'.repeat(MAX_CHAT_MESSAGE_LENGTH + 1))).toEqual({
            ok: false,
            reason: 'TOO_LONG'
        })
    })

    it('chấp nhận đúng giới hạn sau chuẩn hóa', () => {
        const text = 'x'.repeat(MAX_CHAT_MESSAGE_LENGTH)

        expect(validateChatText(text)).toEqual({ ok: true, value: text })
    })

    it('không cắt ngầm văn bản quá dài', () => {
        const result = validateChatText('x'.repeat(MAX_CHAT_MESSAGE_LENGTH + 1))

        expect(result.ok).toBe(false)
    })
})
