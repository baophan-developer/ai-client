import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { toast } from 'sonner'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { CredentialStatusCard } from '@/features/settings/components/CredentialStatusCard'
import { SETTINGS_MESSAGES } from '@/features/settings/settings.constants'
import { useCredentialStore } from '@/features/settings/store/credential.store'
import type { ConnectionCheckReport } from '@/shared/types/ai'
import type { CredentialStatus } from '@/shared/types/credential'
import type { AppErrorCode, Result } from '@/shared/types/result'
import { ok } from '@/shared/utils/result'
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

describe('nút "Kiểm tra" trên thẻ API Key', () => {
    let api: ReturnType<typeof installMockApi>

    beforeEach(() => {
        api = installMockApi()
        useCredentialStore.setState({ status: null, isLoading: false, error: null })
        vi.clearAllMocks()
    })

    it('bị vô hiệu hóa khi chưa cấu hình API Key', async () => {
        api.getStatus.mockResolvedValue({ ok: true, data: NOT_CONFIGURED })

        render(<CredentialStatusCard />)

        const button = await screen.findByRole('button', {
            name: new RegExp(SETTINGS_MESSAGES.checkConnectionAction)
        })
        expect(button).toBeDisabled()
    })

    it('bị vô hiệu hóa khi thiếu kho mã hóa an toàn', async () => {
        api.getStatus.mockResolvedValue({ ok: true, data: SECURE_STORAGE_MISSING })

        render(<CredentialStatusCard />)

        const button = await screen.findByRole('button', {
            name: new RegExp(SETTINGS_MESSAGES.checkConnectionAction)
        })
        expect(button).toBeDisabled()
    })

    it('hiển thị trạng thái đang kiểm tra rồi kết quả thành công kèm độ trễ', async () => {
        const user = userEvent.setup()
        let complete: ((value: Result<ConnectionCheckReport>) => void) | null = null
        const pending = new Promise<Result<ConnectionCheckReport>>((resolve) => {
            complete = resolve
        })
        api.getStatus.mockResolvedValue({ ok: true, data: CONFIGURED })
        api.checkConnection.mockReturnValue(pending)
        render(<CredentialStatusCard />)

        await user.click(
            await screen.findByRole('button', {
                name: new RegExp(SETTINGS_MESSAGES.checkConnectionAction)
            })
        )

        expect(
            screen.getByRole('button', { name: SETTINGS_MESSAGES.checkConnectionRunning })
        ).toBeDisabled()

        await act(async () => {
            complete?.(ok({ latencyMs: 1234 }))
        })

        expect(await screen.findByText('Đã kết nối · 1,2 giây')).toBeInTheDocument()
        expect(toast.success).toHaveBeenCalledWith(
            SETTINGS_MESSAGES.checkConnectionSuccess('1,2 giây')
        )
    })

    it('chỉ chạy một lần kiểm tra dù người dùng bấm nhiều lần', async () => {
        const user = userEvent.setup()
        let complete: ((value: Result<ConnectionCheckReport>) => void) | null = null
        const pending = new Promise<Result<ConnectionCheckReport>>((resolve) => {
            complete = resolve
        })
        api.getStatus.mockResolvedValue({ ok: true, data: CONFIGURED })
        api.checkConnection.mockReturnValue(pending)
        render(<CredentialStatusCard />)

        const button = await screen.findByRole('button', {
            name: new RegExp(SETTINGS_MESSAGES.checkConnectionAction)
        })
        await user.click(button)
        await user.click(
            screen.getByRole('button', { name: SETTINGS_MESSAGES.checkConnectionRunning })
        )

        expect(api.checkConnection).toHaveBeenCalledTimes(1)

        await act(async () => {
            complete?.(ok({ latencyMs: 200 }))
        })
        expect(await screen.findByText('Đã kết nối · 0,2 giây')).toBeInTheDocument()
    })

    const errorCases: Array<{ code: AppErrorCode; message: string }> = [
        {
            code: 'AUTH_FAILED',
            message:
                'NVIDIA API Key không hợp lệ hoặc đã bị thu hồi. Kiểm tra lại key trong Cài đặt.'
        },
        {
            code: 'RATE_LIMITED',
            message: 'Đã chạm giới hạn số yêu cầu của NVIDIA API. Chờ một lát rồi thử lại.'
        },
        {
            code: 'NETWORK_ERROR',
            message: 'Không kết nối được NVIDIA API. Kiểm tra mạng rồi thử lại.'
        }
    ]

    it.each(errorCases)('hiển thị message riêng cho mã lỗi $code', async ({ code, message }) => {
        const user = userEvent.setup()
        api.getStatus.mockResolvedValue({ ok: true, data: CONFIGURED })
        api.checkConnection.mockResolvedValue({ ok: false, error: { code, message } })
        render(<CredentialStatusCard />)

        await user.click(
            await screen.findByRole('button', {
                name: new RegExp(SETTINGS_MESSAGES.checkConnectionAction)
            })
        )

        expect(await screen.findByRole('alert')).toHaveTextContent(message)
        expect(toast.error).toHaveBeenCalledWith(message)
    })

    it('không hiển thị API Key hoặc header xác thực ở bất kỳ trạng thái nào', async () => {
        const user = userEvent.setup()
        api.getStatus.mockResolvedValue({ ok: true, data: CONFIGURED })
        api.checkConnection.mockResolvedValue({ ok: true, data: { latencyMs: 900 } })
        render(<CredentialStatusCard />)

        await user.click(
            await screen.findByRole('button', {
                name: new RegExp(SETTINGS_MESSAGES.checkConnectionAction)
            })
        )
        await screen.findByText(/Đã kết nối/)

        expect(document.body.textContent).not.toContain('Bearer')
        expect(document.body.textContent).not.toContain('nvapi-')
    })
})
