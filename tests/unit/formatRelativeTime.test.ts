import { describe, expect, it } from 'vitest'
import { formatAbsoluteDateTime, formatRelativeTime } from '@/shared/utils/formatRelativeTime'

/** Mốc hiện tại cố định (12:00 UTC = 19:00 giờ Việt Nam) để không phụ thuộc giờ chạy máy. */
const NOW = Date.parse('2026-01-02T12:00:00.000Z')

/** Tạo mốc ISO cách `NOW` một số mili giây. */
function ago(milliseconds: number): string {
    return new Date(NOW - milliseconds).toISOString()
}

describe('formatRelativeTime', () => {
    it('hiển thị "vừa xong" cho dưới một phút', () => {
        expect(formatRelativeTime(ago(0), NOW)).toBe('vừa xong')
        expect(formatRelativeTime(ago(59_000), NOW)).toBe('vừa xong')
    })

    it('hiển thị phút và giờ bằng Intl vi-VN', () => {
        expect(formatRelativeTime(ago(60_000), NOW)).toBe('1 phút trước')
        expect(formatRelativeTime(ago(5 * 60_000), NOW)).toBe('5 phút trước')
        expect(formatRelativeTime(ago(3 * 60 * 60_000), NOW)).toBe('3 giờ trước')
    })

    it('hiển thị "Hôm qua" cho ngày lịch trước đó', () => {
        expect(formatRelativeTime('2026-01-01T12:00:00.000Z', NOW)).toBe('Hôm qua')
    })

    it('hiển thị ngày tuyệt đối cho mốc cũ hơn', () => {
        expect(formatRelativeTime('2025-12-28T12:00:00.000Z', NOW)).toBe('28/12/2025')
    })

    it('trả chuỗi rỗng khi thời gian không hợp lệ', () => {
        expect(formatRelativeTime('không phải thời gian', NOW)).toBe('')
    })
})

describe('formatAbsoluteDateTime', () => {
    it('định dạng ngày + giờ theo vi-VN', () => {
        // 12:00 UTC = 19:00 giờ Việt Nam.
        const label = formatAbsoluteDateTime('2026-01-02T12:00:00.000Z')

        expect(label).toContain('02/01/2026')
        expect(label).toContain('19:00')
    })

    it('trả chuỗi rỗng khi thời gian không hợp lệ', () => {
        expect(formatAbsoluteDateTime('sai')).toBe('')
    })
})
