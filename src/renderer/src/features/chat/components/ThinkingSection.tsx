import type { ComponentProps } from 'react'
import { useId, useState } from 'react'
import { Brain, ChevronDown } from 'lucide-react'
import { cn } from '@/shared/utils/cn'
import { CHAT_MESSAGES } from '../chat.constants'
import { MessageContent } from './MessageContent'

interface ThinkingSectionProps {
    /** Phần suy luận đã nhận. */
    reasoning: string
    /** Tin nhắn còn đang stream. */
    isStreaming: boolean
    /** Tin nhắn đã có nội dung trả lời (để tự thu gọn phần suy luận). */
    hasContent: boolean
    /** Id tin nhắn, dùng để namespace id trong nội dung suy luận (F7). */
    messageId?: string
    /** Class bổ sung. */
    className?: string
}

// ─────────────────────────── Styled parts ───────────────────────────

/** Khối suy luận: viền hairline, nền tông thấp hơn câu trả lời. */
const Section = ({ className, ...props }: ComponentProps<'section'>): React.JSX.Element => (
    <section
        className={cn(
            'rounded-card border border-outline-variant bg-surface-container-low',
            className
        )}
        {...props}
    />
)

/** Nút tiêu đề: toàn bộ hàng bấm được, có focus ring. */
const Toggle = ({ className, ...props }: ComponentProps<'button'>): React.JSX.Element => (
    <button
        type="button"
        className={cn(
            'flex w-full items-center gap-2 rounded-card px-3 py-2 text-left',
            'text-label-lg text-on-surface-variant transition-colors duration-100 ease-out',
            'hover:bg-surface-container focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
            className
        )}
        {...props}
    />
)

/** Icon não bên trái; nhấp nháy nhẹ khi đang suy nghĩ (tôn trọng reduced-motion qua `motion-safe`). */
const BrainIcon = ({
    active,
    className
}: {
    active: boolean
    className?: string
}): React.JSX.Element => (
    <span
        className={cn('shrink-0 text-secondary', active && 'motion-safe:animate-pulse', className)}
        aria-hidden
    >
        <Brain className="size-4" />
    </span>
)

/** Nhãn co giãn chiếm phần còn lại. */
const ToggleLabel = ({ className, ...props }: ComponentProps<'span'>): React.JSX.Element => (
    <span className={cn('min-w-0 flex-1 truncate', className)} {...props} />
)

/** Chevron xoay theo trạng thái mở. */
const Chevron = ({ expanded }: { expanded: boolean }): React.JSX.Element => (
    <ChevronDown
        className={cn(
            'size-4 shrink-0 transition-transform duration-100 ease-out',
            expanded ? 'rotate-180' : 'rotate-0'
        )}
        aria-hidden
    />
)

/** Nội dung suy luận: chữ nhỏ hơn, giữ xuống dòng, cuộn nếu quá dài. */
const Reasoning = ({ className, ...props }: ComponentProps<'div'>): React.JSX.Element => (
    <div
        className={cn(
            'max-h-64 overflow-y-auto border-t border-outline-variant px-3 py-2',
            'whitespace-pre-wrap break-words text-body-md text-on-surface-variant',
            className
        )}
        {...props}
    />
)

// ─────────────────────────── Component ───────────────────────────

/**
 * ThinkingSection
 *
 * Chức năng chính: hiển thị/collapse phần suy luận của model ("Thinking").
 *
 * Hành vi:
 * - Lúc AI bắt đầu suy nghĩ (chưa có nội dung trả lời) phần này tự mở để người dùng thấy tiến trình.
 * - Khi nội dung trả lời bắt đầu, phần suy luận tự thu gọn (trừ khi người dùng đã tự mở).
 * - Sau khi xong, người dùng có thể mở/đóng bằng bàn phím; nội dung render bằng pipeline Markdown
 *   an toàn ở biến thể `reasoning` (F7).
 *
 * Cách dùng:
 * @example
 * ```tsx
 * <ThinkingSection reasoning={message.reasoning} isStreaming={isStreaming} hasContent={message.content.length > 0} />
 * ```
 */
export function ThinkingSection({
    reasoning,
    isStreaming,
    hasContent,
    messageId,
    className
}: ThinkingSectionProps): React.JSX.Element | null {
    const regionId = useId()
    // `null` = chưa tự chọn: bám theo hành vi tự động (mở khi đang suy nghĩ, thu gọn khi có đáp án).
    const [userExpanded, setUserExpanded] = useState<boolean | null>(null)
    const expanded = userExpanded ?? (isStreaming && !hasContent)

    if (reasoning.trim().length === 0) return null

    const label =
        isStreaming && !hasContent ? CHAT_MESSAGES.thinkingActive : CHAT_MESSAGES.thinkingDone

    return (
        <Section className={className} aria-label={CHAT_MESSAGES.thinkingToggle}>
            <Toggle
                aria-expanded={expanded}
                aria-controls={regionId}
                aria-label={CHAT_MESSAGES.thinkingToggle}
                onClick={() => {
                    setUserExpanded(!expanded)
                }}
            >
                <BrainIcon active={isStreaming && !hasContent} />
                <ToggleLabel>{label}</ToggleLabel>
                <Chevron expanded={expanded} />
            </Toggle>
            {expanded ? (
                <Reasoning id={regionId}>
                    <MessageContent
                        text={reasoning}
                        variant="reasoning"
                        isStreaming={isStreaming}
                        messageId={messageId}
                    />
                </Reasoning>
            ) : null}
        </Section>
    )
}
