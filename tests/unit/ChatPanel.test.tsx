import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it } from 'vitest'
import { ChatPanel } from '@/features/chat/components/ChatPanel'
import { CHAT_MESSAGES, chatErrorMessage } from '@/features/chat/chat.constants'
import { resetChatForTests } from '@/features/chat/store/chat.store'
import { resetChatSubscriptionForTests } from '@/features/chat/services/chat.subscription'
import { useSessionStore } from '@/features/sessions/store/session.store'
import { resetSessionsForTests } from '@/features/sessions/store/session.store'
import { resetSessionsSubscriptionForTests } from '@/features/sessions/services/session.subscription'
import { useCredentialStore } from '@/features/settings/store/credential.store'
import { useStorageState } from '@/features/storage/store/storage.store'
import type { ChatStreamEvent } from '@/shared/types/chat'
import type {
    SessionIndexEntry,
    StoredMessage,
    StoredSession
} from '@/shared/validators/session.schema'
import { installMockApi } from '../mocks/api'

const SESSION_ID = '11111111-1111-4111-8111-111111111111'
const ASSISTANT_ID = '22222222-2222-4222-8222-222222222222'
const AT = '2026-01-02T03:04:05.000Z'

/** Tin nhắn mẫu. */
function message(overrides: Partial<StoredMessage> = {}): StoredMessage {
    return {
        id: '33333333-3333-4333-8333-333333333333',
        role: 'assistant',
        content: 'Trả lời',
        status: 'complete',
        createdAt: AT,
        ...overrides
    }
}

/** Session đã lưu. */
function storedSession(messages: StoredMessage[], title = 'Hội thoại'): StoredSession {
    return {
        schemaVersion: 1,
        id: SESSION_ID,
        title,
        createdAt: AT,
        updatedAt: AT,
        messages
    }
}

/** Entry trong index. */
function indexEntry(messageCount = 0): SessionIndexEntry {
    return {
        id: SESSION_ID,
        title: 'Hội thoại',
        createdAt: AT,
        updatedAt: AT,
        messageCount
    }
}

/** Cấu hình session đang mở và render panel. */
function setup(
    options: {
        messages?: StoredMessage[]
        title?: string
        storageReadOnly?: boolean
        writeHealthy?: boolean
    } = {}
): ReturnType<typeof installMockApi> {
    const api = installMockApi()

    api.getStatus.mockResolvedValue({
        ok: true,
        data: { configured: true, secureStorageAvailable: true }
    })
    api.getSession.mockResolvedValue({
        ok: true,
        data: { session: storedSession(options.messages ?? [], options.title) }
    })
    api.getStorageStatus.mockResolvedValue({
        ok: true,
        data: {
            readOnly: options.storageReadOnly ?? false,
            writeHealthy: options.writeHealthy ?? true,
            notices: []
        }
    })
    useSessionStore.setState({
        sessions: [indexEntry(options.messages?.length ?? 0)],
        activeSessionId: SESSION_ID,
        phase: 'ready',
        error: null,
        isCreating: false
    })
    useCredentialStore.setState({
        status: { configured: true, secureStorageAvailable: true },
        isLoading: false,
        error: null
    })
    useStorageState.setState({
        status: {
            readOnly: options.storageReadOnly ?? false,
            writeHealthy: options.writeHealthy ?? true,
            notices: []
        },
        isLoading: false
    })

    render(
        <MemoryRouter>
            <ChatPanel />
        </MemoryRouter>
    )

    return api
}

/** Phát sự kiện chat trong act và chờ nhịp flush 16ms. */
async function emit(api: ReturnType<typeof installMockApi>, event: ChatStreamEvent): Promise<void> {
    await act(async () => {
        api.emitChatEvent(event)
        await new Promise((resolve) => setTimeout(resolve, 25))
    })
}

/** Sự kiện cơ bản. */
function event(
    type: ChatStreamEvent['type'],
    seq: number,
    overrides: Partial<ChatStreamEvent> = {}
): ChatStreamEvent {
    return {
        requestId: 'request-1',
        seq,
        type,
        sessionId: SESSION_ID,
        messageId: ASSISTANT_ID,
        ...overrides
    } as ChatStreamEvent
}

