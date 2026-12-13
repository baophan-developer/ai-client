import { useEffect, type ComponentProps } from 'react'
import { ArrowDown } from 'lucide-react'
import { Button } from '@/components/ui'
import type { StoredMessage } from '@/shared/validators/session.schema'
import { cn } from '@/shared/utils/cn'
import { useAutoScroll } from '../hooks/useAutoScroll'
import { CHAT_MESSAGES } from '../chat.constants'
import { ChatMessage } from './ChatMessage'

interface MessageListProps {
    /** Session đang hiển thị (khóa reset auto-scroll). */
    sessionId: string
    /** Tin nhắn đã gộp buffer. */
    messages: StoredMessage[]
    /** Session đang stream. */
    isStreaming: boolean
    /** Nút thử lại bị khóa (đang gửi/đang dừng). */
    retryDisabled: boolean
    /** Cờ lịch sử bị cắt theo id tin nhắn. */
    historyTruncatedByMessage: Record<string, boolean>
    /** Thử lại câu trả lời cuối. */
    onRetry: () => void
}

// ─────────────────────────── Styled parts ───────────────────────────

/** Vùng bao ngoài, giữ nút cuộn định vị theo góc. */
const Frame = ({ className, ...props }: ComponentProps<'div'>): React.JSX.Element => (
    <div className={cn('relative flex min-h-0 flex-1 flex-col', className)} {...props} />
)

/** Vùng cuộn tin nhắn; là pane cuộn riêng. */
const ScrollRegion = ({ className, ...props }: ComponentProps<'div'>): React.JSX.Element => (
    <div
        className={cn(
            'min-h-0 flex-1 overflow-y-auto px-4 py-5 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset focus-visible:outline-none sm:px-6',
            className
        )}
        {...props}
    />
)

/** Cột nội dung giới hạn bề rộng để dòng chữ dễ đọc. */
const Stack = ({ className, ...props }: ComponentProps<'div'>): React.JSX.Element => (
    <div className={cn('mx-auto flex w-full max-w-3xl flex-col gap-5', className)} {...props} />
)

/** Nút "cuộn xuống tin mới nhất" nổi ở góc dưới phải. */
const ScrollButton = ({
    className,
    ...props
}: ComponentProps<typeof Button>): React.JSX.Element => (
    <Button
        variant="outline"
        size="icon"
        aria-label={CHAT_MESSAGES.scrollToLatest}
        className={cn('absolute right-4 bottom-4 shadow-overlay', className)}
        {...props}
    >
        <ArrowDown className="size-4" aria-hidden />
    </Button>
)

/** Vùng thông báo cho screen reader (chỉ báo bắt đầu/kết thúc, không đọc từng token). */
const LiveRegion = ({ className, ...props }: ComponentProps<'p'>): React.JSX.Element => (
    <p className={cn('sr-only', className)} aria-live="polite" {...props} />
)

// ─────────────────────────── Component ───────────────────────────

/**
 * MessageList
 *
 * Chức năng chính: hiển thị danh sách tin nhắn của session đang mở.
 *
 * Tính năng:
 * - Tự bám đáy khi AI đang trả lời, nhưng không kéo người dùng xuống nếu họ đã cuộn lên; có nút
 *   "cuộn xuống tin mới nhất" khi cần.
 * - Chỉ báo cho screen reader chỉ phát khi bắt đầu/kết thúc, không phát từng token.
 * - Nội dung AI render Markdown an toàn; tin nhắn người dùng vẫn là text.
 *
 * Cách dùng:
 * @example
 * ```tsx
 * <MessageList sessionId={id} messages={messages} isStreaming={isStreaming} ... />
 * ```
 */
export function MessageList({
    sessionId,
    messages,
    isStreaming,
    retryDisabled,
    historyTruncatedByMessage,
    onRetry
}: MessageListProps): React.JSX.Element {
    const lastMessage = messages[messages.length - 1]
    const lastContentLength = lastMessage
        ? lastMessage.content.length + (lastMessage.reasoning?.length ?? 0)
        : 0

    const { containerRef, isPinned, handleScroll, pinToBottom } = useAutoScroll(sessionId, [
        messages.length,
        lastContentLength,
        isStreaming
    ])

    const userMessageCount = messages.filter((message) => message.role === 'user').length

    // Gửi tin nhắn mới luôn kéo về đáy, kể cả trước đó người dùng đã cuộn lên.
    useEffect(() => {
        if (userMessageCount === 0) return
        pinToBottom()
    }, [userMessageCount, pinToBottom])

    return (
        <Frame>
            <ScrollRegion
                ref={containerRef}
                onScroll={handleScroll}
                role="log"
                aria-label={CHAT_MESSAGES.messageListLabel}
                aria-live="off"
                aria-busy={isStreaming}
                tabIndex={0}
            >
                <Stack>
                    {messages.map((message, index) => {
                        const isLast = index === messages.length - 1
                        const canRetry =
                            isLast &&
                            !isStreaming &&
                            (message.status === 'error' || message.status === 'interrupted')

                        return (
                            <ChatMessage
                                key={message.id}
                                message={message}
                                isStreaming={isStreaming && message.status === 'streaming'}
                                isLast={isLast}
                                canRetry={canRetry}
                                retryDisabled={retryDisabled}
                                historyTruncated={historyTruncatedByMessage[message.id] === true}
                                onRetry={onRetry}
                            />
                        )
                    })}
                </Stack>
            </ScrollRegion>

            {!isPinned ? <ScrollButton onClick={pinToBottom} /> : null}

            <LiveRegion>
                {isStreaming ? CHAT_MESSAGES.announcingStart : CHAT_MESSAGES.announcingDone}
            </LiveRegion>
        </Frame>
    )
}
