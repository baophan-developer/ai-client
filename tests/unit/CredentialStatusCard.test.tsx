import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { toast } from 'sonner'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { CredentialStatus } from '@/shared/types/credential'
import { CredentialStatusCard } from '@/features/settings/components/CredentialStatusCard'
import { SETTINGS_MESSAGES } from '@/features/settings/settings.constants'
import { useCredentialStore } from '@/features/settings/store/credential.store'
import { installMockApi } from '../mocks/api'

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

const CONFIGURED: CredentialStatus = {
    configured: true,
    secureStorageAvailable: true,
    updatedAt: '2026-01-02T03:04:05.000Z'
}

const NOT_CONFIGURED: CredentialStatus = { configured: false, secureStorageAvailable: true }

const SECURE_STORAGE_MISSING: CredentialStatus = {
    configured: false,
    secureStorageAvailable: false
}

describe('CredentialStatusCard', () => {
    let api: ReturnType<typeof installMockApi>

    beforeEach(() => {
        api = installMockApi()
        useCredentialStore.setState({ status: null, isLoading: false, error: null })
        vi.mocked(toast.success).mockClear()
        vi.mocked(toast.error).mockClear()
    })

    it('hiển thị trạng thái đã cấu hình, mặt nạ cố định và ngày cập nhật', async () => {
        api.getStatus.mockResolvedValue({ ok: true, data: CONFIGURED })

        render(<CredentialStatusCard onEditKey={vi.fn()} />)

        expect(await screen.findByRole('status')).toHaveTextContent('API Key đã cấu hình')
        expect(screen.getByText(/Cập nhật/)).toHaveTextContent('02/01/2026')
        // Mặt nạ là hằng số chung, không suy ra từ ký tự/độ dài của key.
        expect(screen.getByText(SETTINGS_MESSAGES.keyMask)).toBeInTheDocument()
        expect(screen.getByRole('button', { name: 'Xóa Key' })).toBeInTheDocument()
        expect(screen.getByRole('button', { name: 'Thay Key' })).toBeInTheDocument()
        expect(document.body).not.toHaveTextContent(/nvapi-|sk-ant|sk-proj/)
    })

    it('gọi onEditKey khi bấm "Thay Key"', async () => {
        const user = userEvent.setup()
        const onEditKey = vi.fn()
        api.getStatus.mockResolvedValue({ ok: true, data: CONFIGURED })

        render(<CredentialStatusCard onEditKey={onEditKey} />)

        await user.click(await screen.findByRole('button', { name: 'Thay Key' }))

        expect(onEditKey).toHaveBeenCalledTimes(1)
    })

    it('hiển thị trạng thái chưa cấu hình, không có mặt nạ hay nút xóa', async () => {
        api.getStatus.mockResolvedValue({ ok: true, data: NOT_CONFIGURED })

        render(<CredentialStatusCard />)

        expect(await screen.findByRole('status')).toHaveTextContent('Chưa có API Key')
        expect(screen.queryByRole('button', { name: 'Xóa Key' })).not.toBeInTheDocument()
        expect(screen.queryByRole('button', { name: 'Thay Key' })).not.toBeInTheDocument()
        expect(screen.queryByText(SETTINGS_MESSAGES.keyMask)).not.toBeInTheDocument()
    })

    it('giải thích và cảnh báo khi hệ điều hành thiếu kho mã hóa an toàn', async () => {
        api.getStatus.mockResolvedValue({ ok: true, data: SECURE_STORAGE_MISSING })

        render(<CredentialStatusCard />)

        expect(await screen.findByRole('status')).toHaveTextContent('Thiếu kho mã hóa')
        expect(screen.getByRole('alert')).toHaveTextContent(
            /Hệ điều hành không cung cấp kho lưu trữ mã hóa an toàn/
        )
    })

    it('hiển thị lỗi đọc trạng thái dưới dạng inline', async () => {
        api.getStatus.mockResolvedValue({
            ok: false,
            error: { code: 'STORAGE_FAILURE', message: 'Không đọc được API Key đã lưu.' }
        })

        render(<CredentialStatusCard />)

        expect(await screen.findByText('Không đọc được API Key đã lưu.')).toBeInTheDocument()
    })

    it('yêu cầu xác nhận rồi mới xóa key', async () => {
        const user = userEvent.setup()
        api.getStatus.mockResolvedValue({ ok: true, data: CONFIGURED })
        api.clear.mockResolvedValue({ ok: true, data: NOT_CONFIGURED })
        render(<CredentialStatusCard />)

        await user.click(await screen.findByRole('button', { name: 'Xóa Key' }))

        expect(await screen.findByRole('alertdialog')).toBeInTheDocument()
        expect(api.clear).not.toHaveBeenCalled()

        await user.click(screen.getByRole('button', { name: 'Thu hồi' }))

        await waitFor(() => expect(api.clear).toHaveBeenCalledTimes(1))
        expect(toast.success).toHaveBeenCalledWith('Đã thu hồi API Key.')
    })

    it('không xóa key khi người dùng hủy hộp thoại', async () => {
        const user = userEvent.setup()
        api.getStatus.mockResolvedValue({ ok: true, data: CONFIGURED })
        render(<CredentialStatusCard />)

        await user.click(await screen.findByRole('button', { name: 'Xóa Key' }))
        await user.click(await screen.findByRole('button', { name: 'Giữ lại' }))

        expect(api.clear).not.toHaveBeenCalled()
    })

    it('báo toast lỗi khi xóa thất bại', async () => {
        const user = userEvent.setup()
        api.getStatus.mockResolvedValue({ ok: true, data: CONFIGURED })
        api.clear.mockResolvedValue({
            ok: false,
            error: { code: 'STORAGE_FAILURE', message: 'Không xóa được API Key.' }
        })
        render(<CredentialStatusCard />)

        await user.click(await screen.findByRole('button', { name: 'Xóa Key' }))
        await user.click(screen.getByRole('button', { name: 'Thu hồi' }))

        await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Không xóa được API Key.'))
    })
})
