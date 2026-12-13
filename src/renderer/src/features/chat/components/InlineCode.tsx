/**
 * InlineCode
 *
 * Chức năng chính: hiển thị mã inline (`code` trong câu văn) theo typography Geist Mono.
 *
 * Tính năng:
 * - Nền tông thấp, bo theo token `rounded-control`, chữ mono cỡ `mono-md`.
 * - Tự ngắt từ dài để không làm vỡ bố cục.
 *
 * Cách dùng:
 * @example
 * ```tsx
 * <InlineCode>const a = 1</InlineCode>
 * ```
 */
import type { ComponentProps } from 'react'
import { cn } from '@/shared/utils/cn'

interface InlineCodeProps {
    /** Nội dung mã. */
    children?: ComponentProps<'code'>['children']
    /** Class bổ sung. */
    className?: string
}

// ─────────────────────────── Styled parts ───────────────────────────

/** Mã inline: nền container, chữ mono, tự wrap. */
const Code = ({ className, ...props }: ComponentProps<'code'>): React.JSX.Element => (
    <code
        className={cn(
            'rounded-control bg-surface-container px-1 py-0.5 font-mono text-mono-md break-words text-on-surface',
            className
        )}
        {...props}
    />
)

// ─────────────────────────── Component ───────────────────────────

/**
 * InlineCode
 *
 * Chức năng chính: render mã nằm trong dòng văn bản.
 *
 * @param props Nội dung và class.
 * @returns Phần tử `code` đã định dạng.
 */
export function InlineCode({ children, className }: InlineCodeProps): React.JSX.Element {
    return <Code className={className}>{children}</Code>
}
