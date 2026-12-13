import { render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it } from 'vitest'
import { WorkspaceLayout } from '@/components/layout/WorkspaceLayout'
import { WorkspacePage } from '@/app/WorkspacePage'
import { resetChatForTests } from '@/features/chat/store/chat.store'
import { resetChatSubscriptionForTests } from '@/features/chat/services/chat.subscription'
import { resetSessionsForTests } from '@/features/sessions/store/session.store'
import { resetSessionsSubscriptionForTests } from '@/features/sessions/services/session.subscription'
import { useCredentialStore } from '@/features/settings/store/credential.store'
import { CHAT_MESSAGES } from '@/features/chat/chat.constants'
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
        resetSessionsForTests()
        resetSessionsSubscriptionForTests()
        resetChatForTests()
        resetChatSubscriptionForTests()
        useCredentialStore.setState({ status: null, isLoading: false, error: null })
    })

    it('render sidebar có session, tiêu đề và composer thật của F6', async () => {
        api.getStatus.mockResolvedValue({
            ok: true,
            data: { configured: true, secureStorageAvailable: true }
        })

        renderWorkspace()

        expect(screen.getByRole('heading', { name: 'Sessions Chat' })).toBeInTheDocument()
        expect(await screen.findByRole('button', { name: 'Tạo session mới' })).toBeInTheDocument()
        expect(
            await screen.findByRole('button', { name: 'Tùy chọn cho Cuộc trò chuyện mới' })
        ).toBeInTheDocument()

        // Composer thật: textarea có nhãn, gợi ý phím tắt, nút gửi (chưa bật vì ô rỗng).
        const textarea = await screen.findByLabelText(CHAT_MESSAGES.inputLabel)
        expect(textarea).toBeInTheDocument()
        expect(screen.getByText(CHAT_MESSAGES.inputHint)).toBeInTheDocument()
        expect(screen.getByRole('button', { name: CHAT_MESSAGES.send })).toBeDisabled()
        expect(screen.queryByRole('button', { name: CHAT_MESSAGES.stop })).not.toBeInTheDocument()
    })

    it('mời mở Cài đặt và khóa composer khi chưa có API Key', async () => {
        api.getStatus.mockResolvedValue({
            ok: true,
            data: { configured: false, secureStorageAvailable: true }
        })

        renderWorkspace()

        expect(await screen.findByText(CHAT_MESSAGES.noKeyTitle)).toBeInTheDocument()
        expect(screen.getByRole('link', { name: CHAT_MESSAGES.openSettings })).toHaveAttribute(
            'href',
            '/settings'
        )
        expect(await screen.findByLabelText(CHAT_MESSAGES.inputLabel)).toBeDisabled()
    })

    it('hiện trạng thái rỗng khi session chưa có tin nhắn', async () => {
        api.getStatus.mockResolvedValue({
            ok: true,
            data: { configured: true, secureStorageAvailable: true }
        })

        renderWorkspace()

        expect(await screen.findByText(CHAT_MESSAGES.emptyTitle)).toBeInTheDocument()
        expect(
            screen.queryByRole('link', { name: CHAT_MESSAGES.openSettings })
        ).not.toBeInTheDocument()
    })

    it('cảnh báo khi hệ điều hành thiếu kho mã hóa an toàn', async () => {
        api.getStatus.mockResolvedValue({
            ok: true,
            data: { configured: false, secureStorageAvailable: false }
        })

        renderWorkspace()

        expect(await screen.findByText(CHAT_MESSAGES.secureStorageTitle)).toBeInTheDocument()
        expect(screen.getByRole('link', { name: CHAT_MESSAGES.openSettings })).toBeInTheDocument()
        expect(await screen.findByLabelText(CHAT_MESSAGES.inputLabel)).toBeDisabled()
    })
})
