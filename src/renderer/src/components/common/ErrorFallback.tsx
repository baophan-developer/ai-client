/**
 * ErrorFallback
 *
 * Chức năng chính: giao diện dự phòng dùng chung cho error boundary (F8, A2).
 *
 * Tính năng:
 * - Chỉ hiện câu chữ thân thiện + MÃ LỖI ngắn; không hiện stack/message kỹ thuật.
 * - Nút "Tải lại giao diện" (hoặc "Thử lại" cho một vùng) và nút sao chép mã lỗi (có phản hồi 2 s).
 * - Dùng token MintCode, không cần provider/theme bên ngoài.
 *
 * Cách dùng:
 * @example
 * ```tsx
 * <ErrorFallback scope="app" errorId="err_1a2b3c4d" onReload={() => window.location.reload()} />
 * ```
 */
import type { ComponentProps } from 'react'
import { AlertTriangle, Check, Copy } from 'lucide-react'
import { Button } from '@/components/ui'
import { cn } from '@/shared/utils/cn'
import { ERROR_MESSAGES } from '@/shared/constants/error.constants'
import { useCopyToClipboard } from '@/shared/hooks/useCopyToClipboard'

interface ErrorFallbackProps {
    /** `app` cho toàn giao diện, `panel` cho một vùng nội dung. */
    scope: 'app' | 'panel'
    /** Mã lỗi ngắn để đối chiếu log. */
    errorId: string
    /** Hành động khôi phục (tải lại hoặc reset boundary). */
    onReload: () => void
    /** Class bổ sung. */
    className?: string
}

// ─────────────────────────── Styled parts ───────────────────────────

/** Khung fallback căn giữa; nền theo token để dùng được cả hai theme. */
const Frame = ({ className, ...props }: ComponentProps<'div'>): React.JSX.Element => (
    <div
        className={cn(
            'flex min-h-full w-full flex-col items-center justify-center gap-3 bg-background px-6 py-10 text-center',
            className
        )}
        {...props}
    />
)

/** Khối nội dung giới hạn bề rộng để dễ đọc. */
const Card = ({ className, ...props }: ComponentProps<'div'>): React.JSX.Element => (
    <div
        className={cn(
            'flex max-w-md flex-col items-center gap-3 rounded-card border border-outline-variant bg-surface-container-lowest px-6 py-6',
            className
        )}
        {...props}
    />
)

/** Icon cảnh báo. */
const WarningIcon = ({ className, ...props }: ComponentProps<'span'>): React.JSX.Element => (
    <span className={cn('text-warning', className)} aria-hidden {...props}>
        <AlertTriangle className="size-6" />
    </span>
)

/** Tiêu đề fallback. */
const Title = ({ className, ...props }: ComponentProps<'h2'>): React.JSX.Element => (
    <h2 className={cn('text-title-md text-on-surface', className)} {...props} />
)

/** Mô tả fallback. */
const Description = ({ className, ...props }: ComponentProps<'p'>): React.JSX.Element => (
    <p className={cn('text-body-md text-on-surface-variant', className)} {...props} />
)

/** Mã lỗi dạng mono, chọn được để người dùng sao chép thủ công nếu cần. */
const ErrorId = ({ className, ...props }: ComponentProps<'code'>): React.JSX.Element => (
    <code
        className={cn(
            'rounded-control bg-surface-container px-2 py-1 font-mono text-mono-sm break-all text-on-surface',
            className
        )}
        {...props}
    />
)

/** Hàng nút hành động. */
const Actions = ({ className, ...props }: ComponentProps<'div'>): React.JSX.Element => (
    <div
        className={cn('mt-1 flex flex-wrap items-center justify-center gap-2', className)}
        {...props}
    />
)

/** Phản hồi sao chép mã lỗi (aria-live để screen reader nghe). */
const CopyFeedback = ({ className, ...props }: ComponentProps<'span'>): React.JSX.Element => (
    <span
        className={cn('text-label-sm text-on-surface-variant', className)}
        aria-live="polite"
        {...props}
    />
)

// ─────────────────────────── Component ───────────────────────────

/**
 * ErrorFallback
 *
 * Chức năng chính: hiển thị trạng thái lỗi an toàn cho người dùng.
 *
 * @param props Phạm vi, mã lỗi, hành động khôi phục và class.
 * @returns Khối fallback.
 */
export function ErrorFallback({
    scope,
    errorId,
    onReload,
    className
}: ErrorFallbackProps): React.JSX.Element {
    const { status, copy } = useCopyToClipboard()
    const title = scope === 'app' ? ERROR_MESSAGES.appTitle : ERROR_MESSAGES.panelTitle
    const description =
        scope === 'app' ? ERROR_MESSAGES.appDescription : ERROR_MESSAGES.panelDescription
    const reloadLabel = scope === 'app' ? ERROR_MESSAGES.reload : ERROR_MESSAGES.retry

    return (
        <Frame className={className} role="alert" data-error-fallback={scope}>
            <Card>
                <WarningIcon />
                <Title>{title}</Title>
                <Description>{description}</Description>
                <p className="text-label-sm text-on-surface-variant">
                    {ERROR_MESSAGES.errorIdLabel}
                </p>
                <ErrorId>{errorId}</ErrorId>
                <Actions>
                    <Button variant="primary" onClick={onReload}>
                        {reloadLabel}
                    </Button>
                    <Button
                        variant="outline"
                        onClick={() => {
                            void copy(errorId)
                        }}
                    >
                        {status === 'copied' ? (
                            <Check className="size-4" aria-hidden />
                        ) : (
                            <Copy className="size-4" aria-hidden />
                        )}
                        {ERROR_MESSAGES.copyErrorId}
                    </Button>
                </Actions>
                <CopyFeedback>
                    {status === 'copied'
                        ? ERROR_MESSAGES.copied
                        : status === 'failed'
                          ? ERROR_MESSAGES.copyFailed
                          : ''}
                </CopyFeedback>
            </Card>
        </Frame>
    )
}
