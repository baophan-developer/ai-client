/**
 * MarkdownLink
 *
 * Chức năng chính: render liên kết trong nội dung AI mà KHÔNG bao giờ điều hướng cửa sổ ứng dụng
 * (D4).
 *
 * Tính năng:
 * - Chỉ `http`, `https`, `mailto` (sau khi chuẩn hóa) mới trở thành nút mở liên kết; scheme lạ,
 *   URL tương đối và URL có `user:pass@` chỉ còn là văn bản.
 * - Mọi cú nhấp đều `preventDefault`; mở thật đi qua hộp thoại xác nhận + IPC `external:open`.
 * - Liên kết neo nội bộ (`#id`, ví dụ chú thích) chỉ cuộn trong trang, không đổi URL.
 *
 * Cách dùng:
 * @example
 * ```tsx
 * <MarkdownLink href="https://example.com" text="Ví dụ">Ví dụ</MarkdownLink>
 * ```
 */
import { useState, type ComponentProps, type MouseEvent, type ReactNode } from 'react'
import { Button } from '@/components/ui'
import { cn } from '@/shared/utils/cn'
import { neutralizeForDisplay, normalizeExternalUrl } from '../utils/linkUrl'
import { LinkConfirmDialog } from './LinkConfirmDialog'

interface MarkdownLinkProps {
    /** `href` đã qua sanitize (có thể undefined hoặc rỗng). */
    href?: string
    /** Văn bản thuần của liên kết, dùng cho hộp thoại xác nhận. */
    text?: string
    /** id do plugin footnote sinh ra; cần giữ để liên kết quay lại hoạt động. */
    id?: string
    /** Nội dung hiển thị. */
    children?: ReactNode
}

// ─────────────────────────── Styled parts ───────────────────────────

/** Liên kết nội bộ trong tài liệu (chú thích): vẫn là `<a>` để screen reader nhận là liên kết. */
const FragmentLink = ({ className, ...props }: ComponentProps<'a'>): React.JSX.Element => (
    <a
        className={cn('text-secondary underline underline-offset-2 break-words', className)}
        {...props}
    />
)

/** Liên kết ngoài dạng nút nhưng trông như liên kết; wrap được trong câu văn. */
const LinkButton = ({ className, ...props }: ComponentProps<typeof Button>): React.JSX.Element => (
    <Button
        variant="link"
        size="sm"
        className={cn(
            'inline h-auto !px-0 py-0 text-body-md font-normal whitespace-normal underline underline-offset-2',
            className
        )}
        {...props}
    />
)

/** Văn bản của liên kết không an toàn (không phải phần tử tương tác). */
const InvalidLinkText = ({ className, ...props }: ComponentProps<'span'>): React.JSX.Element => (
    <span className={cn('break-words', className)} {...props} />
)

// ─────────────────────────── Component ───────────────────────────

/**
 * MarkdownLink
 *
 * Chức năng chính: hiển thị và xử lý một liên kết Markdown.
 *
 * @param props `href`, văn bản, id và nội dung.
 * @returns Nút mở liên kết (kèm hộp thoại), neo nội bộ, hoặc văn bản thuần.
 */
export function MarkdownLink({ href, text, id, children }: MarkdownLinkProps): React.JSX.Element {
    const [open, setOpen] = useState(false)
    // Văn bản thuần được làm sạch ký tự bidi/zero-width trước khi hiển thị; phần tử con giữ nguyên.
    const label = typeof children === 'string' ? neutralizeForDisplay(children) : children

    if (typeof href === 'string' && href.startsWith('#')) {
        const handleFragmentClick = (event: MouseEvent<HTMLAnchorElement>): void => {
            event.preventDefault() // không đổi URL của cửa sổ ứng dụng
            const target = document.getElementById(href.slice(1))
            target?.scrollIntoView({ block: 'nearest' })
        }

        return (
            <FragmentLink href={href} id={id} onClick={handleFragmentClick}>
                {label}
            </FragmentLink>
        )
    }

    const safeUrl = normalizeExternalUrl(href)
    if (!safeUrl) {
        return <InvalidLinkText>{label}</InvalidLinkText>
    }

    return (
        <>
            <LinkButton type="button" aria-haspopup="dialog" onClick={() => setOpen(true)}>
                {label}
            </LinkButton>
            <LinkConfirmDialog
                open={open}
                onOpenChange={setOpen}
                url={safeUrl}
                linkText={text ?? ''}
            />
        </>
    )
}
