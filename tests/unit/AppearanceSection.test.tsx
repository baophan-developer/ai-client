import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { AppProviders } from '@/app/providers/AppProviders'
import { AppearanceSection } from '@/features/settings/components/AppearanceSection'
import { cancelPendingPreferencesSave } from '@/features/settings/services/preferences.service'
import { useThemeStore } from '@/features/settings/store/theme.store'
import { installMockApi } from '../mocks/api'

describe('AppearanceSection', () => {
    beforeEach(() => {
        installMockApi()
        useThemeStore.setState({ theme: 'light' })
        delete document.documentElement.dataset.theme
    })

    afterEach(() => {
        cancelPendingPreferencesSave()
    })

    it('mặc định chọn nền sáng và áp theme sáng lên document', async () => {
        render(
            <AppProviders>
                <AppearanceSection />
            </AppProviders>
        )

        expect(screen.getByRole('radio', { name: 'Nền sáng (Mặc định)' })).toBeChecked()
        expect(screen.getByRole('radio', { name: 'Navy Tối' })).not.toBeChecked()
        await waitFor(() => expect(document.documentElement.dataset.theme).toBe('light'))
    })

    it('đổi sang Navy Tối và cập nhật theme của document', async () => {
        const user = userEvent.setup()
        render(
            <AppProviders>
                <AppearanceSection />
            </AppProviders>
        )

        await user.click(screen.getByRole('radio', { name: 'Navy Tối' }))

        expect(useThemeStore.getState().theme).toBe('navy')
        await waitFor(() => expect(document.documentElement.dataset.theme).toBe('navy'))
        expect(screen.getByRole('radio', { name: 'Navy Tối' })).toBeChecked()
    })

    it('chọn theme bằng bàn phím', async () => {
        const user = userEvent.setup()
        render(
            <AppProviders>
                <AppearanceSection />
            </AppProviders>
        )

        const navyOption = screen.getByRole('radio', { name: 'Navy Tối' })
        navyOption.focus()
        await user.keyboard(' ')

        expect(useThemeStore.getState().theme).toBe('navy')
        expect(navyOption).toBeChecked()
    })
})
