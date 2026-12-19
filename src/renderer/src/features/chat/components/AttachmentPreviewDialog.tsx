import { useEffect, useState, type ComponentProps, type ReactNode } from 'react'
import { Eye, X } from 'lucide-react'
import {
    Button,
    Dialog,
    DialogClose,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle
} from '@/components/ui'
import { attachmentsClient } from '@/infrastructure/attachments/attachments.client'
import { ATTACHMENT_MESSAGES } from '@/shared/constants/attachments.constants'
import type { AttachmentMeta } from '@/shared/types/attachments'
import { attachmentRangeText, formatByteSize } from '@/shared/utils/attachments'
import { cn } from '@/shared/utils/cn'

interface AttachmentPreviewDialogProps {
    /** Metadata tệp cần xem; `null` thì không mở. */
    attachment: AttachmentMeta | null
    /** Trạng thái mở. */
    open: boolean
    /** Đổi trạng thái mở. */
    onOpenChange: (open: boolean) => void
}

/** Kết quả tải preview của một tệp. */
interface PreviewState {
    id: string
    status: 'ready' | 'error'
    text: string
    truncated: boolean
}

/** Hộp văn bản thuần cuộn được, focus được bằng bàn phím. */
const PreviewArea = ({ className, ...props }: ComponentProps<'pre'>): React.JSX.Element => (
    <pre
        tabIndex={0}
        className={cn(
            'max-h-[50vh] min-h-24 overflow-auto whitespace-pre-wrap break-words rounded-card border border-outline-variant bg-surface-container-lowest p-3 font-mono text-mono-sm text-on-surface focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
            className
        )}
        {...props}
    />
)

/** Marker đã che được tô nổi bật (chỉ là text node, không render HTML). */
const RedactionMarker = ({ children }: { children: string }): React.JSX.Element => (
    <span className="rounded-control bg-warning/20 px-0.5 font-semibold text-on-surface">
        {children}
    </span>
)

/** Tách văn bản thành các đoạn thường + marker `[REDACTED:TYPE]` để hiển thị nổi bật. */
function renderPreviewText(text: string): ReactNode[] {
    return text
        .split(/(\[REDACTED:[A-Z0-9_]+\])/gu)
        .map((part, index) =>
            /^\[REDACTED:[A-Z0-9_]+\]$/u.test(part) ? (
                <RedactionMarker key={index}>{part}</RedactionMarker>
            ) : (
                <span key={index}>{part}</span>
            )
        )
}

/**
 * AttachmentPreviewDialog
 *
 * Chức năng chính: hiển thị ĐÚNG văn bản đã che sẽ gửi cho model (từ `attachments.getPreview`)
 * cùng metadata, tóm tắt che và tuyên bố miễn trừ (best-effort, không phải bảo đảm).
 */
export function AttachmentPreviewDialog({
    attachment,
    open,
    onOpenChange
}: AttachmentPreviewDialogProps): React.JSX.Element {
    const [state, setState] = useState<PreviewState | null>(null)

    useEffect(() => {
        if (!open || !attachment) return
        let cancelled = false
        const id = attachment.id
        void attachmentsClient.getPreview(id).then((result) => {
            if (cancelled) return
            setState(
                result.ok
                    ? {
                          id,
                          status: 'ready',
                          text: result.data.text,
                          truncated: result.data.truncated
                      }
                    : { id, status: 'error', text: '', truncated: false }
            )
        })
        return () => {
            cancelled = true
        }
    }, [open, attachment])

    if (!attachment) return <></>

    const current = state?.id === attachment.id ? state : null
    const text = current?.text ?? ''
    const truncated = current?.truncated ?? false
    const redactionTypes = attachment.redactions.types

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="max-w-3xl" aria-describedby={undefined}>
                <DialogHeader>
                    <DialogTitle className="flex items-center gap-2">
                        <Eye className="size-4 shrink-0 text-secondary" aria-hidden />
                        {ATTACHMENT_MESSAGES.previewTitle}
                    </DialogTitle>
                    <DialogDescription>
                        {attachment.name} · {attachment.path}
                    </DialogDescription>
                </DialogHeader>

                <div className="flex flex-col gap-2 text-label-sm text-on-surface-variant">
                    <p>
                        {ATTACHMENT_MESSAGES.lineRangeLabel(
                            attachmentRangeText(attachment.range, attachment.totalLines)
                        )}{' '}
                        · {ATTACHMENT_MESSAGES.sizeLabel(formatByteSize(attachment.sizeBytes))} ·{' '}
                        {ATTACHMENT_MESSAGES.tokenEstimate(attachment.tokenEstimate)}
                    </p>
                    <p>
                        {attachment.redactions.count > 0
                            ? `${ATTACHMENT_MESSAGES.redactedBadge(attachment.redactions.count)} — ${redactionTypes.join(', ')}`
                            : ATTACHMENT_MESSAGES.redactionsByType([])}
                    </p>
                </div>

                {truncated ? (
                    <p className="text-label-sm text-warning" role="note">
                        {ATTACHMENT_MESSAGES.previewTruncated(formatByteSize(attachment.sizeBytes))}
                    </p>
                ) : null}

                {current === null ? (
                    <p role="status" className="text-body-md text-on-surface-variant">
                        {ATTACHMENT_MESSAGES.previewLoading}
                    </p>
                ) : current.status === 'error' ? (
                    <p role="alert" className="text-body-md text-error">
                        {ATTACHMENT_MESSAGES.previewError}
                    </p>
                ) : (
                    <PreviewArea aria-label={ATTACHMENT_MESSAGES.previewTitle}>
                        {renderPreviewText(text)}
                    </PreviewArea>
                )}

                <p className="text-label-sm text-on-surface-variant">
                    {ATTACHMENT_MESSAGES.previewDisclaimer} {ATTACHMENT_MESSAGES.termsPointer}
                </p>

                <DialogFooter>
                    <DialogClose asChild>
                        <Button variant="outline" size="sm">
                            <X className="size-4" aria-hidden />
                            {ATTACHMENT_MESSAGES.previewClose}
                        </Button>
                    </DialogClose>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    )
}
