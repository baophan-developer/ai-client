import { describe, expect, it } from 'vitest'
import {
    describeUrl,
    hasHiddenCharacters,
    isInternalFragment,
    neutralizeForDisplay,
    normalizeExternalUrl
} from '@/features/chat/utils/linkUrl'

describe('normalizeExternalUrl', () => {
    it('chấp nhận http, https và mailto, trả URL đã chuẩn hóa', () => {
        expect(normalizeExternalUrl('https://example.com/a')).toBe('https://example.com/a')
        expect(normalizeExternalUrl('  http://example.com  ')).toBe('http://example.com/')
        expect(normalizeExternalUrl('mailto:a@b.c')).toBe('mailto:a@b.c')
    })

    it('chuẩn hóa tên miền IDN sang punycode để lộ homograph', () => {
        expect(normalizeExternalUrl('https://việc.example')).toBe('https://xn--vic-5kz.example/')
    })

    it('từ chối scheme nguy hiểm và URL tương đối', () => {
        const rejected = [
            'javascript:alert(1)',
            'JaVaScRiPt:alert(1)',
            'data:text/html,<script>alert(1)</script>',
            'vbscript:msgbox(1)',
            'file:///C:/secret.txt',
            'blob:https://example.com/x',
            'tel:+841234567',
            '//evil.example/path',
            '/relative/path',
            'relative.html',
            ''
        ]

        for (const url of rejected) {
            expect(normalizeExternalUrl(url), url).toBeNull()
        }
    })

    it('từ chối scheme bị che bằng ký tự điều khiển, bidi hoặc zero-width', () => {
        expect(normalizeExternalUrl('java\u0000script:alert(1)')).toBeNull()
        expect(normalizeExternalUrl('java\u200bscript:alert(1)')).toBeNull()
        expect(normalizeExternalUrl('\u202ejavascript:alert(1)')).toBeNull()
        expect(normalizeExternalUrl('java\tscript:alert(1)')).toBeNull()
    })

    it('từ chối URL có thông tin đăng nhập', () => {
        expect(normalizeExternalUrl('https://user:pass@example.com/')).toBeNull()
        expect(normalizeExternalUrl('https://user@example.com/')).toBeNull()
    })

    it('từ chối URL quá dài', () => {
        expect(normalizeExternalUrl(`https://example.com/${'a'.repeat(3000)}`)).toBeNull()
    })

    it('từ chối đầu vào không phải chuỗi', () => {
        expect(normalizeExternalUrl(undefined)).toBeNull()
        expect(normalizeExternalUrl(null)).toBeNull()
    })
})

describe('display helpers', () => {
    it('neutralizeForDisplay loại ký tự bidi và zero-width', () => {
        expect(neutralizeForDisplay('a\u202eb\u200bc\u200f')).toBe('abc')
    })

    it('hasHiddenCharacters phát hiện ký tự ẩn', () => {
        expect(hasHiddenCharacters('https://example.com')).toBe(false)
        expect(hasHiddenCharacters('https://exa\u202emple.com')).toBe(true)
    })

    it('describeUrl trả URL đầy đủ và tên miền punycode', () => {
        expect(describeUrl('https://việc.example/a')).toEqual({
            full: 'https://xn--vic-5kz.example/a',
            host: 'xn--vic-5kz.example',
            isMailto: false
        })
    })

    it('describeUrl hiển thị địa chỉ email cho mailto', () => {
        expect(describeUrl('mailto:a@b.c')).toEqual({
            full: 'mailto:a@b.c',
            host: 'a@b.c',
            isMailto: true
        })
    })

    it('isInternalFragment chỉ đúng với href bắt đầu bằng #', () => {
        expect(isInternalFragment('#fn-1')).toBe(true)
        expect(isInternalFragment('https://example.com')).toBe(false)
        expect(isInternalFragment(undefined)).toBe(false)
    })
})
