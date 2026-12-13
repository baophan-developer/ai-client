import { describe, expect, it } from 'vitest'
import { cn } from '@/shared/utils/cn'

describe('cn', () => {
    it('giữ cả cỡ chữ và màu chữ của MintCode', () => {
        expect(cn('text-on-primary', 'text-label-lg')).toBe('text-on-primary text-label-lg')
    })

    it('giữ màu chữ khi cỡ chữ đứng sau (trường hợp nút primary)', () => {
        // Trước đây `text-on-primary` bị xóa → chữ trùng màu nền của nút.
        expect(cn('bg-primary text-on-primary', 'text-label-lg')).toBe(
            'bg-primary text-on-primary text-label-lg'
        )
    })

    it('giữ cỡ chữ khi màu chữ đứng sau (trường hợp badge trạng thái)', () => {
        expect(cn('text-label-sm', 'text-on-secondary-container')).toBe(
            'text-label-sm text-on-secondary-container'
        )
    })

    it('vẫn cho className ghi đè cỡ chữ', () => {
        expect(cn('text-label-lg', 'text-body-md')).toBe('text-body-md')
    })

    it('vẫn cho className ghi đè màu chữ', () => {
        expect(cn('text-on-primary', 'text-error')).toBe('text-error')
    })

    it('vẫn cho className ghi đè màu nền', () => {
        expect(cn('bg-primary', 'bg-surface-container')).toBe('bg-surface-container')
    })
})
