import type { ComponentProps } from 'react'
import { cn } from '@/shared/utils/cn'
import { MarkdownContent } from './MarkdownContent'

interface MessageContentProps {
    /** Văn bản thuần của tin nhắn. */
    text: string
    /** Đang stream: hiển thị con trỏ nhấp nháy ở cuối. */
    streaming?: boolean
    /** Hiểu nội dung là Markdown (dùng cho câu trả lời của AI; tin nhắn người dùng luôn là text). */
    markdown?: boolean
    /** Class bổ sung. */
    className?: string
}

// ─────────────────────────── Styled parts ───────────────────────────

/** Khối nội dung: giữ nguyên xuống dòng/khoảng trắng, không render HTML/Markdown. */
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
 * Chức năng chính: hiển thị nội dung tin nhắn — văn bản thuần hoặc Markdown an toàn.
 *
 * Tính năng:
 * - Tin nhắn người dùng luôn là văn bản thuần; câu trả lời AI có thể render Markdown GFM.
 * - Markdown được sanitize, không bật HTML thô, không tải ảnh từ xa.
 * - Hiển thị con trỏ nhấp nháy khi đang stream (chỉ animation cho trạng thái đang chạy).
 * - Component này là export công khai để F7 thay phần hiển thị mà không đổi bố cục message.
 *
 * Cách dùng:
 * @example
 * ```tsx
 * <MessageContent text={message.content} streaming={message.status === 'streaming'} />
 * <MessageContent text={answer} markdown streaming={isStreaming} />
 * ```
 */
export function MessageContent({
    text,
    streaming = false,
    markdown = false,
    className
}: MessageContentProps): React.JSX.Element {
    if (markdown) {
        return <MarkdownContent text={text} streaming={streaming} className={className} />
    }

    return (
        <Body className={className} data-message-content="">
            <Paragraph>
                {text}
                {streaming ? <Caret /> : null}
            </Paragraph>
        </Body>
    )
}
