import { describe, expect, it } from 'vitest'
import { formatLatency } from '@/shared/utils/formatLatency'

describe('formatLatency', () => {
    it('định dạng giây với dấu phẩy thập phân kiểu Việt Nam', () => {
        expect(formatLatency(1234)).toBe('1,2 giây')
        expect(formatLatency(400)).toBe('0,4 giây')
    })

    it('không bao giờ trả về 0,0 giây cho lần kiểm tra rất nhanh', () => {
        expect(formatLatency(5)).toBe('0,1 giây')
    })
})
