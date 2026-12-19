import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { installMockApi } from '../mocks/api'
import { ChatMessage } from '@/features/chat/components/ChatMessage'
import { AttachmentArea } from '@/features/chat/components/AttachmentArea'
import { PrivacySection } from '@/features/settings/components/PrivacySection'
import { FileViewer } from '@/features/workspace/components/FileViewer'
import {
    resetWorkspaceForTests,
    useWorkspaceStore
} from '@/features/workspace/store/workspace.store'
import type { WorkspaceTab } from '@/features/workspace/types/workspace.types'
import { resetChatForTests, useChatStore } from '@/features/chat/store/chat.store'
import type { AttachmentMeta } from '@/shared/types/attachments'
import type { StoredMessage } from '@/shared/validators/session.schema'
import type { FileContent } from '@/shared/types/workspace'
import { ATTACHMENT_LIMITS, ATTACHMENT_MESSAGES } from '@/shared/constants/attachments.constants'
import { detectLineEnding, countTextLines } from '@main/services/workspace/file-classification'

vi.mock('sonner', () => ({
    toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() }
}))

const WORKSPACE_ID = '11111111-1111-4111-8111-111111111111'
const OTHER_WORKSPACE_ID = '99999999-9999-4999-8999-999999999999'
const TOKEN = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
const SESSION_ID = '22222222-2222-4222-8222-222222222222'
const AT = '2026-01-02T03:04:05.000Z'
const WORKSPACE = { id: WORKSPACE_ID, token: TOKEN, name: 'project', displayPath: '…/project' }

let api: ReturnType<typeof installMockApi>
let counter = 0

function makeMeta(overrides: Partial<AttachmentMeta> = {}): AttachmentMeta {
    counter += 1
    return {
        id: `00000000-0000-4000-8000-${String(counter).padStart(12, '0')}`,
        workspaceId: WORKSPACE_ID,
        path: 'src/a.ts',
        name: 'a.ts',
        language: 'typescript',
        range: null,
        totalLines: 10,
        sentLines: 10,
        sizeBytes: 128,
        tokenEstimate: 32,
        redactions: { count: 0, types: [] },
        contentSha256: 'a'.repeat(64),
        ...overrides
    }
}

function storedAttachment(meta: AttachmentMeta): NonNullable<StoredMessage['attachments']>[number] {
    return {
        workspaceId: meta.workspaceId,
        path: meta.path,
        name: meta.name,
        language: meta.language,
        range: meta.range,
        totalLines: meta.totalLines,
        sentLines: meta.sentLines,
        sizeBytes: meta.sizeBytes,
        tokenEstimate: meta.tokenEstimate,
        redactions: meta.redactions
    }
}

beforeEach(() => {
    vi.clearAllMocks()
    resetChatForTests()
    resetWorkspaceForTests()
    api = installMockApi()
})

