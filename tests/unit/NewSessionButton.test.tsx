import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { NewSessionButton } from '@/features/sessions/components/NewSessionButton'
import { SESSIONS_MESSAGES } from '@/features/sessions/sessions.constants'
import { resetSessionsForTests, useSessionStore } from '@/features/sessions/store/session.store'
import { resetSessionsSubscriptionForTests } from '@/features/sessions/services/session.subscription'
import { installMockApi } from '../mocks/api'

const AT = '2026-01-02T03:04:05.000Z'
const ID_A = '11111111-1111-4111-8111-111111111111'
const ID_B = '22222222-2222-4222-8222-222222222222'

describe('NewSessionButton', () => {
    let api: ReturnType<typeof installMockApi>

    beforeEach(() => {
        api = installMockApi()
        resetSessionsForTests()
        resetSessionsSubscriptionForTests()
        api.getStorageStatus.mockResolvedValue({
            ok: true,
            data: { readOnly: false, writeHealthy: true, notices: [] }
        })
    })

    afterEach(() => {
        resetSessionsForTests()
        resetSessionsSubscriptionForTests()
    })

    it('D3: session đang mở rỗng thì không tạo thêm và chuyển focus vào ô soạn tin nhắn', async () => {
        const user = userEvent.setup()
        useSessionStore.setState({
            sessions: [{ id: ID_A, title: 'Rỗng', createdAt: AT, updatedAt: AT, messageCount: 0 }],
            activeSessionId: ID_A,
            phase: 'ready'
        })

        render(
            <>
                <div id="chat-composer-slot" data-slot="composer">
                    <input data-composer-input aria-label="Soạn tin nhắn" />
                </div>
                <NewSessionButton />
            </>
        )

        await user.click(screen.getByRole('button', { name: SESSIONS_MESSAGES.newSessionLabel }))

        expect(api.createSession).not.toHaveBeenCalled()
        expect(screen.getByLabelText('Soạn tin nhắn')).toHaveFocus()
    })

    it('tạo session mới khi session đang mở đã có tin nhắn', async () => {
        const user = userEvent.setup()
        useSessionStore.setState({
            sessions: [
                { id: ID_A, title: 'Có tin nhắn', createdAt: AT, updatedAt: AT, messageCount: 3 }
            ],
            activeSessionId: ID_A,
            phase: 'ready'
        })
        api.createSession.mockResolvedValue({
            ok: true,
            data: {
                session: {
                    id: ID_B,
                    title: SESSIONS_MESSAGES.newSession,
                    createdAt: AT,
                    updatedAt: AT,
                    messageCount: 0
                }
            }
        })

        render(<NewSessionButton />)
        await user.click(screen.getByRole('button', { name: SESSIONS_MESSAGES.newSessionLabel }))

        await waitFor(() => expect(api.createSession).toHaveBeenCalledTimes(1))
    })

    it('bị khóa khi kho chỉ đọc, kèm giải thích', async () => {
        api.getStorageStatus.mockResolvedValue({
            ok: true,
            data: { readOnly: true, writeHealthy: true, notices: [] }
        })

        render(<NewSessionButton />)

        const button = screen.getByRole('button', { name: SESSIONS_MESSAGES.newSessionLabel })
        await waitFor(() => expect(button).toBeDisabled())
        expect(button).toHaveAttribute('title', SESSIONS_MESSAGES.readOnlyNote)
    })

    it('bị khóa khi lần ghi gần nhất thất bại', async () => {
        api.getStorageStatus.mockResolvedValue({
            ok: true,
            data: { readOnly: false, writeHealthy: false, notices: [] }
        })

        render(<NewSessionButton />)

        const button = screen.getByRole('button', { name: SESSIONS_MESSAGES.newSessionLabel })
        await waitFor(() => expect(button).toBeDisabled())
        expect(button).toHaveAttribute('title', SESSIONS_MESSAGES.writeFailingNote)
    })
})
