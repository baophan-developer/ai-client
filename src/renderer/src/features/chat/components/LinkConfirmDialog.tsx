/**
 * LinkConfirmDialog
 *
 * Chức năng chính: hộp thoại xác nhận trước khi mở một liên kết từ nội dung AI ra trình duyệt hệ
 * thống (D4).
 *
 * Tính năng:
 * - Hiển thị văn bản liên kết, tên miền (punycode) và URL ĐẦY ĐỦ đã chuẩn hóa để lộ thủ thuật
 *   homograph/IDN.
 * - Cảnh báo khi chuỗi chứa ký tự bidi/zero-width.
 * - Ba hành động: mở bằng trình duyệt (qua IPC `external:open`), sao chép liên kết, hủy.
 * - Lỗi mở liên kết hiển thị ngay trong hộp thoại, không đóng hộp thoại.
 *
 * Cách dùng:
 * @example
 * ```tsx
 * <LinkConfirmDialog open={open} onOpenChange={setOpen} url="https://example.com" linkText="Trang chủ" />
 * ```
 */
import { useState, type ComponentProps } from 'react'
import { AlertTriangle, ExternalLink } from 'lucide-react'
import {
    Button,
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle
} from '@/components/ui'
import { cn } from '@/shared/utils/cn'
import { useCopyToClipboard } from '@/shared/hooks/useCopyToClipboard'
import { RENDERING_MESSAGES } from '../rendering.constants'
import { openExternalLink } from '../services/external-link.service'
import { describeUrl, hasHiddenCharacters, neutralizeForDisplay } from '../utils/linkUrl'

interface LinkConfirmDialogProps {
    /** Trạng thái mở của hộp thoại. */
    open: boolean
    /** Đổi trạng thái mở (Radix gọi khi Escape/bấm nền). */
    onOpenChange: (open: boolean) => void
    /** URL đã chuẩn hóa (chỉ `http`/`https`/`mailto`). */
    url: string
    /** Văn bản hiển thị của liên kết. */
    linkText: string
}

// ─────────────────────────── Styled parts ───────────────────────────

/** Nhóm thông tin chi tiết của liên kết. */
const Details = ({ className, ...props }: ComponentProps<'div'>): React.JSX.Element => (
    <div className={cn('mt-4 flex flex-col gap-3', className)} {...props} />
)

/** Một cặp nhãn + giá trị. */
const Field = ({
    label,
    children
}: {
    label: string
    children: React.ReactNode
}): React.JSX.Element => (
    <div className="flex flex-col gap-0.5">
        <span className="text-label-sm text-on-surface-variant">{label}</span>
        {children}
    </div>
)

/** Văn bản liên kết, giữ xuống dòng, ngắt từ dài. */
const LinkText = ({ className, ...props }: ComponentProps<'p'>): React.JSX.Element => (
    <p className={cn('text-body-md break-words text-on-surface', className)} {...props} />
)

/** URL/tên miền dạng mono, cho phép xuống dòng giữa chừng. */
const UrlText = ({ className, ...props }: ComponentProps<'p'>): React.JSX.Element => (
    <p className={cn('font-mono text-mono-sm break-all text-on-surface', className)} {...props} />
)

/** Cảnh báo (ký tự ẩn hoặc lỗi mở liên kết). */
const Warning = ({ className, ...props }: ComponentProps<'p'>): React.JSX.Element => (
    <p
        role="alert"
        className={cn(
            'flex items-start gap-1.5 rounded-control border border-error/40 bg-error-container px-2 py-1 text-label-sm text-on-error-container',
            className
        )}
        {...props}
    />
)

/** Icon cảnh báo trong khung cảnh báo. */
const WarningIcon = ({ className, ...props }: ComponentProps<'span'>): React.JSX.Element => (
    <span className={cn('mt-0.5 shrink-0', className)} aria-hidden {...props}>
        <AlertTriangle className="size-4" />
    </span>
)

// ─────────────────────────── Component ───────────────────────────

/**
 * LinkConfirmDialog
 *
 * Chức năng chính: xác nhận và mở liên kết ngoài một cách có kiểm soát.
 *
 * @param props Trạng thái mở, URL, văn bản liên kết và handler đổi trạng thái.
 * @returns Hộp thoại modal.
 */
export function LinkConfirmDialog({
    open,
    onOpenChange,
    url,
    linkText
}: LinkConfirmDialogProps): React.JSX.Element {
    const { status, copy } = useCopyToClipboard()
    const [error, setError] = useState<string | null>(null)
    const details = describeUrl(url)
    const safeLinkText = neutralizeForDisplay(linkText)
    const hasHidden = hasHiddenCharacters(url) || hasHiddenCharacters(linkText)

    // Đổi trạng thái hộp thoại (mở hoặc đóng) luôn xóa lỗi cũ, nên mở lại không thấy lỗi lần trước.
    const handleOpenChange = (next: boolean): void => {
        setError(null)
        onOpenChange(next)
    }

    const handleOpen = async (): Promise<void> => {
        const result = await openExternalLink(url)
        if (result.ok) {
            onOpenChange(false)
            return
        }
        setError(RENDERING_MESSAGES.linkOpenFailed)
    }

    return (
        <Dialog open={open} onOpenChange={handleOpenChange}>
            <DialogContent className="max-w-md">
                <DialogHeader>
                    <DialogTitle>{RENDERING_MESSAGES.linkDialogTitle}</DialogTitle>
                    <DialogDescription>
                        {RENDERING_MESSAGES.linkDialogDescription}
                    </DialogDescription>
                </DialogHeader>

                <Details>
                    <Field label={RENDERING_MESSAGES.linkTextLabel}>
                        <LinkText>
                            {safeLinkText.length > 0
                                ? safeLinkText
                                : RENDERING_MESSAGES.internalLink}
                        </LinkText>
                    </Field>
                    <Field label={RENDERING_MESSAGES.linkHostLabel}>
                        <UrlText>{details.host}</UrlText>
                    </Field>
                    <Field label={RENDERING_MESSAGES.linkUrlLabel}>
                        <UrlText>{details.full}</UrlText>
                    </Field>
                    {hasHidden ? (
                        <Warning>
                            <WarningIcon />
                            <span>{RENDERING_MESSAGES.linkHiddenCharacters}</span>
                        </Warning>
                    ) : null}
                    {error ? (
                        <Warning>
                            <WarningIcon />
                            <span>{error}</span>
                        </Warning>
                    ) : null}
                </Details>

                <DialogFooter>
                    <Button variant="ghost" onClick={() => handleOpenChange(false)}>
                        {RENDERING_MESSAGES.linkCancel}
                    </Button>
                    <Button
                        variant="outline"
                        onClick={() => {
                            void copy(url)
                        }}
                    >
                        {status === 'copied'
                            ? RENDERING_MESSAGES.linkCopied
                            : RENDERING_MESSAGES.linkCopy}
                    </Button>
                    <Button onClick={() => void handleOpen()}>
                        <ExternalLink className="size-4" aria-hidden />
                        {RENDERING_MESSAGES.linkOpen}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    )
}
