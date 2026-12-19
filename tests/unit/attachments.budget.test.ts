import { describe, expect, it } from 'vitest'
import {
    estimateTokens,
    selectRangeText,
    splitTextLines,
    truncateUtf8,
    utf8ByteLength,
    validateAttachmentRange
} from '@main/services/attachments/attachment.budget'
import { countTextLines } from '@main/services/workspace/file-classification'

describe('F10 dải dòng — nhất quán với F9', () => {
    const samples = ['', 'a', 'a\n', 'a\nb', 'a\r\nb\r\n', 'a\rb', 'a\r\nb\nc\rd', '\n\n', 'x\n\n']

    for (const text of samples) {
        it(`splitTextLines khớp countTextLines: ${JSON.stringify(text)}`, () => {
            expect(splitTextLines(text).length).toBe(countTextLines(text))
        })
    }

    it('file rỗng có 0 dòng; một dòng không newline cuối', () => {
        expect(splitTextLines('')).toEqual([])
        expect(splitTextLines('only')).toEqual(['only'])
        expect(splitTextLines('a\n')).toEqual(['a', ''])
    })

    it('chọn đúng dải dòng 1-based inclusive, nối bằng \\n', () => {
        const text = 'one\r\ntwo\r\nthree\r\nfour'
        expect(selectRangeText(text, { startLine: 2, endLine: 3 })).toBe('two\nthree')
        expect(selectRangeText(text, { startLine: 1, endLine: 1 })).toBe('one')
        expect(selectRangeText(text, null)).toBe(text)
    })

    it('validate dải dòng hợp lệ/không hợp lệ', () => {
        expect(validateAttachmentRange(null, 3)).toEqual({ ok: true, range: null })
        expect(validateAttachmentRange(undefined, 0)).toEqual({ ok: true, range: null })
        expect(validateAttachmentRange({ startLine: 1, endLine: 3 }, 3)).toEqual({
            ok: true,
            range: { startLine: 1, endLine: 3 }
        })
        const invalid = [
            { startLine: 0, endLine: 1 },
            { startLine: -1, endLine: 1 },
            { startLine: 2, endLine: 1 },
            { startLine: 1, endLine: 4 },
            { startLine: 1.5, endLine: 2 },
            { startLine: '1', endLine: 2 },
            { startLine: 1 },
            'not-a-range',
            [1, 2]
        ]
        for (const range of invalid) {
            expect(validateAttachmentRange(range, 3), JSON.stringify(range)).toEqual({ ok: false })
        }
        expect(validateAttachmentRange({ startLine: 1, endLine: 1 }, 0)).toEqual({ ok: false })
    })
})

describe('F10 ngân sách byte UTF-8 và ước tính token', () => {
    it('đo byte UTF-8 với tiếng Việt/CJK/emoji', () => {
        expect(utf8ByteLength('abc')).toBe(3)
        expect(utf8ByteLength('ế')).toBe(3)
        expect(utf8ByteLength('中文')).toBe(6)
        expect(utf8ByteLength('😀')).toBe(4)
    })

    it('estimateTokens làm tròn lên theo tỷ lệ cố định (ước tính)', () => {
        expect(estimateTokens('')).toBe(0)
        expect(estimateTokens('a')).toBe(1)
        expect(estimateTokens('abcd')).toBe(1)
        expect(estimateTokens('abcde')).toBe(2)
    })

    it('truncateUtf8 không cắt giữa code point nhiều byte', () => {
        expect(truncateUtf8('ếế', 4)).toEqual({ text: 'ế', truncated: true })
        expect(truncateUtf8('ếế', 6)).toEqual({ text: 'ếế', truncated: false })
        expect(truncateUtf8('a😀b', 4)).toEqual({ text: 'a', truncated: true })
        expect(truncateUtf8('a😀b', 5)).toEqual({ text: 'a😀', truncated: true })
        expect(truncateUtf8('a😀b', 6)).toEqual({ text: 'a😀b', truncated: false })
        expect(truncateUtf8('abc', 0)).toEqual({ text: '', truncated: true })
    })
})
