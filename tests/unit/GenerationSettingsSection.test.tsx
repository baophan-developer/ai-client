import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { toast } from 'sonner'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { GENERATION_DEFAULTS } from '@/shared/constants/generation.constants'
import { GenerationSettingsSection } from '@/features/settings/components/GenerationSettingsSection'
import { cancelPendingPreferencesSave } from '@/features/settings/services/preferences.service'
import { SETTINGS_MESSAGES } from '@/features/settings/settings.constants'
import { useGenerationStore } from '@/features/settings/store/generation.store'
import { installMockApi } from '../mocks/api'

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

describe('GenerationSettingsSection', () => {
    beforeEach(() => {
        installMockApi()
        useGenerationStore.setState({ settings: { ...GENERATION_DEFAULTS } })
        vi.mocked(toast.success).mockClear()
        vi.mocked(toast.error).mockClear()
    })

    afterEach(() => {
        cancelPendingPreferencesSave()
    })

    it('hiển thị thiết lập hiện tại của store', () => {
        render(<GenerationSettingsSection />)

        expect(screen.getByLabelText(SETTINGS_MESSAGES.temperatureLabel)).toHaveValue(1)
        expect(screen.getByLabelText(SETTINGS_MESSAGES.topPLabel)).toHaveValue(0.95)
        expect(screen.getByLabelText(SETTINGS_MESSAGES.maxTokensLabel)).toHaveValue(16_384)
        expect(screen.getByRole('radio', { name: /Bật/ })).toBeChecked()
    })

    it('hiển thị lỗi tiếng Việt và không ghi store khi temperature không hợp lệ', async () => {
        const user = userEvent.setup()
        render(<GenerationSettingsSection />)

        const input = screen.getByLabelText(SETTINGS_MESSAGES.temperatureLabel)
        await user.clear(input)
        await user.type(input, '0')
        await user.click(
            screen.getByRole('button', { name: SETTINGS_MESSAGES.saveGenerationAction })
        )

        expect(await screen.findByText('Temperature phải lớn hơn 0.')).toBeInTheDocument()
        expect(useGenerationStore.getState().settings.temperature).toBe(1)
        expect(toast.success).not.toHaveBeenCalled()
    })

    it('báo lỗi khi ô số bị để trống', async () => {
        const user = userEvent.setup()
        render(<GenerationSettingsSection />)

        await user.clear(screen.getByLabelText(SETTINGS_MESSAGES.maxTokensLabel))
        await user.click(
            screen.getByRole('button', { name: SETTINGS_MESSAGES.saveGenerationAction })
        )

        expect(await screen.findByText('Max tokens phải là số.')).toBeInTheDocument()
        expect(useGenerationStore.getState().settings.maxTokens).toBe(16_384)
    })

    it('lưu thiết lập hợp lệ vào store và báo toast', async () => {
        const user = userEvent.setup()
        render(<GenerationSettingsSection />)

        const maxTokens = screen.getByLabelText(SETTINGS_MESSAGES.maxTokensLabel)
        await user.clear(maxTokens)
        await user.type(maxTokens, '512')
        await user.click(screen.getByRole('radio', { name: /Tắt/ }))
        await user.click(
            screen.getByRole('button', { name: SETTINGS_MESSAGES.saveGenerationAction })
        )

        await waitFor(() =>
            expect(useGenerationStore.getState().settings).toEqual({
                thinkingMode: 'off',
                temperature: 1,
                topP: 0.95,
                maxTokens: 512
            })
        )
        expect(toast.success).toHaveBeenCalledWith(SETTINGS_MESSAGES.generationSaved)
    })

    it('"Khôi phục mặc định" đưa form về mặc định nhưng chưa ghi vào store', async () => {
        const user = userEvent.setup()
        useGenerationStore.setState({
            settings: { thinkingMode: 'medium', temperature: 0.2, topP: 0.3, maxTokens: 64 }
        })
        render(<GenerationSettingsSection />)

        expect(screen.getByLabelText(SETTINGS_MESSAGES.temperatureLabel)).toHaveValue(0.2)

        await user.click(
            screen.getByRole('button', { name: SETTINGS_MESSAGES.resetGenerationAction })
        )

        expect(screen.getByLabelText(SETTINGS_MESSAGES.temperatureLabel)).toHaveValue(1)
        expect(screen.getByLabelText(SETTINGS_MESSAGES.topPLabel)).toHaveValue(0.95)
        expect(screen.getByLabelText(SETTINGS_MESSAGES.maxTokensLabel)).toHaveValue(16_384)
        expect(screen.getByRole('radio', { name: /Bật/ })).toBeChecked()
        // Store chỉ đổi khi người dùng bấm lưu.
        expect(useGenerationStore.getState().settings.maxTokens).toBe(64)
    })

    it('hiển thị gợi ý và giới hạn cho từng tham số', () => {
        render(<GenerationSettingsSection />)

        expect(screen.getByText(SETTINGS_MESSAGES.temperatureHelp)).toBeInTheDocument()
        expect(screen.getByText(SETTINGS_MESSAGES.topPHelp)).toBeInTheDocument()
        expect(screen.getByText(SETTINGS_MESSAGES.maxTokensHelp)).toBeInTheDocument()
        expect(screen.getByLabelText(SETTINGS_MESSAGES.maxTokensLabel)).toHaveAttribute(
            'max',
            '32768'
        )
    })
})
