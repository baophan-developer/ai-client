import { describe, expect, it } from 'vitest'
import { SESSION_TITLE_MAX_GRAPHEMES, TITLE_ELLIPSIS } from '@/shared/constants/session.constants'
import {
    graphemeLength,
    sanitizeSessionTitle,
    splitGraphemes,
    truncateSessionTitle,
    validateSessionTitle
} from '@/shared/utils/sessionTitle'

describe('sanitizeSessionTitle', () => {
    it('gộp khoảng trắng và bỏ xuống dòng/ký tự điều khiển', () => {
        expect(sanitizeSessionTitle('  Xin   chào\n\tdòng  ')).toBe('Xin chào dòng')
        expect(sanitizeSessionTitle('a\u0000b\u0007c')).toBe('a b c')
    })

    it('bỏ ký tự bidi và zero-width nguy hiểm', () => {
        expect(sanitizeSessionTitle('\u202Eabc\u202C')).toBe('abc')
        expect(sanitizeSessionTitle('a\u200Bb\uFEFFc')).toBe('abc')
        expect(sanitizeSessionTitle('a\u2066b\u2069c')).toBe('abc')
    })

    it('giữ ZWJ trong chuỗi emoji nhưng bỏ ZWJ giữa chữ', () => {
        expect(sanitizeSessionTitle('👨‍👩‍👧')).toBe('👨‍👩‍👧')
        expect(sanitizeSessionTitle('a\u200Db')).toBe('ab')
    })

    it('giữ dấu câu và chữ của mọi ngôn ngữ', () => {
        expect(sanitizeSessionTitle('Xin chào! 你好 — 🚀')).toBe('Xin chào! 你好 — 🚀')
    })
})

describe('validateSessionTitle', () => {
    it('từ chối giá trị không phải chuỗi, rỗng hoặc chỉ khoảng trắng', () => {
        expect(validateSessionTitle(null)).toEqual({ ok: false, reason: 'INVALID_INPUT' })
        expect(validateSessionTitle(42)).toEqual({ ok: false, reason: 'INVALID_INPUT' })
        expect(validateSessionTitle('   ')).toEqual({ ok: false, reason: 'EMPTY' })
        expect(validateSessionTitle('\u200B\u200B')).toEqual({ ok: false, reason: 'EMPTY' })
    })

    it('từ chối chuỗi thô quá dài trước khi xử lý', () => {
        expect(validateSessionTitle('a'.repeat(1_001))).toEqual({
            ok: false,
            reason: 'INVALID_INPUT'
        })
    })

    it('chấp nhận đúng giới hạn grapheme và trả tiêu đề đã làm sạch', () => {
        const exact = 'a'.repeat(SESSION_TITLE_MAX_GRAPHEMES)

        expect(validateSessionTitle(`  ${exact}  `)).toEqual({ ok: true, value: exact })
    })

    it('từ chối vượt giới hạn grapheme', () => {
        expect(validateSessionTitle('a'.repeat(SESSION_TITLE_MAX_GRAPHEMES + 1))).toEqual({
            ok: false,
            reason: 'TOO_LONG'
        })
    })

    it('từ chối tiêu đề tuy trong giới hạn grapheme nhưng vượt giới hạn UTF-16 của F4', () => {
        const title = '👨‍👩‍👧'.repeat(40)
        expect(graphemeLength(title)).toBeLessThanOrEqual(SESSION_TITLE_MAX_GRAPHEMES)

        expect(validateSessionTitle(title)).toEqual({ ok: false, reason: 'TOO_LONG' })
    })

    it('giữ nguyên tiêu đề chỉ gồm dấu câu (người dùng cố ý đặt)', () => {
        expect(validateSessionTitle('!!!')).toEqual({ ok: true, value: '!!!' })
    })
})

describe('truncateSessionTitle', () => {
    it('trả nguyên văn khi vừa giới hạn', () => {
        expect(truncateSessionTitle('ngắn', 20)).toBe('ngắn')
    })

    it('cắt theo grapheme và thêm ellipsis', () => {
        const title = truncateSessionTitle('a'.repeat(30), 10)

        expect(title).toBe(`${'a'.repeat(9)}${TITLE_ELLIPSIS}`)
        expect(graphemeLength(title)).toBe(10)
    })

    it('không bao giờ trả surrogate lẻ', () => {
        const title = truncateSessionTitle('🚀'.repeat(300))

        expect(splitGraphemes(title).join('')).toBe(title)
        expect(title.endsWith(TITLE_ELLIPSIS)).toBe(true)
        expect((title.match(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])/gu) ?? []).length).toBe(0)
    })

    it('không cắt giữa chuỗi emoji ZWJ', () => {
        const family = '👨‍👩‍👧'
        const title = truncateSessionTitle(family.repeat(60), 10)

        for (const grapheme of splitGraphemes(title.replace(TITLE_ELLIPSIS, ''))) {
            expect(grapheme).toBe(family)
        }
    })

    it('cắt tại ranh giới từ khi có thể', () => {
        const title = truncateSessionTitle('một hai ba bốn năm sáu bảy tám', 14)

        // Điểm cắt 14 grapheme rơi vào giữa "bốn" nên phải lùi về khoảng trắng trước đó.
        expect(title).toBe(`một hai ba${TITLE_ELLIPSIS}`)
    })
})
