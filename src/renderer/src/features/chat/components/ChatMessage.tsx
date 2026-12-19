import { memo, useState, type ComponentProps } from 'react'
import { AlertTriangle, FileText, Paperclip, RotateCcw, TriangleAlert, X } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Button } from '@/components/ui'
import type { StoredMessage } from '@/shared/validators/session.schema'
import { ATTACHMENT_MESSAGES } from '@/shared/constants/attachments.constants'
import { attachmentRangeText, formatByteSize } from '@/shared/utils/attachments'
import { cn } from '@/shared/utils/cn'
import { formatAbsoluteDateTime, formatClockTime } from '@/shared/utils/formatRelativeTime'
import { useWorkspaceStore } from '@/features/workspace/store/workspace.store'
import { CHAT_MESSAGES, CREDENTIAL_ERROR_CODES, chatErrorMessage } from '../chat.constants'
import { MessageContent } from './MessageContent'
import { ThinkingSection } from './ThinkingSection'

interface ChatMessageProps {
    /** Tin nhắn cần hiển thị. */
    message: StoredMessage
    /** Tin nhắn đang stream. */
    isStreaming: boolean
    /** Là tin nhắn cuối của hội thoại. */
    isLast: boolean
    /** Có thể thử lại tin nhắn này (lỗi/đã dừng và là tin cuối). */
    canRetry: boolean
    /** Nút thử lại bị khóa (session đang bận). */
    retryDisabled: boolean
    /** Lịch sử bị cắt cho câu trả lời này. */
    historyTruncated: boolean
    /** Thử lại câu trả lời. */
    onRetry: () => void
    /** Đính kèm lại / gửi lại (với tin người dùng có tệp hoặc lỗi thiếu snapshot). */
    onReattach?: () => void
    /** Lỗi thử lại do thiếu snapshot tệp đính kèm. */
    snapshotUnavailable?: boolean
}

// ─────────────────────────── Styled parts ───────────────────────────

/** Khối message; user canh phải, assistant canh trái. */
const Article = ({
    role,
    className,
    ...props
}: ComponentProps<'article'> & { role: 'user' | 'assistant' }): React.JSX.Element => (
    <article
        className={cn(
            'flex w-full flex-col gap-1',
            role === 'user' ? 'items-end' : 'items-stretch',
            className
        )}
        {...props}
    />
)

/** Hàng nhãn vai trò. */
const SenderRow = ({ className, ...props }: ComponentProps<'div'>): React.JSX.Element => (
    <div className={cn('flex items-center gap-1.5', className)} {...props} />
)

/** Chấm avatar nhỏ của AI. */
const Avatar = ({ className, ...props }: ComponentProps<'span'>): React.JSX.Element => (
    <span
        className={cn(
            'flex size-6 items-center justify-center rounded-full bg-secondary-container text-on-secondary-container',
            className
        )}
        aria-hidden
        {...props}
    >
        <span className="text-label-sm font-bold">{CHAT_MESSAGES.assistantRole}</span>
    </span>
)

/** Nhãn vai trò. */
const SenderLabel = ({ className, ...props }: ComponentProps<'span'>): React.JSX.Element => (
    <span className={cn('text-label-sm text-on-surface-variant', className)} {...props} />
)

/** Giờ gửi tin nhắn; tooltip chứa thời điểm tuyệt đối theo `vi-VN`. */
const SentTime = ({
    timestamp,
    className
}: {
    timestamp: string
    className?: string
}): React.JSX.Element => (
    <time
        dateTime={timestamp}
        title={formatAbsoluteDateTime(timestamp)}
        className={cn('text-label-sm text-on-surface-variant', className)}
    >
        {formatClockTime(timestamp)}
    </time>
)

/** Khung nội dung của user: nền navy nhạt, bo card, bề rộng giới hạn để dễ đọc. */
const UserBubble = ({ className, ...props }: ComponentProps<'div'>): React.JSX.Element => (
    <div
        className={cn(
            'max-w-[85%] rounded-card bg-primary-container px-4 py-2.5 text-on-primary-container',
            className
        )}
        {...props}
    />
)

