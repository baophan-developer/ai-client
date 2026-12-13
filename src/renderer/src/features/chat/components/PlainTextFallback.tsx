/**
 * PlainTextFallback
 *
 * Chức năng chính: hiển thị nội dung tin nhắn dạng văn bản thuần khi không thể (hoặc không nên)
 * dùng pipeline Markdown.
 *
 * Tính năng:
 * - Giữ nguyên xuống dòng và khoảng trắng của nội dung gốc.
 * - Có ghi chú tuỳ chọn (lý do hạ cấp) và con trỏ khi đang stream.
 * - Luôn wrap từ dài, không làm vỡ bố cục.
 *
 * Cách dùng:
 * @example
 * ```tsx
 * <PlainTextFallback text={message.content} note="Tin nhắn quá dài…" streaming={isStreaming} />
 * ```
 */
import type { ComponentProps } from 'react'
import { cn } from '@/shared/utils/cn'

interface PlainTextFallbackProps {
    /** Nội dung gốc cần hiển thị nguyên văn. */
    text: string
    /** Ghi chú lý do phải dùng văn bản thuần (không bắt buộc). */
    note?: string
    /** Hiển thị con trỏ khi AI đang viết. */
    streaming?: boolean
    /** Class bổ sung cho khối ngoài. */
    className?: string
}

// ─────────────────────────── Styled parts ───────────────────────────

/** Đoạn văn giữ nguyên xuống dòng, tự ngắt từ dài. */
const Paragraph = ({ className, ...props }: ComponentProps<'p'>): React.JSX.Element => (
    <p className={cn('whitespace-pre-wrap break-words', className)} {...props} />
)

/** Ghi chú nhỏ giải thích vì sao nội dung không được định dạng. */
const Note = ({ className, ...props }: ComponentProps<'p'>): React.JSX.Element => (
    <p
        className={cn(
            'mt-2 rounded-control border border-outline-variant bg-surface-container-low px-2 py-1 text-label-sm text-on-surface-variant',
            className
        )}
        {...props}
    />
)

/** Con trỏ nhấp nháy (chỉ animation khi đang stream). */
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
 * PlainTextFallback
 *
 * Chức năng chính: chế độ hiển thị an toàn cuối cùng cho tin nhắn (quá dài hoặc render lỗi).
 *
 * @param props Nội dung, ghi chú, trạng thái stream và class ngoài.
 * @returns Khối văn bản thuần.
 */
export function PlainTextFallback({
    text,
    note,
    streaming = false,
    className
}: PlainTextFallbackProps): React.JSX.Element {
    return (
        <div className={cn('text-body-md text-on-surface', className)} data-plain-fallback="">
            <Paragraph>
                {text}
                {streaming ? <Caret /> : null}
            </Paragraph>
            {note ? <Note>{note}</Note> : null}
        </div>
    )
}
