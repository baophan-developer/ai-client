import { describe, expect, it } from 'vitest'
import { normalizeMathDelimiters } from '@/features/chat/utils/mathDelimiters'

describe('normalizeMathDelimiters', () => {
    it('đổi cặp \\( \\) thành $...$ và trim phần trong', () => {
        expect(normalizeMathDelimiters('Ta có \\( a^2 \\) đúng.')).toBe('Ta có $a^2$ đúng.')
    })

    it('đổi khối \\[ \\] nhiều dòng thành $$ ... $$', () => {
        expect(normalizeMathDelimiters('\\[\nx = 1\n\\]')).toBe('$$\nx = 1\n$$')
    })

    it('không đổi delimiter bên trong khối mã có hàng rào', () => {
        const text = '```ts\nconst f = "\\\\(a\\\\)"\n```'

        expect(normalizeMathDelimiters(text)).toBe(text)
    })

    it('không đổi delimiter bên trong mã inline', () => {
        expect(normalizeMathDelimiters('Giữ `\\(a\\)` nguyên vẹn.')).toBe(
            'Giữ `\\(a\\)` nguyên vẹn.'
        )
    })

    it('không đổi delimiter đã escape bằng dấu gạch chéo kép', () => {
        expect(normalizeMathDelimiters('literal \\\\(a\\\\)')).toBe('literal \\\\(a\\\\)')
    })

    it('trả nguyên văn khi không có delimiter toán', () => {
        const text = 'Không có công thức nào.'

        expect(normalizeMathDelimiters(text)).toBe(text)
    })

    it('bỏ cặp rỗng thay vì tạo công thức rỗng', () => {
        expect(normalizeMathDelimiters('a \\(   \\) b')).toBe('a  b')
    })

    it('escape $ tiền tệ đứng sau chữ số để không ghép cặp thành công thức', () => {
        expect(normalizeMathDelimiters('Giá 100$ và 200$ hôm nay')).toBe(
            'Giá 100\\$ và 200\\$ hôm nay'
        )
    })

    it('không escape $ của công thức hợp lệ', () => {
        expect(normalizeMathDelimiters('Ta có $x^2$ và $y$')).toBe('Ta có $x^2$ và $y$')
        expect(normalizeMathDelimiters('$5$')).toBe('$5$')
    })

    it('không đụng $ tiền tệ nằm trong mã inline', () => {
        expect(normalizeMathDelimiters('`100$` và 200$')).toBe('`100$` và 200\\$')
    })
})
