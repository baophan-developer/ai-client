import { describe, expect, it } from 'vitest'
import { formatDate } from '@/shared/utils/formatDate'

describe('formatDate', () => {
    it('định dạng ngày thành dd/mm/yyyy theo vi-VN', () => {
        const timestamp = new Date(2026, 0, 2, 12).getTime()

        expect(formatDate(timestamp)).toBe('02/01/2026')
    })
})
