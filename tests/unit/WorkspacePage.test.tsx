import { render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it } from 'vitest'
import { WorkspaceLayout } from '@/components/layout/WorkspaceLayout'
import { WorkspacePage } from '@/app/WorkspacePage'
import { useCredentialStore } from '@/features/settings/store/credential.store'
import { installMockApi } from '../mocks/api'

function renderWorkspace(): void {
    render(
        <MemoryRouter initialEntries={['/']}>
            <Routes>
                <Route element={<WorkspaceLayout />}>
                    <Route index element={<WorkspacePage />} />
                </Route>
            </Routes>
        </MemoryRouter>
    )
}

describe('Workspace', () => {
    let api: ReturnType<typeof installMockApi>

    beforeEach(() => {
        api = installMockApi()
        useCredentialStore.setState({ status: null, isLoading: false, error: null })
    })

    it('render sidebar có session, thanh tiêu đề và vùng composer giữ chỗ, không có nút chat giả', async () => {
        api.getStatus.mockResolvedValue({
            ok: true,
            data: { configured: true, secureStorageAvailable: true }
        })

        renderWorkspace()

        expect(screen.getByRole('heading', { name: 'Sessions Chat' })).toBeInTheDocument()
        // D2: lần chạy đầu tiên tự tạo và mở một session (F5).
        expect(await screen.findByRole('button', { name: 'Tạo session mới' })).toBeInTheDocument()
        expect(
            await screen.findByRole('button', { name: 'Tùy chọn cho Cuộc trò chuyện mới' })
        ).toBeInTheDocument()
        expect((await screen.findAllByText('Cuộc trò chuyện mới')).length).toBeGreaterThan(0)
        expect(screen.getByText('Khu vực soạn tin nhắn')).toBeInTheDocument()
        expect(screen.getByText('Enter để gửi · Shift+Enter xuống dòng')).toBeInTheDocument()

        // Không render control chat giả khi F6 chưa làm.
        expect(screen.queryByRole('button', { name: /Gửi/ })).not.toBeInTheDocument()
        expect(screen.queryByRole('button', { name: /Dừng/ })).not.toBeInTheDocument()
    })

    it('mời mở Cài đặt khi chưa có API Key', async () => {
        api.getStatus.mockResolvedValue({
            ok: true,
            data: { configured: false, secureStorageAvailable: true }
        })

        renderWorkspace()

        expect(await screen.findByText('Chưa kết nối API Key')).toBeInTheDocument()
        expect(screen.getByRole('link', { name: 'Mở Cài đặt' })).toHaveAttribute(
            'href',
            '/settings'
        )
    })

    it('hiện trạng thái rỗng trung tính khi đã có API Key', async () => {
        api.getStatus.mockResolvedValue({
            ok: true,
            data: { configured: true, secureStorageAvailable: true }
        })

        renderWorkspace()

        expect(await screen.findByText('Chưa có cuộc trò chuyện nào')).toBeInTheDocument()
        expect(screen.queryByRole('link', { name: 'Mở Cài đặt' })).not.toBeInTheDocument()
    })

    it('cảnh báo khi hệ điều hành thiếu kho mã hóa an toàn', async () => {
        api.getStatus.mockResolvedValue({
            ok: true,
            data: { configured: false, secureStorageAvailable: false }
        })

        renderWorkspace()

        expect(await screen.findByText('Thiếu kho mã hóa an toàn')).toBeInTheDocument()
        expect(screen.getByRole('link', { name: 'Mở Cài đặt' })).toBeInTheDocument()
    })
})