describe('F10 UI — chip tệp trong tin nhắn người dùng', () => {
    const baseMessage: StoredMessage = {
        id: '33333333-3333-4333-8333-333333333333',
        role: 'user',
        content: 'Nội dung người dùng',
        status: 'complete',
        createdAt: AT
    }

    function renderMessage(
        overrides: Partial<StoredMessage>,
        onReattach = vi.fn()
    ): ReturnType<typeof render> {
        const message = { ...baseMessage, ...overrides }
        return render(
            <MemoryRouter>
                <ChatMessage
                    message={message}
                    isStreaming={false}
                    isLast
                    canRetry={false}
                    retryDisabled={false}
                    historyTruncated={false}
                    onRetry={vi.fn()}
                    onReattach={onReattach}
                />
            </MemoryRouter>
        )
    }

    it('tên tệp HTML-like chỉ là text; hiện dải dòng, badge che, kích thước; bấm mở tệp khi cùng workspace', async () => {
        const openFile = vi.fn()
        useWorkspaceStore.setState({ workspace: WORKSPACE, openFile })
        const maliciousName = '<img src=x onerror=alert(1)>.ts'
        const meta = makeMeta({
            name: maliciousName,
            path: `src/${maliciousName}`,
            range: { startLine: 2, endLine: 4 },
            totalLines: 10,
            sentLines: 3,
            redactions: { count: 2, types: ['GENERIC_SECRET'] }
        })
        const onReattach = vi.fn()
        const { container } = renderMessage({ attachments: [storedAttachment(meta)] }, onReattach)

        expect(screen.getByText(maliciousName)).toBeInTheDocument()
        expect(container.querySelector('img')).toBeNull()
        expect(screen.getByText('Dòng 2–4')).toBeInTheDocument()
        expect(screen.getByText(ATTACHMENT_MESSAGES.redactedBadge(2))).toBeInTheDocument()
        expect(screen.getByText('128 B')).toBeInTheDocument()

        await userEvent.click(screen.getByRole('button', { name: new RegExp('<img') }))
        expect(openFile).toHaveBeenCalledWith(`src/${maliciousName}`)

        const reattachButton = screen.getByRole('button', {
            name: ATTACHMENT_MESSAGES.reattachAndResend
        })
        await userEvent.click(reattachButton)
        expect(onReattach).toHaveBeenCalledTimes(1)
    })

    it('tệp thuộc workspace khác thì không phải button, có giải thích', () => {
        useWorkspaceStore.setState({ workspace: WORKSPACE, openFile: vi.fn() })
        const meta = makeMeta({ workspaceId: OTHER_WORKSPACE_ID, path: 'other/b.ts', name: 'b.ts' })
        renderMessage({ attachments: [storedAttachment(meta)] })
        const name = screen.getByText('b.ts')
        expect(name.closest('button')).toBeNull()
        expect(
            screen.getByTitle(ATTACHMENT_MESSAGES.messageAttachmentDifferentWorkspace)
        ).toBeInTheDocument()
    })

    it('assistant lỗi ATTACHMENT_SNAPSHOT_UNAVAILABLE hiện thông báo + nút đính kèm lại', () => {
        useWorkspaceStore.setState({ workspace: WORKSPACE, openFile: vi.fn() })
        const onReattach = vi.fn()
        renderMessage(
            {
                role: 'assistant',
                content: '',
                status: 'error',
                error: { code: 'ATTACHMENT_SNAPSHOT_UNAVAILABLE' }
            },
            onReattach
        )
        // Tin assistant không dùng attachments của prop message ở đây.
        expect(screen.getByText(ATTACHMENT_MESSAGES.reattachAndResend)).toBeInTheDocument()
    })
})

describe('F10 UI — AttachmentArea + preview dialog', () => {
    it('hiện tóm tắt, badge đã che, cảnh báo ngân sách; mở preview gọi getPreview và hiện marker nổi bật', async () => {
        const meta = makeMeta({
            name: 'a.ts',
            path: 'src/a.ts',
            redactions: { count: 1, types: ['GENERIC_SECRET'] },
            sizeBytes: ATTACHMENT_LIMITS.maxAttachBytesTotal - 1024
        })
        useChatStore.setState({ attachmentsBySession: { [SESSION_ID]: [meta] } })
        api.getAttachmentPreview.mockResolvedValue({
            ok: true,
            data: {
                text: 'const a = 1\npassword = "[REDACTED:GENERIC_SECRET]"',
                meta,
                truncated: false
            }
        })
        render(<AttachmentArea sessionId={SESSION_ID} />)

        expect(
            screen.getByText(ATTACHMENT_MESSAGES.summary(1, meta.tokenEstimate))
        ).toBeInTheDocument()
        expect(screen.getByText(ATTACHMENT_MESSAGES.redactedBadge(1))).toBeInTheDocument()
        expect(screen.getByText(ATTACHMENT_MESSAGES.budgetWarning)).toBeInTheDocument()

        await userEvent.click(
            screen.getByRole('button', { name: ATTACHMENT_MESSAGES.previewAttachment('a.ts') })
        )
        expect(api.getAttachmentPreview).toHaveBeenCalledWith({ id: meta.id })
        await waitFor(() => expect(screen.getByText(/const a = 1/)).toBeInTheDocument())
        expect(screen.getByText('[REDACTED:GENERIC_SECRET]')).toBeInTheDocument()
        expect(screen.getAllByText(/nỗ lực tốt nhất/i).length).toBeGreaterThan(0)
        expect(screen.getByText(/điều khoản và chính sách của NVIDIA/)).toBeInTheDocument()
    })

    it('chip expired hiện trạng thái + nút Đính kèm lại', () => {
        const meta = makeMeta()
        useChatStore.setState({
            attachmentsBySession: { [SESSION_ID]: [meta] },
            expiredAttachmentIdsBySession: { [SESSION_ID]: [meta.id] }
        })
        render(<AttachmentArea sessionId={SESSION_ID} />)
        expect(screen.getByText(ATTACHMENT_MESSAGES.expiredAttachment)).toBeInTheDocument()
        expect(
            screen.getByRole('button', { name: ATTACHMENT_MESSAGES.reattach })
        ).toBeInTheDocument()
    })
})

