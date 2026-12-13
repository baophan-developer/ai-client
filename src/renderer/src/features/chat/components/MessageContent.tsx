/**
 * MessageContent
 *
 * Chức năng chính: hiển thị nội dung một tin nhắn — văn bản thuần hoặc Markdown an toàn (F7).
 *
 * Tính năng:
 * - Tin nhắn người dùng luôn là văn bản thuần; câu trả lời AI (`markdown`) và phần suy luận
 *   (`variant="reasoning"`) dùng pipeline Markdown an toàn của `MarkdownRenderer`.
 * - Nội dung quá dài được hiển thị dạng văn bản thuần kèm ghi chú (D8) — dữ liệu lưu không đổi.
 * - Mỗi tin nhắn được bọc trong error boundary cục bộ: một nội dung hỏng không làm sập khung chat.
 * - Giữ con trỏ nhấp nháy khi đang stream.
 *
 * Tương thích: các prop của F6 (`text`, `streaming`, `markdown`, `className`) vẫn dùng được; các prop
 * mới (`variant`, `isStreaming`, `messageId`) là bổ sung.
 *
 * Cách dùng:
 * @example
 * ```tsx
 * <MessageContent text={message.content} streaming={isStreaming} markdown messageId={message.id} />
 * <MessageContent text={reasoning} variant="reasoning" isStreaming={isStreaming} />
 * ```
 */
import type { ComponentProps } from 'react'
import { cn } from '@/shared/utils/cn'
import {
    ANSWER_RENDERING_LIMITS,
    REASONING_RENDERING_LIMITS,
    RENDERING_MESSAGES,
    type MessageVariant
} from '../rendering.constants'
import { MarkdownRenderer } from './MarkdownRenderer'
import { MessageErrorBoundary } from './MessageErrorBoundary'
import { PlainTextFallback } from './PlainTextFallback'

interface MessageContentProps {
    /** Văn bản của tin nhắn (Markdown thô khi `markdown`/`variant="reasoning"`). */
    text: string
    /** Đang stream: hiển thị con trỏ nhấp nháy ở cuối (prop F6, giữ để tương thích). */
    streaming?: boolean
    /** Hiểu nội dung là Markdown (dùng cho câu trả lời AI; tin nhắn người dùng luôn là text). */
    markdown?: boolean
    /** Biến thể hiển thị: `answer` (mặc định) hoặc `reasoning` cho phần Thinking (D9). */
    variant?: MessageVariant
    /** Đang stream (tên mới của `streaming`; ưu tiên khi có cả hai). */
    isStreaming?: boolean
    /** Id tin nhắn, dùng để namespace id chú thích/tiêu đề (D12). */
    messageId?: string
    /** Class bổ sung. */
    className?: string
}

// ─────────────────────────── Styled parts ───────────────────────────

/** Khối nội dung văn bản thuần: giữ nguyên xuống dòng/khoảng trắng. */
const Body = ({ className, ...props }: ComponentProps<'div'>): React.JSX.Element => (
    <div className={cn('text-body-md text-on-surface', className)} {...props} />
)

/** Đoạn văn thuần, tự động ngắt từ dài. */
const Paragraph = ({ className, ...props }: ComponentProps<'p'>): React.JSX.Element => (
    <p className={cn('whitespace-pre-wrap break-words', className)} {...props} />
)

/** Con trỏ giả khi AI đang viết (animation chỉ dùng cho trạng thái stream). */
const Caret = ({ className, ...props }: ComponentProps<'span'>): React.JSX.Element => (
    <span
        className={cn(
            'ml-0.5 inline-block h-4 w-0.5 translate-y-0.5 bg-secondary motion-safe:animate-pulse',
            className
        )}
        aria-hidden
        {...props}
    />
)

// ─────────────────────────── Component ───────────────────────────

/**
 * MessageContent
 *
 * Chức năng chính: chọn chế độ hiển thị phù hợp và bọc nội dung trong error boundary.
 *
 * @param props Văn bản, trạng thái stream, biến thể, id tin nhắn và class.
 * @returns Nội dung tin nhắn an toàn (Markdown hoặc văn bản thuần).
 */
export function MessageContent({
    text,
    streaming = false,
    markdown = false,
    variant = 'answer',
    isStreaming,
    messageId,
    className
}: MessageContentProps): React.JSX.Element {
    const streamingNow = isStreaming ?? streaming
    const renderMarkdown = markdown || variant === 'reasoning'

    if (!renderMarkdown) {
        return (
            <Body className={className} data-message-content="">
                <Paragraph>
                    {text}
                    {streamingNow ? <Caret /> : null}
                </Paragraph>
            </Body>
        )
    }

    const limits = variant === 'reasoning' ? REASONING_RENDERING_LIMITS : ANSWER_RENDERING_LIMITS
    const tooLong = text.length > limits.maxFullRenderChars

    return (
        <MessageErrorBoundary text={text}>
            {tooLong ? (
                <PlainTextFallback
                    text={text}
                    note={RENDERING_MESSAGES.plainFallbackNote(text.length)}
                    streaming={streamingNow}
                    className={className}
                />
            ) : (
                <MarkdownRenderer
                    text={text}
                    streaming={streamingNow}
                    messageId={messageId}
                    variant={variant}
                    className={className}
                />
            )}
        </MessageErrorBoundary>
    )
}