/** Khung nội dung của assistant: không nền, rộng toàn bộ. */
const AssistantBody = ({ className, ...props }: ComponentProps<'div'>): React.JSX.Element => (
    <div className={cn('flex w-full flex-col gap-2', className)} {...props} />
)

/** Banner lỗi của một câu trả lời. */
const ErrorBanner = ({ className, ...props }: ComponentProps<'div'>): React.JSX.Element => (
    <div
        role="alert"
        className={cn(
            'flex flex-wrap items-start gap-2 rounded-card border border-error/40 bg-error-container px-3 py-2 text-on-error-container',
            className
        )}
        {...props}
    />
)

/** Icon cảnh báo trong banner. */
const ErrorIcon = ({ className, ...props }: ComponentProps<'span'>): React.JSX.Element => (
    <span className={cn('mt-0.5 shrink-0', className)} aria-hidden {...props}>
        <AlertTriangle className="size-4" />
    </span>
)

/** Chữ trong banner lỗi. */
const BannerText = ({ className, ...props }: ComponentProps<'p'>): React.JSX.Element => (
    <p className={cn('min-w-0 flex-1 text-body-md', className)} {...props} />
)

/** Hàng hành động trong banner (thử lại, mở Cài đặt). */
const BannerActions = ({ className, ...props }: ComponentProps<'div'>): React.JSX.Element => (
    <div className={cn('flex flex-wrap items-center gap-2', className)} {...props} />
)

/** Nút thử lại trong banner. */
const RetryButton = ({ className, ...props }: ComponentProps<typeof Button>): React.JSX.Element => (
    <Button variant="outline" size="sm" className={cn('border-error/40', className)} {...props} />
)

/** Liên kết mở Cài đặt khi lỗi liên quan API Key. */
const SettingsLink = ({ className, ...props }: ComponentProps<typeof Link>): React.JSX.Element => (
    <Link className={cn('text-label-lg underline underline-offset-4', className)} {...props} />
)

/** Ba chấm chờ khi AI chưa có chữ nào. */
const TypingDots = ({ className, ...props }: ComponentProps<'span'>): React.JSX.Element => (
    <span
        className={cn('inline-flex items-center gap-1 text-on-surface-variant', className)}
        aria-label={CHAT_MESSAGES.streamingLabel}
        {...props}
    >
        <span className="size-1.5 rounded-full bg-current motion-safe:animate-pulse" />
        <span className="size-1.5 rounded-full bg-current motion-safe:animate-pulse [animation-delay:150ms]" />
        <span className="size-1.5 rounded-full bg-current motion-safe:animate-pulse [animation-delay:300ms]" />
    </span>
)

/** Ghi chú nhỏ dưới câu trả lời (rỗng/lịch sử bị cắt). */
const Note = ({ className, ...props }: ComponentProps<'div'>): React.JSX.Element => (
    <div
        className={cn(
            'flex items-start gap-2 rounded-card border border-outline-variant bg-surface-container-low px-3 py-2 text-label-sm text-on-surface-variant',
            className
        )}
        {...props}
    />
)

/** Nhãn trạng thái "Đã dừng". */
const InterruptedPill = ({ className, ...props }: ComponentProps<'span'>): React.JSX.Element => (
    <span
        className={cn(
            'rounded-full bg-surface-container px-2 py-0.5 text-label-sm text-on-surface-variant',
            className
        )}
        {...props}
    />
)

/** Nút đóng ghi chú (icon-only). */
const DismissButton = ({
    label,
    className,
    ...props
}: ComponentProps<'button'> & { label: string }): React.JSX.Element => (
    <button
        type="button"
        aria-label={label}
        className={cn(
            'shrink-0 rounded-control p-1 text-on-surface-variant transition-colors duration-100 ease-out',
            'hover:bg-surface-container focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
            className
        )}
        {...props}
    >
        <X className="size-4" aria-hidden />
    </button>
)

/** Danh sách chip tệp đính kèm của một tin nhắn người dùng. */
const AttachmentList = ({ className, ...props }: ComponentProps<'ul'>): React.JSX.Element => (
    <ul
        aria-label={ATTACHMENT_MESSAGES.attachmentsListLabel}
        className={cn('flex max-w-[85%] flex-wrap justify-end gap-1.5', className)}
        {...props}
    />
)

