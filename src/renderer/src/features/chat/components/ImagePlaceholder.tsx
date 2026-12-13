/**
 * ImagePlaceholder
 *
 * Chức năng chính: biểu diễn một ảnh trong Markdown mà KHÔNG tải ảnh (D3).
 *
 * Tính năng:
 * - Không tạo `<img>`, không có `src`, không bao giờ phát sinh request mạng.
 * - Hiển thị nhãn "Hình ảnh không được tải", alt text và URL dạng văn bản trơ.
 * - URL và alt được làm sạch ký tự bidi/zero-width trước khi hiển thị.
 *
 * Cách dùng:
 * @example
 * ```tsx
 * <ImagePlaceholder alt="Sơ đồ kiến trúc" url="https://example.com/a.png" />
 * ```
 */
import type { ComponentProps } from 'react'
import { ImageOff } from 'lucide-react'
import { cn } from '@/shared/utils/cn'
import { RENDERING_MESSAGES } from '../rendering.constants'
import { neutralizeForDisplay } from '../utils/linkUrl'

interface ImagePlaceholderProps {
    /** Mô tả thay thế (alt text) do model viết. */
    alt?: string
    /** URL gốc của ảnh; chỉ hiển thị dạng văn bản, không bao giờ được tải. */
    url?: string
    /** Class bổ sung. */
    className?: string
}

// ─────────────────────────── Styled parts ───────────────────────────

/** Khung placeholder: viền dashed, nền tông thấp, không tương tác. */
const Frame = ({ className, ...props }: ComponentProps<'span'>): React.JSX.Element => (
    <span
        className={cn(
            'my-1 inline-flex max-w-full flex-wrap items-center gap-1.5 rounded-control border border-dashed border-outline-variant bg-surface-container-low px-2 py-1 text-label-sm text-on-surface-variant',
            className
        )}
        {...props}
    />
)

/** Icon ảnh bị chặn. */
const BlockedIcon = ({ className, ...props }: ComponentProps<'span'>): React.JSX.Element => (
    <span className={cn('shrink-0', className)} aria-hidden {...props}>
        <ImageOff className="size-4" />
    </span>
)

/** Nhãn "không tải ảnh". */
const Label = ({ className, ...props }: ComponentProps<'span'>): React.JSX.Element => (
    <span className={cn('font-semibold', className)} {...props} />
)

/** Alt text dạng văn bản trơ. */
const AltText = ({ className, ...props }: ComponentProps<'span'>): React.JSX.Element => (
    <span className={cn('break-all', className)} {...props} />
)

/** URL dạng văn bản trơ (có thể xuống dòng). */
const UrlText = ({ className, ...props }: ComponentProps<'span'>): React.JSX.Element => (
    <span className={cn('break-all font-mono text-mono-sm', className)} {...props} />
)

// ─────────────────────────── Component ───────────────────────────

/**
 * ImagePlaceholder
 *
 * Chức năng chính: thay thế ảnh trong nội dung AI bằng placeholder chỉ đọc.
 *
 * @param props Alt text, URL gốc và class.
 * @returns Placeholder trơ, không tải tài nguyên.
 */
export function ImagePlaceholder({
    alt,
    url,
    className
}: ImagePlaceholderProps): React.JSX.Element {
    const safeAlt = alt ? neutralizeForDisplay(alt).trim() : ''
    const safeUrl = url ? neutralizeForDisplay(url).trim() : ''

    return (
        <Frame className={className} data-image-placeholder="">
            <BlockedIcon />
            <Label>{RENDERING_MESSAGES.imageNotLoaded}</Label>
            {safeAlt.length > 0 ? <AltText>{RENDERING_MESSAGES.imageAlt(safeAlt)}</AltText> : null}
            {safeUrl.length > 0 ? <UrlText>{safeUrl}</UrlText> : null}
        </Frame>
    )
}
