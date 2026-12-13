import { describe, expect, it } from 'vitest'
import {
    GENERATION_DEFAULTS,
    GENERATION_LIMITS,
    THINKING_MODES
} from '@/shared/constants/generation.constants'
import { generationSettingsSchema } from '@/shared/validators/generation.schema'

/** Thiết lập hợp lệ dùng làm gốc, mỗi test chỉ đổi field cần kiểm tra. */
const validSettings = {
    thinkingMode: 'on',
    temperature: 1,
    topP: 0.95,
    maxTokens: 16_384
} as const

describe('generationSettingsSchema', () => {
    it('giá trị mặc định của app phải hợp lệ (giữ hằng số và schema không lệch nhau)', () => {
        expect(generationSettingsSchema.safeParse(GENERATION_DEFAULTS).success).toBe(true)
    })

    it('chấp nhận mọi mức suy luận đã khai báo', () => {
        for (const thinkingMode of THINKING_MODES) {
            const result = generationSettingsSchema.safeParse({ ...validSettings, thinkingMode })
            expect(result.success).toBe(true)
        }
    })

    it('từ chối mức suy luận không nằm trong danh sách', () => {
        const result = generationSettingsSchema.safeParse({
            ...validSettings,
            thinkingMode: 'high'
        })

        expect(result.success).toBe(false)
    })

    it('temperature là khoảng mở ở cận dưới và đóng ở cận trên', () => {
        expect(
            generationSettingsSchema.safeParse({
                ...validSettings,
                temperature: GENERATION_LIMITS.temperatureMinExclusive
            }).success
        ).toBe(false)
        expect(
            generationSettingsSchema.safeParse({
                ...validSettings,
                temperature: GENERATION_LIMITS.temperatureMax
            }).success
        ).toBe(true)
        expect(
            generationSettingsSchema.safeParse({
                ...validSettings,
                temperature: GENERATION_LIMITS.temperatureMax + 0.01
            }).success
        ).toBe(false)
    })

    it('top_p là khoảng mở ở cận dưới và đóng ở cận trên', () => {
        expect(
            generationSettingsSchema.safeParse({
                ...validSettings,
                topP: GENERATION_LIMITS.topPMinExclusive
            }).success
        ).toBe(false)
        expect(
            generationSettingsSchema.safeParse({
                ...validSettings,
                topP: GENERATION_LIMITS.topPMax
            }).success
        ).toBe(true)
        expect(
            generationSettingsSchema.safeParse({
                ...validSettings,
                topP: GENERATION_LIMITS.topPMax + 0.01
            }).success
        ).toBe(false)
    })

    it('max_tokens phải là số nguyên trong khoảng API cho phép', () => {
        expect(
            generationSettingsSchema.safeParse({
                ...validSettings,
                maxTokens: GENERATION_LIMITS.maxTokensMin
            }).success
        ).toBe(true)
        expect(
            generationSettingsSchema.safeParse({
                ...validSettings,
                maxTokens: GENERATION_LIMITS.maxTokensMax
            }).success
        ).toBe(true)

        for (const maxTokens of [
            GENERATION_LIMITS.maxTokensMin - 1,
            GENERATION_LIMITS.maxTokensMax + 1,
            100.5
        ]) {
            expect(
                generationSettingsSchema.safeParse({ ...validSettings, maxTokens }).success
            ).toBe(false)
        }
    })

    it('từ chối giá trị không phải số và field lạ', () => {
        const nonNumeric = generationSettingsSchema.safeParse({
            ...validSettings,
            temperature: '1'
        })
        expect(nonNumeric.success).toBe(false)
        if (nonNumeric.success) return
        expect(nonNumeric.error.issues[0]?.message).toBe('Temperature phải là số.')

        expect(generationSettingsSchema.safeParse({ ...validSettings, extra: true }).success).toBe(
            false
        )
    })

    it('báo lỗi tiếng Việt cho từng biên bị vi phạm', () => {
        const result = generationSettingsSchema.safeParse({
            ...validSettings,
            temperature: 0,
            topP: 2,
            maxTokens: 0
        })

        expect(result.success).toBe(false)
        if (result.success) return

        const messages = result.error.issues.map((issue) => issue.message)
        expect(messages).toContain('Temperature phải lớn hơn 0.')
        expect(messages).toContain(`Top P tối đa là ${GENERATION_LIMITS.topPMax}.`)
        expect(messages).toContain(`Max tokens tối thiểu là ${GENERATION_LIMITS.maxTokensMin}.`)
    })
})
