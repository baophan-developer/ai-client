import type { ComponentProps, ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Button } from '@/components/ui'
import { cn } from '@/shared/utils/cn'

interface ChatPanelStateProps {
    /** Icon đại diện trạng thái. */
    icon: LucideIcon
    /** Sắc thái icon. */
    tone?: 'neutral' | 'warning' | 'error'
    /** Tiêu đề chính. */
    title: string
    /** Mô tả ngắn. */
    description?: string
    /** Hành động dạng liên kết (mở Cài đặt...). */
    link?: { label: string; to: string }
    /** Hành động dạng nút (thử lại...). */
    action?: { label: string; onClick: () => void; disabled?: boolean }
    /** Nội dung thêm (ví dụ nút thử lại phụ). */
    children?: ReactNode
    /** Class bổ sung. */
    className?: string
}

// ─────────────────────────── Styled parts ───────────────────────────

/** Khung giữa vùng tin nhắn. */
const Container = ({ className, ...props }: ComponentProps<'div'>): React.JSX.Element => (
    <div
        className={cn(
            'flex min-h-0 flex-1 items-center justify-center overflow-y-auto p-6',
            className
        )}
        {...props}
    />
)

/** Card trạng thái: nền trắng, viền hairline, canh giữa. */
const Card = ({ className, ...props }: ComponentProps<'div'>): React.JSX.Element => (
    <div
        className={cn(
            'flex w-full max-w-md flex-col items-center gap-3 rounded-card border border-outline-variant bg-surface-container-lowest p-6 text-center',
            className
        )}
        {...props}
    />
)

/** Ô icon tròn theo sắc thái. */
const IconBox = ({
    tone,
    children,
    className,
    ...props
}: ComponentProps<'span'> & {
    tone: NonNullable<ChatPanelStateProps['tone']>
}): React.JSX.Element => (
    <span
        className={cn(
            'flex size-11 items-center justify-center rounded-full',
            tone === 'error'
                ? 'bg-error-container text-on-error-container'
                : tone === 'warning'
                  ? 'bg-tertiary-container text-on-tertiary-container'
                  : 'bg-secondary-container text-on-secondary-container',
            className
        )}
        aria-hidden
        {...props}
    >
        {children}
    </span>
)

/** Tiêu đề card. */
const Title = ({ className, ...props }: ComponentProps<'p'>): React.JSX.Element => (
    <p className={cn('text-title-md text-on-surface', className)} {...props} />
)

/** Mô tả card. */
const Description = ({ className, ...props }: ComponentProps<'p'>): React.JSX.Element => (
    <p className={cn('text-body-md text-on-surface-variant', className)} {...props} />
)

/** Hàng hành động. */
const Actions = ({ className, ...props }: ComponentProps<'div'>): React.JSX.Element => (
    <div
        className={cn('mt-1 flex flex-wrap items-center justify-center gap-2', className)}
        {...props}
    />
)

/** Liên kết sang Cài đặt. */
const SettingsLink = ({ className, ...props }: ComponentProps<typeof Link>): React.JSX.Element => (
    <Link
        className={cn('text-label-lg text-secondary underline underline-offset-4', className)}
        {...props}
    />
)

// ─────────────────────────── Component ───────────────────────────

/**
 * ChatPanelState
 *
 * Chức năng chính: khối trạng thái giữa vùng chat (chưa chọn session, đang tải, lỗi, thiếu key...).
 *
 * Tính năng:
 * - Hiển thị icon + tiêu đề + mô tả + tối đa một hành động chính (liên kết hoặc nút).
 * - Dùng chung token với các empty state của shell.
 *
 * Cách dùng:
 * @example
 * ```tsx
 * <ChatPanelState icon={KeyRound} title="Chưa kết nối API Key" link={{ label: 'Mở Cài đặt', to: '/settings' }} />
 * ```
 */
export function ChatPanelState({
    icon: Icon,
    tone = 'neutral',
    title,
    description,
    link,
    action,
    children,
    className
}: ChatPanelStateProps): React.JSX.Element {
    return (
        <Container className={className}>
            <Card>
                <IconBox tone={tone}>
                    <Icon className="size-5" />
                </IconBox>
                <Title>{title}</Title>
                {description ? <Description>{description}</Description> : null}

                {link || action ? (
                    <Actions>
                        {link ? <SettingsLink to={link.to}>{link.label}</SettingsLink> : null}
                        {action ? (
                            <Button
                                variant="outline"
                                size="sm"
                                onClick={action.onClick}
                                disabled={action.disabled}
                            >
                                {action.label}
                            </Button>
                        ) : null}
                    </Actions>
                ) : null}

                {children}
            </Card>
        </Container>
    )
}
