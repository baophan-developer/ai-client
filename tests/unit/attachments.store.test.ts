import { beforeEach, describe, expect, it, vi } from 'vitest'
import { toast } from 'sonner'
import { installMockApi } from '../mocks/api'
import {
    resetWorkspaceForTests,
    useWorkspaceStore
} from '@/features/workspace/store/workspace.store'
import {
    acquireAttachmentWorkspaceSync,
    releaseAttachmentWorkspaceSync,
    resetChatForTests,
    useChatStore
} from '@/features/chat/store/chat.store'
import type { AttachmentMeta } from '@/shared/types/attachments'
import type { StoredMessage } from '@/shared/validators/session.schema'
import { ATTACHMENT_LIMITS, ATTACHMENT_MESSAGES } from '@/shared/constants/attachments.constants'

vi.mock('sonner', () => ({
    toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() }
}))

const WORKSPACE_ID = '11111111-1111-4111-8111-111111111111'
const OTHER_WORKSPACE_ID = '99999999-9999-4999-8999-999999999999'
const TOKEN = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
const SESSION_ID = '22222222-2222-4222-8222-222222222222'
const MESSAGE_ID = '33333333-3333-4333-8333-333333333333'
const AT = '2026-01-02T03:04:05.000Z'

const WORKSPACE = { id: WORKSPACE_ID, token: TOKEN, name: 'project', displayPath: '…/project' }

let api: ReturnType<typeof installMockApi>
let metaCounter = 0

function makeMeta(overrides: Partial<AttachmentMeta> = {}): AttachmentMeta {
    metaCounter += 1
    return {
        id: `00000000-0000-4000-8000-${String(metaCounter).padStart(12, '0')}`,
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
    useWorkspaceStore.setState({ workspace: WORKSPACE })
})

