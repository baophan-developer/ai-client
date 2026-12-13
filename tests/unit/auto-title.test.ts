import { describe, expect, it } from 'vitest'
import { deriveTitle } from '@main/services/storage/auto-title'
import { SESSION_TITLE_MAX_GRAPHEMES, TITLE_ELLIPSIS } from '@/shared/constants/session.constants'
import { graphemeLength, splitGraphemes } from '@/shared/utils/sessionTitle'

/** `true` nếu chuỗi cắt ra vẫn ghép lại đúng bằng chính nó (không có surrogate lẻ). */
function isWellFormed(text: string): boolean {
    return splitGraphemes(text).join('') === text
}

describe('deriveTitle (auto-title, F5 D5)', () => {
    it('trả nguyên câu ngắn và trim khoảng trắng', () => {
        expect(deriveTitle('Xin chào thế giới')).toBe('Xin chào thế giới')
        expect(deriveTitle('   Xin chào   ')).toBe('Xin chào')
    })

    it('lấy dòng có nghĩa đầu tiên khi tin nhắn nhiều dòng', () => {
        expect(deriveTitle('Dòng đầu\nDòng hai')).toBe('Dòng đầu')
        expect(deriveTitle('\n\n   \nDòng thật')).toBe('Dòng thật')
    })

    it('bỏ dấu Markdown ở đầu dòng', () => {
        expect(deriveTitle('## Tiêu đề')).toBe('Tiêu đề')
        expect(deriveTitle('###   Tiêu đề')).toBe('Tiêu đề')
        expect(deriveTitle('- mục một')).toBe('mục một')
        expect(deriveTitle('* mục sao')).toBe('mục sao')
        expect(deriveTitle('+ mục cộng')).toBe('mục cộng')
        expect(deriveTitle('1. mục số')).toBe('mục số')
        expect(deriveTitle('1) mục số khác')).toBe('mục số khác')
        expect(deriveTitle('> trích dẫn')).toBe('trích dẫn')
        expect(deriveTitle('> - ## Lồng nhau')).toBe('Lồng nhau')
        expect(deriveTitle('- [x] việc đã xong')).toBe('việc đã xong')
    })

    it('bỏ dấu nhấn mạnh/backtick bọc ngoài', () => {
        expect(deriveTitle('**Đậm**')).toBe('Đậm')
        expect(deriveTitle('`inline code`')).toBe('inline code')
        expect(deriveTitle('~~gạch~~')).toBe('gạch')
        expect(deriveTitle('***Cả ba***')).toBe('Cả ba')
    })

    it('rút URL về hostname', () => {
        expect(deriveTitle('https://example.com/path?x=1')).toBe('example.com')
        expect(deriveTitle('Xem https://example.com/a nhé')).toBe('Xem example.com nhé')
        expect(deriveTitle('(https://example.com/a).')).toBe('(example.com).')
    })

    it('bỏ qua hàng rào code và dòng kẻ ngang', () => {
        expect(deriveTitle('```ts')).toBeNull()
        expect(deriveTitle('```\nconst a = 1\n```')).toBe('const a = 1')
        expect(deriveTitle('---')).toBeNull()
        expect(deriveTitle('***')).toBeNull()
    })

    it('trả null khi không còn nội dung có nghĩa', () => {
        expect(deriveTitle('')).toBeNull()
        expect(deriveTitle('   \n\n  ')).toBeNull()
        expect(deriveTitle('!!!')).toBeNull()
        expect(deriveTitle('- - -')).toBeNull()
    })

    it('bỏ ký tự bidi/zero-width có thể ngụy trang', () => {
        expect(deriveTitle('\u202Eabc\u202C')).toBe('abc')
        expect(deriveTitle('a\u200Bb')).toBe('ab')
        expect(deriveTitle('a\u2060b')).toBe('ab')
    })

    it('giữ văn bản RTL', () => {
        expect(deriveTitle('مرحبا بالعالم')).toBe('مرحبا بالعالم')
    })

    it('giữ tiếng Việt dựng sẵn và dạng tổ hợp', () => {
        expect(deriveTitle('Tiếng Việt có dấu')).toBe('Tiếng Việt có dấu')

        const combining = 'Tie\u0302\u0301ng Vie\u0323\u0302t'
        expect(deriveTitle(combining)).toBe(combining)
    })

    it('giữ CJK và emoji, kể cả chuỗi ZWJ', () => {
        expect(deriveTitle('你好，世界')).toBe('你好，世界')
        expect(deriveTitle('👨‍👩‍👧 gia đình')).toBe('👨‍👩‍👧 gia đình')
        expect(deriveTitle('🇻🇳 Việt Nam')).toBe('🇻🇳 Việt Nam')
    })

    it('không cắt khi văn bản đúng bằng giới hạn', () => {
        const exact = 'a'.repeat(SESSION_TITLE_MAX_GRAPHEMES)

        const title = deriveTitle(exact)

        expect(title).toBe(exact)
        expect(title?.endsWith(TITLE_ELLIPSIS)).toBe(false)
    })

    it('cắt văn bản dài và thêm ellipsis, không vượt giới hạn', () => {
        const long = `${'từ '.repeat(100)}cuối`

        const title = deriveTitle(long)

        expect(title).not.toBeNull()
        expect(title?.endsWith(TITLE_ELLIPSIS)).toBe(true)
        expect(graphemeLength(title ?? '')).toBeLessThanOrEqual(SESSION_TITLE_MAX_GRAPHEMES)
        expect((title ?? '').length).toBeLessThanOrEqual(200)
    })

    it('cắt tại ranh giới từ thay vì giữa một từ', () => {
        const title = deriveTitle(`${'hello world '.repeat(30)}`)

        expect(title?.endsWith(`hello${TITLE_ELLIPSIS}`)).toBe(true)
    })

    it('cắt văn bản không có khoảng trắng mà không làm hỏng surrogate/grapheme', () => {
        const long = 'a'.repeat(500)

        const title = deriveTitle(long) ?? ''

        expect(title.endsWith(TITLE_ELLIPSIS)).toBe(true)
        expect(isWellFormed(title)).toBe(true)
        expect(title.includes('\uFFFD')).toBe(false)
    })

    it('không cắt giữa chuỗi emoji ZWJ hoặc cặp surrogate', () => {
        const family = '👨‍👩‍👧'
        const long = family.repeat(120)

        const title = deriveTitle(long) ?? ''

        expect(title.endsWith(TITLE_ELLIPSIS)).toBe(true)
        expect(isWellFormed(title)).toBe(true)
        // Mọi grapheme còn lại phải là một chuỗi emoji nguyên vẹn, không phải mảnh của ZWJ.
        for (const grapheme of splitGraphemes(title.replace(TITLE_ELLIPSIS, ''))) {
            expect(grapheme).toBe(family)
        }
    })
})