/** Thân một chip tệp đính kèm của tin nhắn. */
const AttachmentChipBody = ({
    attachment
}: {
    attachment: NonNullable<StoredMessage['attachments']>[number]
}): React.JSX.Element => (
    <>
        <FileText className="size-3.5 shrink-0 text-on-surface-variant" aria-hidden />
        <span className="max-w-48 truncate font-medium" title={attachment.path}>
            {attachment.name}
        </span>
        <span className="text-on-surface-variant">
            {attachmentRangeText(attachment.range, attachment.totalLines)}
        </span>
        {attachment.redactions.count > 0 ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-warning/15 px-1.5 text-on-surface">
                <TriangleAlert className="size-3" aria-hidden />
                {ATTACHMENT_MESSAGES.redactedBadge(attachment.redactions.count)}
            </span>
        ) : null}
        <span className="text-on-surface-variant">{formatByteSize(attachment.sizeBytes)}</span>
    </>
)

// ─────────────────────────── Component ───────────────────────────

/**
 * ChatMessage
 *
 * Chức năng chính: hiển thị một tin nhắn (user hoặc assistant) cùng trạng thái của nó.
 *
 * Tính năng:
 * - Assistant: phần Thinking (thu gọn được), câu trả lời Markdown an toàn, banner lỗi kèm mã lỗi an toàn, trạng
 *   thái "Đã dừng", nút thử lại khi là câu trả lời lỗi/đã dừng cuối cùng.
 * - Ghi chú câu trả lời rỗng và ghi chú lịch sử bị cắt (đóng được).
 * - Không render HTML thô; Markdown của AI được sanitize. Tin nhắn người dùng luôn là text.
 *
 * Cách dùng:
 * @example
 * ```tsx
 * <ChatMessage message={message} isStreaming={false} isLast canRetry={false} ... />
 * ```
 */
