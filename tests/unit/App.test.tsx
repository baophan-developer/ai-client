import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'
import App from '@renderer/App'
import { useCredentialStore } from '@/features/settings/store/credential.store'
import { useThemeStore } from '@/features/settings/store/theme.store'
import { installMockApi } from '../mocks/api'

const CONFIGURED = {
    configured: true,
    secureStorageAvailable: true,
    updatedAt: '2026-01-02T03:04:05.000Z'
}

describe('App', () => {
    let api: ReturnType<typeof installMockApi>

    beforeEach(() => {
        api = installMockApi()
        api.getStatus.mockResolvedValue({ ok: true, data: CONFIGURED })
        useCredentialStore.setState({ status: null, isLoading: false, error: null })
        useThemeStore.setState({ theme: 'light' })
    })

    it('render header thương hiệu, trạng thái model và nút Cài đặt', async () => {
        render(<App />)

        expect(await screen.findByRole('link', { name: 'MintCode Agent' })).toBeInTheDocument()
        expect(screen.getByRole('link', { name: 'Cài đặt' })).toBeInTheDocument()
        expect(await screen.findByRole('status')).toHaveTextContent(
            'Nemotron 3 Ultra · Đã lưu khóa'
        )
    })

    it('điều hướng sang Cài đặt rồi quay lại Workspace', async () => {
        const user = userEvent.setup()
        render(<App />)

        await user.click(await screen.findByRole('link', { name: 'Cài đặt' }))

        expect(
            await screen.findByRole('heading', { name: 'Cài đặt hệ thống & Quản lý API Key' })
        ).toBeInTheDocument()
        expect(screen.getByRole('link', { name: 'Quay lại Workspace' })).toBeInTheDocument()

        await user.click(screen.getByRole('link', { name: 'Quay lại Workspace' }))

        expect(
            await screen.findByRole('heading', { name: 'Cuộc trò chuyện mới' })
        ).toBeInTheDocument()
        expect(screen.getByRole('link', { name: 'Cài đặt' })).toBeInTheDocument()
    })

    it('mở hộp thoại thiết lập lần đầu khi chưa có API Key', async () => {
        const user = userEvent.setup()
        api.getStatus.mockResolvedValue({
            ok: true,
            data: { configured: false, secureStorageAvailable: true }
        })

        render(<App />)

        expect(
            await screen.findByRole('dialog', { name: 'Chào mừng đến với MintCode AI' })
        ).toBeInTheDocument()

        await user.click(screen.getByRole('button', { name: 'Bỏ qua lần này' }))

        await waitFor(() =>
            expect(screen.queryByRole('dialog', { name: /Chào mừng/ })).not.toBeInTheDocument()
        )

        // "Bỏ qua" giữ hiệu lực khi chuyển route, không mở lại hộp thoại khi quay về Workspace.
        await user.click(screen.getByRole('link', { name: 'Cài đặt' }))
        await screen.findByRole('heading', { name: 'Cài đặt hệ thống & Quản lý API Key' })
        await user.click(screen.getByRole('link', { name: 'Quay lại Workspace' }))

        expect(
            await screen.findByRole('heading', { name: 'Cuộc trò chuyện mới' })
        ).toBeInTheDocument()
        expect(screen.queryByRole('dialog', { name: /Chào mừng/ })).not.toBeInTheDocument()
    })
})