describe('F10 chat store — tệp đính kèm', () => {
    it('attachFile: gọi prepare với token + đường dẫn tương đối, lưu metadata vào session', async () => {
        const meta = makeMeta()
        api.prepareAttachment.mockResolvedValue({ ok: true, data: { attachment: meta } })

        const result = await useChatStore.getState().attachFile(SESSION_ID, 'src/a.ts')

        expect(result).toEqual({ ok: true, data: meta })
        expect(api.prepareAttachment).toHaveBeenCalledWith({
            token: TOKEN,
            path: 'src/a.ts',
            range: null
        })
        expect(useChatStore.getState().attachmentsBySession[SESSION_ID]).toEqual([meta])
    })

    it('attachFile không có workspace → WORKSPACE_NOT_SELECTED, không gọi IPC', async () => {
        useWorkspaceStore.setState({ workspace: null })
        const result = await useChatStore.getState().attachFile(SESSION_ID, 'src/a.ts')
        expect(result).toMatchObject({ ok: false, error: { code: 'WORKSPACE_NOT_SELECTED' } })
        expect(api.prepareAttachment).not.toHaveBeenCalled()
    })

    it('chạm giới hạn số tệp → ATTACHMENT_LIMIT_REACHED, không gọi IPC', async () => {
        const full = Array.from({ length: ATTACHMENT_LIMITS.maxAttachmentsPerMessage }, () =>
            makeMeta()
        )
        useChatStore.setState({ attachmentsBySession: { [SESSION_ID]: full } })
        const result = await useChatStore.getState().attachFile(SESSION_ID, 'src/a.ts')
        expect(result).toMatchObject({ ok: false, error: { code: 'ATTACHMENT_LIMIT_REACHED' } })
        expect(api.prepareAttachment).not.toHaveBeenCalled()
    })

    it('removeAttachment gọi discard và xóa chip; discard lỗi vẫn xóa chip và trả lỗi', async () => {
        const meta = makeMeta()
        useChatStore.setState({ attachmentsBySession: { [SESSION_ID]: [meta] } })
        api.discardAttachment.mockResolvedValue({ ok: true, data: {} })
        const result = await useChatStore.getState().removeAttachment(SESSION_ID, meta.id)
        expect(result.ok).toBe(true)
        expect(api.discardAttachment).toHaveBeenCalledWith({ id: meta.id })
        expect(useChatStore.getState().attachmentsBySession[SESSION_ID]).toEqual([])

        const second = makeMeta()
        useChatStore.setState({ attachmentsBySession: { [SESSION_ID]: [second] } })
        api.discardAttachment.mockResolvedValueOnce({
            ok: false,
            error: { code: 'UNKNOWN', message: 'lỗi' }
        })
        const failed = await useChatStore.getState().removeAttachment(SESSION_ID, second.id)
        expect(failed.ok).toBe(false)
        expect(useChatStore.getState().attachmentsBySession[SESSION_ID]).toEqual([])
    })

    it('submit gửi attachmentIds; thành công thì xóa chip + draft', async () => {
        const meta = makeMeta()
        useChatStore.setState({
            attachmentsBySession: { [SESSION_ID]: [meta] },
            draftsBySession: { [SESSION_ID]: 'giải thích tệp' }
        })
        const userMessage = {
            id: MESSAGE_ID,
            role: 'user' as const,
            content: 'giải thích tệp',
            status: 'complete' as const,
            createdAt: AT,
            attachments: [storedAttachment(meta)]
        }
        const assistantMessage = {
            id: '44444444-4444-4444-8444-444444444444',
            role: 'assistant' as const,
            content: '',
            status: 'streaming' as const,
            createdAt: AT
        }
        api.submitChat.mockResolvedValue({
            ok: true,
            data: { userMessage, assistantMessage, requestId: 'r1', historyTruncated: false }
        })

        const result = await useChatStore.getState().submit(SESSION_ID, 'giải thích tệp')

        expect(result.ok).toBe(true)
        expect(api.submitChat).toHaveBeenCalledWith({
            sessionId: SESSION_ID,
            text: 'giải thích tệp',
            attachmentIds: [meta.id]
        })
        expect(useChatStore.getState().attachmentsBySession[SESSION_ID]).toEqual([])
        expect(useChatStore.getState().draftsBySession[SESSION_ID]).toBe('')
    })

    it('submit bị CONSENT_DECLINED giữ nguyên draft + chip, không đánh dấu expired', async () => {
        const meta = makeMeta()
        useChatStore.setState({
            attachmentsBySession: { [SESSION_ID]: [meta] },
            draftsBySession: { [SESSION_ID]: 'giải thích tệp' }
        })
        api.submitChat.mockResolvedValue({
            ok: false,
            error: { code: 'CONSENT_DECLINED', message: 'Bạn đã hủy' }
        })
        const result = await useChatStore.getState().submit(SESSION_ID, 'giải thích tệp')
        expect(result).toMatchObject({ ok: false, error: { code: 'CONSENT_DECLINED' } })
        expect(useChatStore.getState().attachmentsBySession[SESSION_ID]).toEqual([meta])
        expect(useChatStore.getState().draftsBySession[SESSION_ID]).toBe('giải thích tệp')
        expect(useChatStore.getState().expiredAttachmentIdsBySession[SESSION_ID]).toBeUndefined()
        expect(useChatStore.getState().submittingBySession[SESSION_ID]).toBe(false)
    })

    it('submit bị ATTACHMENT_NOT_FOUND đánh dấu chip expired để hiện "Đính kèm lại"', async () => {
        const meta = makeMeta()
        useChatStore.setState({
            attachmentsBySession: { [SESSION_ID]: [meta] },
            draftsBySession: { [SESSION_ID]: 'hỏi' }
        })
        api.submitChat.mockResolvedValue({
            ok: false,
            error: { code: 'ATTACHMENT_NOT_FOUND', message: 'không còn' }
        })
        await useChatStore.getState().submit(SESSION_ID, 'hỏi')
        expect(useChatStore.getState().expiredAttachmentIdsBySession[SESSION_ID]).toEqual([meta.id])
        expect(useChatStore.getState().attachmentsBySession[SESSION_ID]).toEqual([meta])
    })

    it('retry lỗi ATTACHMENT_SNAPSHOT_UNAVAILABLE đánh dấu tin trả lời cuối để UI hiện hành động đính kèm lại', async () => {
        const assistantId = '55555555-5555-4555-8555-555555555555'
        const messages: StoredMessage[] = [
            { id: MESSAGE_ID, role: 'user', content: 'hỏi', status: 'complete', createdAt: AT },
            {
                id: assistantId,
                role: 'assistant',
                content: '',
                status: 'error',
                error: { code: 'TIMEOUT' },
                createdAt: AT
            }
        ]
        useChatStore.setState({ messagesBySession: { [SESSION_ID]: messages } })
        api.retryChat.mockResolvedValue({
            ok: false,
            error: { code: 'ATTACHMENT_SNAPSHOT_UNAVAILABLE', message: 'mất snapshot' }
        })
        const result = await useChatStore.getState().retry(SESSION_ID)
        expect(result).toMatchObject({
            ok: false,
            error: { code: 'ATTACHMENT_SNAPSHOT_UNAVAILABLE' }
        })
        expect(useChatStore.getState().snapshotUnavailableByMessage[assistantId]).toBe(true)
    })

    it('reattachFromMessage khôi phục draft, chuẩn bị lại tệp cùng workspace, bỏ qua tệp workspace khác, KHÔNG tự gửi', async () => {
        const same = makeMeta({ path: 'src/a.ts', range: { startLine: 2, endLine: 4 } })
        const other = makeMeta({ workspaceId: OTHER_WORKSPACE_ID, path: 'other/b.ts' })
        const newMeta = makeMeta({ path: 'src/a.ts', range: { startLine: 2, endLine: 4 } })
        api.prepareAttachment.mockResolvedValue({ ok: true, data: { attachment: newMeta } })
        useChatStore.setState({
            messagesBySession: {
                [SESSION_ID]: [
                    {
                        id: MESSAGE_ID,
                        role: 'user',
                        content: 'Câu hỏi gốc',
                        status: 'complete',
                        createdAt: AT,
                        attachments: [storedAttachment(same), storedAttachment(other)]
                    }
                ]
            }
        })

        const result = await useChatStore.getState().reattachFromMessage(SESSION_ID, MESSAGE_ID)

        expect(result).toEqual({ ok: true, data: { restored: 1, failed: 1 } })
        expect(useChatStore.getState().draftsBySession[SESSION_ID]).toBe('Câu hỏi gốc')
        expect(api.prepareAttachment).toHaveBeenCalledTimes(1)
        expect(api.prepareAttachment).toHaveBeenCalledWith({
            token: TOKEN,
            path: 'src/a.ts',
            range: { startLine: 2, endLine: 4 }
        })
        expect(useChatStore.getState().attachmentsBySession[SESSION_ID]).toEqual([newMeta])
        expect(api.submitChat).not.toHaveBeenCalled()
    })

    it('workspace đổi/đóng → gỡ toàn bộ chip và toast giải thích', async () => {
        const meta = makeMeta()
        const [a, b] = [meta, makeMeta()]
        useChatStore.setState({
            attachmentsBySession: { [SESSION_ID]: [a], other: [b] },
            attachmentsWorkspaceToken: TOKEN
        })
        useChatStore.getState().handleWorkspaceChanged(null)
        expect(useChatStore.getState().attachmentsBySession).toEqual({})
        expect(toast.info).toHaveBeenCalledWith(ATTACHMENT_MESSAGES.workspaceChangedToast)
    })

    it('subscription workspace: event đổi sang workspace mới sẽ gỡ chip', async () => {
        const meta = makeMeta()
        useChatStore.setState({
            attachmentsBySession: { [SESSION_ID]: [meta] },
            attachmentsWorkspaceToken: TOKEN
        })
        acquireAttachmentWorkspaceSync()
        api.emitWorkspaceChange({
            workspace: {
                id: OTHER_WORKSPACE_ID,
                token: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
                name: 'new',
                displayPath: '…/new'
            }
        })
        expect(useChatStore.getState().attachmentsBySession).toEqual({})
        expect(toast.info).toHaveBeenCalledWith(ATTACHMENT_MESSAGES.workspaceChangedToast)
        releaseAttachmentWorkspaceSync()
    })
})