export const ChatMessage = memo(function ChatMessage({
    message,
    isStreaming,
    isLast,
    canRetry,
    retryDisabled,
    historyTruncated,
    onRetry,
    onReattach,
    snapshotUnavailable = false
}: ChatMessageProps): React.JSX.Element {
    const [truncationDismissed, setTruncationDismissed] = useState(false)
    const [emptyAnswerDismissed, setEmptyAnswerDismissed] = useState(false)
    const currentWorkspaceId = useWorkspaceStore((state) => state.workspace?.id ?? null)
    const openFile = useWorkspaceStore((state) => state.openFile)

    if (message.role !== 'assistant') {
        const attachments = message.attachments ?? []
        return (
            <Article role="user" aria-label={CHAT_MESSAGES.userRole}>
                <SenderRow>
                    <SenderLabel>{CHAT_MESSAGES.userRole}</SenderLabel>
                    <SentTime timestamp={message.createdAt} />
                </SenderRow>
                <UserBubble>
                    <MessageContent text={message.content} className="text-on-primary-container" />
                </UserBubble>
                {attachments.length > 0 ? (
                    <>
                        <AttachmentList>
                            {attachments.map((attachment, index) => {
                                const sameWorkspace = attachment.workspaceId === currentWorkspaceId
                                return (
                                    <li
                                        key={`${attachment.workspaceId}:${attachment.path}:${index}`}
                                    >
                                        {sameWorkspace ? (
                                            <button
                                                type="button"
                                                onClick={() => void openFile(attachment.path)}
                                                title={
                                                    ATTACHMENT_MESSAGES.messageAttachmentOpenHint
                                                }
                                                className="flex flex-wrap items-center gap-1.5 rounded-control border border-outline-variant bg-surface-container-lowest px-2 py-1 text-label-sm text-on-surface hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                                            >
                                                <AttachmentChipBody attachment={attachment} />
                                            </button>
                                        ) : (
                                            <span
                                                title={
                                                    ATTACHMENT_MESSAGES.messageAttachmentDifferentWorkspace
                                                }
                                                className="flex flex-wrap items-center gap-1.5 rounded-control border border-outline-variant bg-surface-container-lowest px-2 py-1 text-label-sm text-on-surface-variant"
                                            >
                                                <AttachmentChipBody attachment={attachment} />
                                            </span>
                                        )}
                                    </li>
                                )
                            })}
                        </AttachmentList>
                        {onReattach ? (
                            <Button
                                variant="ghost"
                                size="sm"
                                onClick={onReattach}
                                disabled={retryDisabled}
                            >
                                <Paperclip className="size-3.5" aria-hidden />
                                {ATTACHMENT_MESSAGES.reattachAndResend}
                            </Button>
                        ) : null}
                    </>
                ) : null}
            </Article>
        )
    }

    const hasContent = message.content.trim().length > 0
    const isError = message.status === 'error'
    const isInterrupted = message.status === 'interrupted'
    const isEmptyAnswer = message.status === 'complete' && !hasContent
    const errorCode = message.error?.code
    const showCredentialLink = errorCode !== undefined && CREDENTIAL_ERROR_CODES.includes(errorCode)

    return (
        <Article role="assistant" aria-label={CHAT_MESSAGES.assistantRole}>
            <SenderRow>
                <Avatar />
                <SenderLabel>{CHAT_MESSAGES.assistantRole}</SenderLabel>
                <SentTime timestamp={message.createdAt} />
                {isInterrupted ? (
                    <InterruptedPill>{CHAT_MESSAGES.interrupted}</InterruptedPill>
                ) : null}
            </SenderRow>

            <AssistantBody>
                {message.reasoning ? (
                    <ThinkingSection
                        reasoning={message.reasoning}
                        isStreaming={isStreaming}
                        hasContent={hasContent}
                        messageId={message.id}
                    />
                ) : null}

                {hasContent ? (
                    <MessageContent
                        text={message.content}
                        streaming={isStreaming}
                        markdown
                        messageId={message.id}
                    />
                ) : isStreaming ? (
                    <TypingDots />
                ) : null}

                {isError && errorCode ? (
                    <ErrorBanner>
                        <ErrorIcon />
                        <BannerText>{chatErrorMessage(errorCode)}</BannerText>
                        <BannerActions>
                            {showCredentialLink ? (
                                <SettingsLink to="/settings">
                                    {CHAT_MESSAGES.openSettings}
                                </SettingsLink>
                            ) : null}
                            {isLast && canRetry ? (
                                <RetryButton onClick={onRetry} disabled={retryDisabled}>
                                    <RotateCcw className="size-4" aria-hidden />
                                    {CHAT_MESSAGES.retry}
                                </RetryButton>
                            ) : null}
                            {(snapshotUnavailable ||
                                errorCode === 'ATTACHMENT_SNAPSHOT_UNAVAILABLE') &&
                            isLast &&
                            onReattach ? (
                                <RetryButton onClick={onReattach} disabled={retryDisabled}>
                                    <Paperclip className="size-4" aria-hidden />
                                    {ATTACHMENT_MESSAGES.reattachAndResend}
                                </RetryButton>
                            ) : null}
                        </BannerActions>
                    </ErrorBanner>
                ) : null}

                {isInterrupted ? (
                    <BannerActions>
                        {isLast && canRetry ? (
                            <RetryButton onClick={onRetry} disabled={retryDisabled}>
                                <RotateCcw className="size-4" aria-hidden />
                                {CHAT_MESSAGES.retry}
                            </RetryButton>
                        ) : null}
                    </BannerActions>
                ) : null}

                {isEmptyAnswer && !emptyAnswerDismissed ? (
                    <Note>
                        <span className="min-w-0 flex-1">{CHAT_MESSAGES.emptyAnswerNote}</span>
                        <DismissButton
                            label={CHAT_MESSAGES.dismissNote}
                            onClick={() => setEmptyAnswerDismissed(true)}
                        />
                    </Note>
                ) : null}

                {historyTruncated && !truncationDismissed ? (
                    <Note>
                        <span className="min-w-0 flex-1">{CHAT_MESSAGES.historyTruncatedNote}</span>
                        <DismissButton
                            label={CHAT_MESSAGES.dismissNote}
                            onClick={() => setTruncationDismissed(true)}
                        />
                    </Note>
                ) : null}
            </AssistantBody>
        </Article>
    )
})
