import { describe, expect, it } from 'vitest'
import { highlightCode } from '@/shared/services/highlighter.service'

describe('shared highlighter theme', () => {
    it('dùng token tối cho nền sáng và token sáng cho nền tối', async () => {
        const code = 'const value: number = 1'
        const light = await highlightCode('typescript', code, 'light')
        const dark = await highlightCode('typescript', code, 'dark')

        const lightKeyword = light?.[0]?.find((token) => token.content === 'const')
        const darkKeyword = dark?.[0]?.find((token) => token.content === 'const')

        expect(lightKeyword?.color).toBe('#D73A49')
        expect(darkKeyword?.color).toBe('#F97583')
    })
})
