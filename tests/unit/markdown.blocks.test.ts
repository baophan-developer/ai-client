import { describe, expect, it } from 'vitest'
import { splitMarkdownBlocks } from '@/features/chat/utils/splitMarkdownBlocks'

describe('splitMarkdownBlocks', () => {
    it('trả mảng rỗng cho văn bản rỗng hoặc chỉ khoảng trắng', () => {
        expect(splitMarkdownBlocks('')).toEqual([])
        expect(splitMarkdownBlocks('   \n\n  ')).toEqual([])
    })

    it('chia theo dòng trống ở cấp cao nhất', () => {
        expect(splitMarkdownBlocks('một\n\nhai\n\ntext cuối')).toEqual(['một', 'hai', 'text cuối'])
    })

    it('không chia bên trong khối mã có hàng rào (dòng trống bên trong)', () => {
        const text = '```ts\nconst a = 1\n\nconst b = 2\n```\n\nsau'

        expect(splitMarkdownBlocks(text)).toEqual(['```ts\nconst a = 1\n\nconst b = 2\n```', 'sau'])
    })

    it('tôn trọng độ dài hàng rào: chỉ đóng khi hàng rào đóng đủ dài', () => {
        const text = '~~~~\na\n~~~\n\nb\n~~~~~'

        expect(splitMarkdownBlocks(text)).toHaveLength(1)
    })

    it('giữ một khối khi hàng rào chưa đóng ở cuối văn bản', () => {
        const text = 'mở\n\n```ts\nconst a = 1\n\nconst b = 2'

        expect(splitMarkdownBlocks(text)).toEqual(['mở', '```ts\nconst a = 1\n\nconst b = 2'])
    })

    it('không chia bên trong khối $$ chưa đóng', () => {
        expect(splitMarkdownBlocks('trước\n\n$$\na = 1\n\nb = 2')).toEqual([
            'trước',
            '$$\na = 1\n\nb = 2'
        ])
    })

    it('không chia bên trong khối $$ đã đóng', () => {
        expect(splitMarkdownBlocks('$$\na\n\nb\n$$\n\nsau')).toEqual(['$$\na\n\nb\n$$', 'sau'])
    })

    it('coi $$...$$ cùng dòng là khối tự đóng', () => {
        expect(splitMarkdownBlocks('$$a$$\n\nsau')).toEqual(['$$a$$', 'sau'])
    })

    it('không chia bên trong mã thụt lề và giữ nguyên 4 dấu cách', () => {
        expect(splitMarkdownBlocks('    dòng 1\n\n    dòng 2\n\nsau')).toEqual([
            '    dòng 1\n\n    dòng 2',
            'sau'
        ])
    })

    it('xử lý xuống dòng kiểu Windows', () => {
        expect(splitMarkdownBlocks('a\r\n\r\nb\r\n')).toEqual(['a', 'b'])
    })

    it('giữ nguyên block cuối đang stream (không đóng hàng rào)', () => {
        const blocks = splitMarkdownBlocks('a\n\n```ts\nconst a = 1')

        expect(blocks).toHaveLength(2)
        expect(blocks[1]).toContain('const a = 1')
    })

    it('không trả block rỗng khi có nhiều dòng trống liền nhau', () => {
        expect(splitMarkdownBlocks('a\n\n\n\n\nb')).toEqual(['a', 'b'])
    })
})
