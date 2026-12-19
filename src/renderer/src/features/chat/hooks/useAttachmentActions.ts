import { toast } from 'sonner'
import { useActiveSessionId } from '@/features/sessions'
import { useWorkspaceStore } from '@/features/workspace/store/workspace.store'
import { ATTACHMENT_LIMITS, ATTACHMENT_MESSAGES } from '@/shared/constants/attachments.constants'
import type { AttachmentMeta, AttachmentRange } from '@/shared/types/attachments'
import type { Result } from '@/shared/types/result'
import type { WorkspaceInfo } from '@/shared/types/workspace'
import { useChatStore } from '../store/chat.store'

/** Trạng thái + action đính kèm dùng chung cho các điểm vào (code panel, explorer). */
export interface AttachmentActions {
    /** Workspace hiện tại (null nếu chưa chọn). */
    workspace: WorkspaceInfo | null
    /** Session chat đang mở (null nếu chưa có). */
    sessionId: string | null
    /** Metadata các tệp đang chờ của session hiện tại. */
    attachments: AttachmentMeta[]
    /** Đã chạm giới hạn số tệp mỗi tin nhắn. */
    limitReached: boolean
    /** Lý do không thể đính kèm (null nếu có thể). */
    disabledReason: string | null
    /** Đính kèm một tệp/dải dòng qua cùng một store action; có toast kết quả. */
    attach: (path: string, range?: AttachmentRange) => Promise<Result<AttachmentMeta> | null>
}

/**
 * useAttachmentActions
 *
 * Chức năng chính: gom điều kiện "có workspace + có session + chưa chạm giới hạn" và action
 * `attachFile` cho mọi điểm vào UI (code panel, gutter, explorer).
 */
export function useAttachmentActions(): AttachmentActions {
    const workspace = useWorkspaceStore((state) => state.workspace)
    const sessionId = useActiveSessionId()
    const attachments = useChatStore((state) =>
        sessionId ? (state.attachmentsBySession[sessionId] ?? EMPTY) : EMPTY
    )

    const limitReached = attachments.length >= ATTACHMENT_LIMITS.maxAttachmentsPerMessage
    const disabledReason = !workspace
        ? ATTACHMENT_MESSAGES.noWorkspaceForAttach
        : !sessionId
          ? ATTACHMENT_MESSAGES.noSessionForAttach
          : limitReached
            ? ATTACHMENT_MESSAGES.limitReached
            : null

    const attach = async (
        path: string,
        range?: AttachmentRange
    ): Promise<Result<AttachmentMeta> | null> => {
        if (!sessionId) {
            toast.error(ATTACHMENT_MESSAGES.noSessionForAttach)
            return null
        }
        const result = await useChatStore.getState().attachFile(sessionId, path, range)
        if (result.ok) toast.success(ATTACHMENT_MESSAGES.attachSuccess(result.data.name))
        else toast.error(result.error.message)
        return result
    }

    return {
        workspace,
        sessionId,
        attachments,
        limitReached,
        disabledReason,
        attach
    }
}

/** Danh sách rỗng ổn định cho selector. */
const EMPTY: AttachmentMeta[] = []
