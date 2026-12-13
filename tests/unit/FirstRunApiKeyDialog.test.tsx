import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { toast } from 'sonner'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { CredentialStatus } from '@/shared/types/credential'
import { FirstRunApiKeyDialog } from '@/features/settings/components/FirstRunApiKeyDialog'
import { useCredentialStore } from '@/features/settings/store/credential.store'
import { installMockApi } from '../mocks/api'

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

const API_KEY = 'nvapi-test-key-123'

const CONFIGURED: CredentialStatus = {
    configured: true,
    secureStorageAvailable: true,
    updatedAt: '2026-01-02T03:04:05.000Z'
}

const NOT_CONFIGURED: CredentialStatus = { configured: false, secureStorageAvailable: true }

describe('FirstRunApiKeyDialog', () => {
    let api: ReturnType<typeof installMockApi>

    beforeEach(() => {
        api = installMockApi()
        useCredentialStore.setState({ status: null, isLoading: false, error: null })
        vi.mocked(toast.success).mockClear()
        vi.mocked(toast.error).mockClear()
    })

    it('mở hộp thoại khi chưa cấu hình API Key', async () => {
        api.getStatus.mockResolvedValue({ ok: true, data: NOT_CONFIGURED })

        render(<FirstRunApiKeyDialog />)

        expect(
            await screen.findByRole('dialog', { name: 'Chào mừng đến với MintCode AI' })
        ).toBeInTheDocument()
        expect(screen.getByLabelText('API Key (NVIDIA)')).toBeInTheDocument()
        expect(screen.getByRole('button', { name: 'Lưu Key & bắt đầu' })).toBeInTheDocument()
        expect(screen.getByRole('button', { name: 'Bỏ qua lần này' })).toBeInTheDocument()
    })

    it('gửi API Key khi nhấn Enter trong ô nhập và xóa key khỏi DOM', async () => {
        const user = userEvent.setup()
        api.getStatus.mockResolvedValue({ ok: true, data: NOT_CONFIGURED })
        api.set.mockResolvedValue({ ok: true, data: CONFIGURED })

        render(<FirstRunApiKeyDialog />)

        const input = await screen.findByLabelText('API Key (NVIDIA)')
        await user.type(input, `${API_KEY}{enter}`)

        await waitFor(() => expect(api.set).toHaveBeenCalledWith(API_KEY))
        await waitFor(() =>
            expect(screen.queryByRole('dialog', { name: /Chào mừng/ })).not.toBeInTheDocument()
        )
        // Sau khi lưu, key không còn trong DOM ở bất kỳ dạng nào.
        expect(document.body.textContent).not.toContain(API_KEY)
        expect(toast.success).toHaveBeenCalledWith('Đã lưu API Key.')
    })

    it('đóng hộp thoại khi bấm "Bỏ qua lần này" và không gửi key', async () => {
        const user = userEvent.setup()
        api.getStatus.mockResolvedValue({ ok: true, data: NOT_CONFIGURED })

        render(<FirstRunApiKeyDialog />)

        await user.click(await screen.findByRole('button', { name: 'Bỏ qua lần này' }))

        await waitFor(() =>
            expect(screen.queryByRole('dialog', { name: /Chào mừng/ })).not.toBeInTheDocument()
        )
        expect(api.set).not.toHaveBeenCalled()
    })

    it('không mở hộp thoại khi API Key đã được cấu hình', async () => {
        api.getStatus.mockResolvedValue({ ok: true, data: CONFIGURED })

        render(<FirstRunApiKeyDialog />)

        await waitFor(() => expect(useCredentialStore.getState().status).toEqual(CONFIGURED))
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })

    it('không mở hộp thoại khi thiếu kho mã hóa an toàn', async () => {
        api.getStatus.mockResolvedValue({
            ok: true,
            data: { configured: false, secureStorageAvailable: false }
        })

        render(<FirstRunApiKeyDialog />)

        await waitFor(() => expect(useCredentialStore.getState().status).not.toBeNull())
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })

    it('không mở hộp thoại khi đọc trạng thái thất bại', async () => {
        api.getStatus.mockResolvedValue({
            ok: false,
            error: { code: 'STORAGE_FAILURE', message: 'Không đọc được API Key đã lưu.' }
        })

        render(<FirstRunApiKeyDialog />)

        await waitFor(() =>
            expect(useCredentialStore.getState().error?.message).toBe(
                'Không đọc được API Key đã lưu.'
            )
        )
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })
})
