import { beforeEach, describe, expect, it } from 'vitest'
import { GENERATION_DEFAULTS } from '@/shared/constants/generation.constants'
import {
    getGenerationSettings,
    selectGenerationSettings,
    useGenerationStore
} from '@/features/settings/store/generation.store'

describe('generation store', () => {
    beforeEach(() => {
        useGenerationStore.setState({ settings: { ...GENERATION_DEFAULTS } })
    })

    it('khởi tạo bằng giá trị mặc định của model', () => {
        expect(getGenerationSettings()).toEqual({
            thinkingMode: 'on',
            temperature: 1,
            topP: 0.95,
            maxTokens: 16_384
        })
    })

    it('ghi thiết lập mới', () => {
        useGenerationStore.getState().setSettings({
            thinkingMode: 'off',
            temperature: 0.3,
            topP: 0.5,
            maxTokens: 512
        })

        expect(selectGenerationSettings(useGenerationStore.getState())).toEqual({
            thinkingMode: 'off',
            temperature: 0.3,
            topP: 0.5,
            maxTokens: 512
        })
    })

    it('khôi phục về mặc định', () => {
        useGenerationStore.getState().setSettings({
            thinkingMode: 'medium',
            temperature: 0.1,
            topP: 0.1,
            maxTokens: 1
        })

        useGenerationStore.getState().resetSettings()

        expect(getGenerationSettings()).toEqual({ ...GENERATION_DEFAULTS })
    })

    it('không chia sẻ object với caller (tránh sửa store ngoài ý muốn)', () => {
        const next = { thinkingMode: 'off' as const, temperature: 0.4, topP: 0.4, maxTokens: 64 }
        useGenerationStore.getState().setSettings(next)
        next.temperature = 0.9

        expect(getGenerationSettings().temperature).toBe(0.4)
    })
})
