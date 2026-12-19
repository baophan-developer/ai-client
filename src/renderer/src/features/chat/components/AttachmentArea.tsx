import { useState, type ComponentProps } from 'react'
import { FileText, RotateCcw, TriangleAlert, X } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui'
import { ATTACHMENT_LIMITS, ATTACHMENT_MESSAGES } from '@/shared/constants/attachments.constants'
import type { AttachmentMeta } from '@/shared/types/attachments'
import { attachmentRangeText } from '@/shared/utils/attachments'
import { cn } from '@/shared/utils/cn'
import { useChatStore } from '../store/chat.store'
import { AttachmentPreviewDialog } from './AttachmentPreviewDialog'

interface AttachmentAreaProps {
    /** Session của composer. */
    sessionId: string
}

/** Danh sách ổn định cho selector khi chưa có tệp. */
const EMPTY_ATTACHMENTS: AttachmentMeta[] = []
const EMPTY_IDS: string[] = []

/** Khung chứa danh sách chip phía trên textarea. */
const Wrapper = ({ className, ...props }: ComponentProps<'div'>): React.JSX.Element => (
    <div
        className={cn(
            'mb-2 rounded-card border border-outline-variant bg-surface-container-low p-2',
            className
        )}
        {...props}
    />
)

/** Hàng tóm tắt + cảnh báo ngân sách. */
const SummaryRow = ({ className, ...props }: ComponentProps<'div'>): React.JSX.Element => (
    <div
        className={cn(
            'mb-1.5 flex flex-wrap items-center justify-between gap-2 text-label-sm text-on-surface-variant',
            className
        )}
        {...props}
    />
)

/** Một chip tệp đính kèm. */
const Chip = ({ className, ...props }: ComponentProps<'li'>): React.JSX.Element => (
    <li
        className={cn(
            'flex flex-wrap items-center gap-1.5 rounded-control border border-outline-variant bg-background px-2 py-1 text-label-sm text-on-surface',
            className
        )}
        {...props}
    />
)

/** Badge cảnh báo đã che secret. */
const WarningBadge = ({ className, ...props }: ComponentProps<'span'>): React.JSX.Element => (
    <span
        className={cn(
            'inline-flex items-center gap-1 rounded-full bg-warning/15 px-1.5 py-0.5 text-label-sm text-on-surface',
            className
        )}
        {...props}
    />
)

/**
 * AttachmentArea
 *
 * Chức năng chính: khu vực chip tệp đính kèm của composer — tóm tắt token (ước tính), badge đã che,
 * nút xem nội dung sẽ gửi, nút bỏ, và trạng thái hết hiệu lực kèm "Đính kèm lại".
 */
export function AttachmentArea({ sessionId }: AttachmentAreaProps): React.JSX.Element | null {
    const attachments = useChatStore(
        (state) => state.attachmentsBySession[sessionId] ?? EMPTY_ATTACHMENTS
    )
    const expiredIds = useChatStore(
        (state) => state.expiredAttachmentIdsBySession[sessionId] ?? EMPTY_IDS
    )
    const removeAttachment = useChatStore((state) => state.removeAttachment)
    const attachFile = useChatStore((state) => state.attachFile)
    const [preview, setPreview] = useState<AttachmentMeta | null>(null)

    if (attachments.length === 0) return null

    const totalTokens = attachments.reduce((sum, item) => sum + item.tokenEstimate, 0)
    const totalBytes = attachments.reduce((sum, item) => sum + item.sizeBytes, 0)
    const nearBudget = totalBytes >= ATTACHMENT_LIMITS.maxAttachBytesTotal * 0.8
    const atLimit = attachments.length >= ATTACHMENT_LIMITS.maxAttachmentsPerMessage

    const handleRemove = (attachment: AttachmentMeta): void => {
        void removeAttachment(sessionId, attachment.id).then((result) => {
            if (!result.ok) toast.error(ATTACHMENT_MESSAGES.removeFailed)
        })
    }

    const handleReattach = (attachment: AttachmentMeta): void => {
        void (async () => {
            await removeAttachment(sessionId, attachment.id)
            const result = await attachFile(sessionId, attachment.path, attachment.range)
            if (!result.ok) toast.error(result.error.message)
            else toast.success(ATTACHMENT_MESSAGES.attachSuccess(result.data.name))
        })()
    }

    return (
        <>
            <Wrapper>
                <SummaryRow>
                    <span aria-live="polite">
                        {ATTACHMENT_MESSAGES.summary(attachments.length, totalTokens)}
                    </span>
                    {nearBudget || atLimit ? (
                        <span className="inline-flex items-center gap-1 text-warning">
                            <TriangleAlert className="size-3.5" aria-hidden />
                            {atLimit
                                ? ATTACHMENT_MESSAGES.limitReached
                                : ATTACHMENT_MESSAGES.budgetWarning}
                        </span>
                    ) : null}
                </SummaryRow>
                <ul
                    aria-label={ATTACHMENT_MESSAGES.attachmentsListLabel}
                    className="flex flex-col gap-1.5"
                >
                    {attachments.map((attachment) => {
                        const expired = expiredIds.includes(attachment.id)
                        return (
                            <Chip key={attachment.id}>
                                <FileText
                                    className="size-3.5 shrink-0 text-on-surface-variant"
                                    aria-hidden
                                />
                                <span
                                    className="max-w-56 truncate font-medium"
                                    title={attachment.path}
                                >
                                    {attachment.name}
                                </span>
                                <span className="text-on-surface-variant">
                                    {attachmentRangeText(attachment.range, attachment.totalLines)}
                                </span>
                                <span className="text-on-surface-variant">
                                    {ATTACHMENT_MESSAGES.tokenEstimate(attachment.tokenEstimate)}
                                </span>
                                {attachment.redactions.count > 0 ? (
                                    <WarningBadge>
                                        <TriangleAlert className="size-3" aria-hidden />
                                        {ATTACHMENT_MESSAGES.redactedBadge(
                                            attachment.redactions.count
                                        )}
                                    </WarningBadge>
                                ) : null}
                                {expired ? (
                                    <>
                                        <span role="status" className="text-error">
                                            {ATTACHMENT_MESSAGES.expiredAttachment}
                                        </span>
                                        <Button
                                            variant="outline"
                                            size="sm"
                                            onClick={() => handleReattach(attachment)}
                                        >
                                            <RotateCcw className="size-3.5" aria-hidden />
                                            {ATTACHMENT_MESSAGES.reattach}
                                        </Button>
                                    </>
                                ) : (
                                    <Button
                                        variant="ghost"
                                        size="sm"
                                        onClick={() => setPreview(attachment)}
                                        aria-label={ATTACHMENT_MESSAGES.previewAttachment(
                                            attachment.name
                                        )}
                                        aria-haspopup="dialog"
                                    >
                                        Xem nội dung sẽ gửi
                                    </Button>
                                )}
                                <Button
                                    variant="ghost"
                                    size="icon-sm"
                                    aria-label={ATTACHMENT_MESSAGES.removeAttachment(
                                        attachment.name
                                    )}
                                    onClick={() => handleRemove(attachment)}
                                >
                                    <X className="size-3.5" aria-hidden />
                                </Button>
                            </Chip>
                        )
                    })}
                </ul>
            </Wrapper>
            <AttachmentPreviewDialog
                attachment={preview}
                open={preview !== null}
                onOpenChange={(open) => {
                    if (!open) setPreview(null)
                }}
            />
        </>
    )
}