/** Bấm gửi và trả dữ liệu submit mẫu. */
async function sendMessage(
    api: ReturnType<typeof installMockApi>,
    text: string,
    submitData?: Record<string, unknown>
): Promise<void> {
    api.submitChat.mockResolvedValue({
        ok: true,
        data: {
            userMessage: {
                id: '44444444-4444-4444-8444-444444444444',
                role: 'user',
                content: text,
                status: 'complete',
                createdAt: AT
            },
            assistantMessage: message({ id: ASSISTANT_ID, content: '', status: 'streaming' }),
            requestId: 'request-1',
            historyTruncated: false,
            ...submitData
        }
    })

    const user = userEvent.setup()
    const textarea = await screen.findByLabelText(CHAT_MESSAGES.inputLabel)
    await user.type(textarea, text)
    await user.click(screen.getByRole('button', { name: CHAT_MESSAGES.send }))
}

describe('ChatPanel', () => {
    beforeEach(() => {
        resetSessionsForTests()
        resetSessionsSubscriptionForTests()
        resetChatForTests()
        resetChatSubscriptionForTests()
        useCredentialStore.setState({ status: null, isLoading: false, error: null })
        useStorageState.setState({ status: null, isLoading: false })
    })

    it('hiển thị tin nhắn đã lưu và trạng thái sẵn sàng', async () => {
        setup({
            messages: [
                message({ id: 'u1', role: 'user', content: 'Câu hỏi' }),
                message({ id: 'a1', content: 'Trả lời', reasoning: 'Suy luận' })
            ]
        })

        expect(await screen.findByText('Câu hỏi')).toBeInTheDocument()
        expect(screen.getByText('Trả lời')).toBeInTheDocument()
        expect(screen.getByText(CHAT_MESSAGES.statusReady)).toBeInTheDocument()
        expect(
            screen.getByRole('button', { name: CHAT_MESSAGES.thinkingToggle })
        ).toBeInTheDocument()
    })

    it('gửi tin nhắn, hiện câu trả lời stream và kết thúc', async () => {
        const api = setup()

        await sendMessage(api, 'Xin chào')

        expect(await screen.findByText('Xin chào')).toBeInTheDocument()
        expect(api.submitChat).toHaveBeenCalledWith({ sessionId: SESSION_ID, text: 'Xin chào' })
        expect(screen.getByRole('button', { name: CHAT_MESSAGES.stop })).toBeInTheDocument()
        expect(screen.getByText(CHAT_MESSAGES.statusStreaming)).toBeInTheDocument()

        await emit(api, event('started', 0))
        await emit(api, event('delta', 1, { content: 'Chào ' }))
        await emit(api, event('delta', 2, { content: 'bạn' }))

        expect(await screen.findByText('Chào bạn')).toBeInTheDocument()

        await emit(api, event('done', 3, { finishReason: 'stop' }))

        await waitFor(() =>
            expect(
                screen.queryByRole('button', { name: CHAT_MESSAGES.stop })
            ).not.toBeInTheDocument()
        )
        expect(screen.getByText(CHAT_MESSAGES.statusReady)).toBeInTheDocument()
    })

    it('dừng câu trả lời: nút Dừng gọi abort và tin nhắn chuyển interrupted', async () => {
        const api = setup()
        api.abortChat.mockResolvedValue({ ok: true, data: { aborted: true } })

        await sendMessage(api, 'Xin chào')
        await emit(api, event('delta', 1, { content: 'Một nửa' }))

        const user = userEvent.setup()
        await user.click(screen.getByRole('button', { name: CHAT_MESSAGES.stop }))
        await emit(api, event('aborted', 2))

        expect(api.abortChat).toHaveBeenCalledWith({ sessionId: SESSION_ID })
        expect(await screen.findByText(CHAT_MESSAGES.interrupted)).toBeInTheDocument()
        expect(screen.getByText('Một nửa')).toBeInTheDocument()
        expect(screen.getByRole('button', { name: CHAT_MESSAGES.retry })).toBeInTheDocument()
    })

    it('hiện banner lỗi và thử lại câu trả lời cuối', async () => {
        const api = setup({
            messages: [
                message({ id: 'u1', role: 'user', content: 'Câu hỏi' }),
                message({
                    id: 'a1',
                    content: '',
                    status: 'error',
                    error: { code: 'NETWORK_ERROR' }
                })
            ]
        })
        api.retryChat.mockResolvedValue({
            ok: true,
            data: {
                assistantMessage: message({ id: 'a1', content: '', status: 'streaming' }),
                requestId: 'request-2',
                historyTruncated: false
            }
        })

        expect(await screen.findByRole('alert')).toHaveTextContent(
            chatErrorMessage('NETWORK_ERROR')
        )

        const user = userEvent.setup()
        await user.click(screen.getByRole('button', { name: CHAT_MESSAGES.retry }))

        expect(api.retryChat).toHaveBeenCalledWith({ sessionId: SESSION_ID })
        expect(await screen.findByLabelText(CHAT_MESSAGES.streamingLabel)).toBeInTheDocument()
        expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    })

    it('hiện ghi chú lịch sử bị cắt sau khi gửi và cho đóng', async () => {
        const api = setup()

        await sendMessage(api, 'Xin chào', { historyTruncated: true })

        expect(await screen.findByText(CHAT_MESSAGES.historyTruncatedNote)).toBeInTheDocument()

        const user = userEvent.setup()
        await user.click(screen.getByRole('button', { name: CHAT_MESSAGES.dismissNote }))
        expect(screen.queryByText(CHAT_MESSAGES.historyTruncatedNote)).not.toBeInTheDocument()
    })

    it('Thinking tự mở khi đang suy nghĩ và tự thu gọn khi có nội dung', async () => {
        const api = setup()

        await sendMessage(api, 'Xin chào')
        await emit(api, event('delta', 1, { reasoning: 'Đang nghĩ' }))

        expect(await screen.findByText(CHAT_MESSAGES.thinkingActive)).toBeInTheDocument()
        expect(screen.getByText('Đang nghĩ')).toBeInTheDocument()

        await emit(api, event('delta', 2, { content: 'Bắt đầu trả lời' }))

        await waitFor(() =>
            expect(screen.getByText(CHAT_MESSAGES.thinkingDone)).toBeInTheDocument()
        )
        expect(screen.queryByText('Đang nghĩ')).not.toBeInTheDocument()
    })

    it('khóa composer và hiện lý do khi kho chỉ đọc', async () => {
        setup({
            messages: [message({ id: 'u1', role: 'user', content: 'Câu hỏi' })],
            storageReadOnly: true
        })

        expect(await screen.findByLabelText(CHAT_MESSAGES.inputLabel)).toBeDisabled()
        expect(screen.getByText(CHAT_MESSAGES.readOnlyNote)).toBeInTheDocument()
    })

    it('không hiện nút Dừng khi session không stream', async () => {
        setup()

        expect(await screen.findByLabelText(CHAT_MESSAGES.inputLabel)).toBeInTheDocument()
        expect(screen.queryByRole('button', { name: CHAT_MESSAGES.stop })).not.toBeInTheDocument()
        expect(screen.getByRole('button', { name: CHAT_MESSAGES.send })).toBeDisabled()
    })

    it('hiện trạng thái chưa có session và không render composer', async () => {
        const api = installMockApi()
        api.getStatus.mockResolvedValue({
            ok: true,
            data: { configured: true, secureStorageAvailable: true }
        })
        useSessionStore.setState({
            sessions: [],
            activeSessionId: null,
            phase: 'ready',
            error: null
        })

        render(
            <MemoryRouter>
                <ChatPanel />
            </MemoryRouter>
        )

        expect(
            await screen.findByRole('heading', { name: CHAT_MESSAGES.noSessionTitle })
        ).toBeInTheDocument()
        expect(screen.queryByLabelText(CHAT_MESSAGES.inputLabel)).not.toBeInTheDocument()
    })
})
