/**
 * MathFallback
 *
 * Chức năng chính: hiển thị nguồn một công thức khi không thể render KaTeX (quá dài, quá nhiều
 * công thức, hoặc lỗi phân tích) kèm ghi chú ngắn (D6).
 *
 * Tính năng:
 * - Không bao giờ ném lỗi và không phụ thuộc KaTeX.
 * - Hiển thị nguồn TeX dạng mã, màu dịu, có ghi chú tiếng Việt.
 *
 * Cách dùng:
 * @example
 * ```tsx
 * <MathFallback source="\frac{1}{2}" block />
 * ```
 */
import type { ComponentProps } from 'react'
import { cn } from '@/shared/utils/cn'
import { RENDERING_MESSAGES } from '../rendering.constants'

interface MathFallbackProps {
    /** Nguồn TeX gốc. */
    source: string
    /** Hiển thị dạng khối (công thức display) thay vì trong dòng. */
    block?: boolean
    /** Class bổ sung. */
    className?: string
}

// ─────────────────────────── Styled parts ───────────────────────────

/** Khung nguồn công thức: viền hairline, nền tông thấp, chữ mono. */
const Frame = ({
    block,
    className,
    ...props
}: ComponentProps<'span'> & { block: boolean }): React.JSX.Element => (
    <span
        className={cn(
            'my-1 rounded-control border border-outline-variant bg-surface-container-low px-2 py-1 font-mono text-mono-sm break-words text-on-surface-variant',
            block ? 'block overflow-x-auto' : 'inline-block',
            className
        )}
        {...props}
    />
)

/** Nguồn TeX gốc. */
const Source = ({ className, ...props }: ComponentProps<'code'>): React.JSX.Element => (
    <code className={cn('whitespace-pre-wrap break-words', className)} {...props} />
)

/** Ghi chú lý do không render được công thức. */
const Note = ({ className, ...props }: ComponentProps<'span'>): React.JSX.Element => (
    <span
        className={cn('mt-1 block font-sans text-label-sm text-on-surface-variant', className)}
        {...props}
    />
)

// ─────────────────────────── Component ───────────────────────────

/**
 * MathFallback
 *
 * Chức năng chính: chế độ dự phòng cho công thức toán.
 *
 * @param props Nguồn, kiểu khối và class.
 * @returns Khung nguồn công thức kèm ghi chú.
 */
export function MathFallback({
    source,
    block = false,
    className
}: MathFallbackProps): React.JSX.Element {
    return (
        <Frame block={block} className={className} data-math-fallback="">
            <Source>{source}</Source>
            <Note>{RENDERING_MESSAGES.mathFallback}</Note>
        </Frame>
    )
}
