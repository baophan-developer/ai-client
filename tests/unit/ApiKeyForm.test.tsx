import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { toast } from 'sonner'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { CredentialStatus } from '@/shared/types/credential'
import { ApiKeyForm } from '@/features/settings/components/ApiKeyForm'
import { useCredentialStore } from '@/features/settings/store/credential.store'
import { installMockApi } from '../mocks/api'

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

const API_KEY = 'nvapi-abc123'

const CONFIGURED: CredentialStatus = {
    configured: true,
    secureStorageAvailable: true,
    updatedAt: '2026-01-02T03:04:05.000Z'
}

describe('ApiKeyForm', () => {
    let api: ReturnType<typeof installMockApi>

    beforeEach(() => {
        api = installMockApi()
        useCredentialStore.setState({ status: null, isLoading: false, error: null })
        vi.mocked(toast.success).mockClear()
        vi.mocked(toast.error).mockClear()
    })

    it('hiển thị ô nhập dạng password và tắt autocomplete', () => {
        render(<ApiKeyForm />)

        const input = screen.getByLabelText('NVIDIA API Key')
        expect(input).toHaveAttribute('type', 'password')
        expect(input).toHaveAttribute('autocomplete', 'off')
        expect(input).toHaveValue('')
    })

    it('hiện/ẩn nội dung đang gõ bằng nút con mắt', async () => {
        const user = userEvent.setup()
        render(<ApiKeyForm />)

        const input = screen.getByLabelText('NVIDIA API Key')
        await user.type(input, API_KEY)
        expect(input).toHaveAttribute('type', 'password')

        await user.click(screen.getByRole('button', { name: 'Hiện API Key' }))
        expect(input).toHaveAttribute('type', 'text')

        await user.click(screen.getByRole('button', { name: 'Ẩn API Key' }))
        expect(input).toHaveAttribute('type', 'password')
    })

    it('báo lỗi validation và không gửi key khi ô nhập để trống', async () => {
        const user = userEvent.setup()
        render(<ApiKeyForm />)

        await user.click(screen.getByRole('button', { name: 'Lưu API Key' }))

        expect(await screen.findByText('Vui lòng nhập API Key.')).toBeInTheDocument()
        expect(api.set).not.toHaveBeenCalled()
    })

    it('không gửi key khi chỉ nhập khoảng trắng', async () => {
        const user = userEvent.setup()
        render(<ApiKeyForm />)

        await user.type(screen.getByLabelText('NVIDIA API Key'), '    ')
        await user.click(screen.getByRole('button', { name: 'Lưu API Key' }))

        expect(await screen.findByText('Vui lòng nhập API Key.')).toBeInTheDocument()
        expect(api.set).not.toHaveBeenCalled()
    })

    it('báo lỗi khi key chứa khoảng trắng ở giữa', async () => {
        const user = userEvent.setup()
        render(<ApiKeyForm />)

        await user.type(screen.getByLabelText('NVIDIA API Key'), 'nvapi abc')
        await user.click(screen.getByRole('button', { name: 'Lưu API Key' }))

        expect(
            await screen.findByText('API Key không được chứa khoảng trắng hoặc ký tự điều khiển.')
        ).toBeInTheDocument()
        expect(api.set).not.toHaveBeenCalled()
    })

    it('gửi key, báo toast thành công và xóa ô nhập sau khi lưu', async () => {
        const user = userEvent.setup()
        const onSaved = vi.fn()
        api.set.mockResolvedValue({ ok: true, data: CONFIGURED })
        render(<ApiKeyForm onSaved={onSaved} />)

        const input = screen.getByLabelText('NVIDIA API Key')
        await user.type(input, API_KEY)
        await user.click(screen.getByRole('button', { name: 'Lưu API Key' }))

        await waitFor(() => expect(api.set).toHaveBeenCalledWith(API_KEY))
        // Key phải rời khỏi state của React và DOM ngay sau khi lưu.
        await waitFor(() => expect(input).toHaveValue(''))
        expect(toast.success).toHaveBeenCalledWith('Đã lưu API Key.')
        expect(onSaved).toHaveBeenCalledTimes(1)
    })

    it('báo toast lỗi và giữ nguyên ô nhập khi lưu thất bại', async () => {
        const user = userEvent.setup()
        api.set.mockResolvedValue({
            ok: false,
            error: {
                code: 'SECURE_STORAGE_UNAVAILABLE',
                message: 'Hệ thống không cung cấp kho mã hóa an toàn.'
            }
        })
        render(<ApiKeyForm />)

        const input = screen.getByLabelText('NVIDIA API Key')
        await user.type(input, API_KEY)
        await user.click(screen.getByRole('button', { name: 'Lưu API Key' }))

        await waitFor(() =>
            expect(toast.error).toHaveBeenCalledWith('Hệ thống không cung cấp kho mã hóa an toàn.')
        )
        expect(input).toHaveValue(API_KEY)
    })
})
