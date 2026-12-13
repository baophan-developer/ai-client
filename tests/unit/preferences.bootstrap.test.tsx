import { render, screen } from '@testing-library/react'
import { toast } from 'sonner'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AppSplash } from '@/app/AppSplash'
import { LAYOUT_MESSAGES } from '@/components/layout/layout.constants'
import {
    cancelPendingPreferencesSave,
    hydratePreferences,
    queuePreferencesSave
} from '@/features/settings/services/preferences.service'
import { useGenerationStore } from '@/features/settings/store/generation.store'
import { useThemeStore } from '@/features/settings/store/theme.store'
import { GENERATION_DEFAULTS } from '@/shared/constants/generation.constants'
import { STORAGE_LIMITS } from '@/shared/constants/storage.constants'
import { createDefaultPreferences } from '@/shared/validators/preferences.schema'
import { installMockApi } from '../mocks/api'

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

const CUSTOM_GENERATION = {
    thinkingMode: 'off' as const,
    temperature: 0.5,
    topP: 0.7,
    maxTokens: 512
}

describe('preferences bootstrap (Renderer)', () => {
    let api: ReturnType<typeof installMockApi>

    beforeEach(() => {
        vi.useFakeTimers()
        cancelPendingPreferencesSave()
        api = installMockApi()
        useGenerationStore.setState({ settings: { ...GENERATION_DEFAULTS } })
        useThemeStore.setState({ theme: 'light' })
        delete document.documentElement.dataset.theme
        vi.mocked(toast.error).mockClear()
        vi.mocked(toast.success).mockClear()
    })

    afterEach(() => {
        cancelPendingPreferencesSave()
        vi.useRealTimers()
    })

    it('nạp generation settings và theme trước khi trả về (không có frame sai theme)', async () => {
        api.getPreferences.mockResolvedValue({
            ok: true,
            data: { generationSettings: { ...CUSTOM_GENERATION }, theme: 'navy' }
        })

        const preferences = await hydratePreferences()

        expect(preferences.theme).toBe('navy')
        expect(useGenerationStore.getState().settings).toEqual(CUSTOM_GENERATION)
        expect(useThemeStore.getState().theme).toBe('navy')
        // Theme được áp lên document NGAY trong bootstrap, trước khi UI chính render.
        expect(document.documentElement.dataset.theme).toBe('navy')
        expect(document.documentElement.style.colorScheme).toBe('dark')
    })

    it('dùng mặc định khi Main trả lỗi', async () => {
        api.getPreferences.mockResolvedValue({
            ok: false,
            error: { code: 'STORAGE_READ_FAILED', message: 'không đọc được' }
        })

        const preferences = await hydratePreferences()

        expect(preferences).toEqual(createDefaultPreferences())
        expect(useGenerationStore.getState().settings).toEqual({ ...GENERATION_DEFAULTS })
        expect(document.documentElement.dataset.theme).toBe('light')
    })

    it('dùng mặc định khi quá thời gian chờ (Main treo)', async () => {
        api.getPreferences.mockReturnValue(new Promise(() => undefined))

        const pending = hydratePreferences()
        await vi.advanceTimersByTimeAsync(STORAGE_LIMITS.preferencesLoadTimeoutMs)
        const preferences = await pending

        expect(preferences).toEqual(createDefaultPreferences())
        expect(useThemeStore.getState().theme).toBe('light')
        expect(document.documentElement.dataset.theme).toBe('light')
    })

    it('gộp thay đổi theme và Generation settings thành một lần preferences:set', async () => {
        queuePreferencesSave({ theme: 'navy' })
        queuePreferencesSave({ generationSettings: { ...CUSTOM_GENERATION } })

        await vi.advanceTimersByTimeAsync(STORAGE_LIMITS.preferencesSaveDebounceMs)

        expect(api.setPreferences).toHaveBeenCalledTimes(1)
        expect(api.setPreferences).toHaveBeenCalledWith({
            theme: 'navy',
            generationSettings: { ...CUSTOM_GENERATION }
        })
    })

    it('chỉ báo toast lỗi khi ghi preferences thất bại, không hoàn tác giá trị trong bộ nhớ', async () => {
        useThemeStore.setState({ theme: 'navy' })
        api.setPreferences.mockResolvedValue({
            ok: false,
            error: { code: 'STORAGE_WRITE_FAILED', message: 'không ghi được' }
        })

        queuePreferencesSave({ theme: 'navy' })
        await vi.advanceTimersByTimeAsync(STORAGE_LIMITS.preferencesSaveDebounceMs)
        await vi.advanceTimersByTimeAsync(0)

        expect(toast.error).toHaveBeenCalledTimes(1)
        expect(toast.success).not.toHaveBeenCalled()
        expect(useThemeStore.getState().theme).toBe('navy')
    })

    it('hủy phần đang chờ thì không gửi gì xuống Main', async () => {
        queuePreferencesSave({ theme: 'navy' })
        cancelPendingPreferencesSave()

        await vi.advanceTimersByTimeAsync(STORAGE_LIMITS.preferencesSaveDebounceMs)

        expect(api.setPreferences).not.toHaveBeenCalled()
    })

    it('AppSplash là màn hình chờ tĩnh, không phải control giả', () => {
        render(<AppSplash />)

        expect(screen.getByText(LAYOUT_MESSAGES.splashLoading)).toBeInTheDocument()
        expect(screen.getByLabelText(LAYOUT_MESSAGES.splashLoading)).toHaveAttribute(
            'aria-busy',
            'true'
        )
        expect(screen.queryByRole('button')).not.toBeInTheDocument()
    })
})