describe('F10 UI — Settings privacy section', () => {
    it('hiển thị trạng thái đồng ý; đặt lại có xác nhận gọi resetConsent và làm mới trạng thái', async () => {
        api.getConsentStatus
            .mockResolvedValueOnce({
                ok: true,
                data: { consented: true, consentedAt: AT, textVersion: 1 }
            })
            .mockResolvedValueOnce({
                ok: true,
                data: { consented: false, textVersion: 1 }
            })
        api.resetConsent.mockResolvedValue({ ok: true, data: {} })

        render(<PrivacySection />)
        await waitFor(() => expect(screen.getByText(/Đã đồng ý/)).toBeInTheDocument())

        await userEvent.click(
            screen.getByRole('button', { name: ATTACHMENT_MESSAGES.resetConsent })
        )
        expect(screen.getByText(ATTACHMENT_MESSAGES.resetConsentConfirmPrompt)).toBeInTheDocument()
        expect(api.resetConsent).not.toHaveBeenCalled()

        await userEvent.click(
            screen.getByRole('button', { name: ATTACHMENT_MESSAGES.resetConsentConfirm })
        )
        await waitFor(() => expect(api.resetConsent).toHaveBeenCalledTimes(1))
        await waitFor(() =>
            expect(screen.getByText(ATTACHMENT_MESSAGES.consentNotGranted)).toBeInTheDocument()
        )
        expect(screen.getByText(ATTACHMENT_MESSAGES.termsPointer)).toBeInTheDocument()
    })
})

describe('F10 UI — gutter/range selection trong FileViewer', () => {
    function makeTab(text = 'one\ntwo\nthree\nfour'): WorkspaceTab {
        const bytes = new TextEncoder().encode(text).length
        const content: FileContent = {
            kind: 'text',
            text,
            language: 'plaintext',
            encoding: 'utf-8',
            lineEnding: detectLineEnding(text),
            lineCount: countTextLines(text),
            sizeBytes: bytes,
            truncated: false,
            version: { mtimeMs: 1, size: bytes }
        }
        return {
            path: 'a.txt',
            name: 'a.txt',
            content,
            status: 'ready',
            error: null,
            version: content.version,
            stale: null,
            lastAccess: 1
        }
    }

    it('gutter là button có aria-label/aria-pressed; click chọn, Shift+click mở rộng, click lại để bỏ', async () => {
        render(<FileViewer tab={makeTab()} />)
        const line2 = screen.getByRole('button', { name: ATTACHMENT_MESSAGES.lineLabel(2) })
        const line4 = screen.getByRole('button', { name: ATTACHMENT_MESSAGES.lineLabel(4) })
        expect(line2).toHaveAttribute('aria-pressed', 'false')

        await userEvent.click(line2)
        expect(useWorkspaceStore.getState().lineSelectionByPath['a.txt']).toEqual({
            startLine: 2,
            endLine: 2
        })
        expect(line2).toHaveAttribute('aria-pressed', 'true')

        fireEvent.click(line4, { shiftKey: true })
        expect(useWorkspaceStore.getState().lineSelectionByPath['a.txt']).toEqual({
            startLine: 2,
            endLine: 4
        })
        expect(line4).toHaveAttribute('aria-pressed', 'true')

        await userEvent.click(line2)
        expect(useWorkspaceStore.getState().lineSelectionByPath['a.txt']).toEqual({
            startLine: 2,
            endLine: 2
        })
        await userEvent.click(line2)
        expect(useWorkspaceStore.getState().lineSelectionByPath['a.txt']).toBeNull()
    })

    it('popover "Chọn dải dòng" hợp lệ cập nhật selection; dải sai báo lỗi và không đổi', async () => {
        render(<FileViewer tab={makeTab()} />)
        await userEvent.click(
            screen.getByRole('button', { name: ATTACHMENT_MESSAGES.selectLineRange })
        )
        const from = screen.getByLabelText(ATTACHMENT_MESSAGES.fromLine)
        const to = screen.getByLabelText(ATTACHMENT_MESSAGES.toLine)

        fireEvent.change(from, { target: { value: '3' } })
        fireEvent.change(to, { target: { value: '1' } })
        await userEvent.click(screen.getByRole('button', { name: ATTACHMENT_MESSAGES.applyRange }))
        expect(screen.getByRole('alert')).toHaveTextContent(ATTACHMENT_MESSAGES.rangeError(4))
        expect(useWorkspaceStore.getState().lineSelectionByPath['a.txt']).toBeUndefined()

        fireEvent.change(from, { target: { value: '2' } })
        fireEvent.change(to, { target: { value: '3' } })
        await userEvent.click(screen.getByRole('button', { name: ATTACHMENT_MESSAGES.applyRange }))
        expect(useWorkspaceStore.getState().lineSelectionByPath['a.txt']).toEqual({
            startLine: 2,
            endLine: 3
        })
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })
})
