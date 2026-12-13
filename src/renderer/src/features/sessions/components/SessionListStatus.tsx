import type { ComponentProps } from 'react'
import { AlertTriangle, MessageSquarePlus } from 'lucide-react'
import { Button } from '@/components/ui'
import { cn } from '@/shared/utils/cn'
import { SESSIONS_MESSAGES } from '../sessions.constants'

interface SessionListStatusProps {
    /** Loại trạng thái cần hiển thị. */
    kind: 'loading' | 'empty' | 'error'
    /** Câu chữ lỗi (khi `kind === 'error'`). */
    message?: string
    /** Thử tải lại (khi `kind === 'error'`). */
    onRetry?: () => void
}

// ─────────────────────────── Styled parts ───────────────────────────

/** Khối trạng thái căn giữa theo chiều dọc của pane. */
const Container = ({ className, ...props }: ComponentProps<'div'>): React.JSX.Element => (
    <div
        className={cn(
            'flex h-full flex-col items-center justify-center gap-2 px-4 text-center',
            className
        )}
        {...props}
    />
)

/** Nhóm ba thanh xương (skeleton) tĩnh, không animation để đúng quy ước chuyển động. */
const SkeletonGroup = ({ className, ...props }: ComponentProps<'div'>): React.JSX.Element => (
    <div className={cn('flex w-full flex-col gap-2', className)} aria-hidden {...props} />
)

/** Một dòng xương giả lập chiều cao một mục session. */
const SkeletonRow = ({
    width,
    className,
    ...props
}: ComponentProps<'div'> & { width: 'full' | 'short' }): React.JSX.Element => (
    <div
        className={cn(
            'rounded-control bg-surface-container px-2 py-1.5',
            width === 'short' ? 'w-4/5' : 'w-full',
            className
        )}
        {...props}
    >
        <div className="h-4 w-full rounded bg-surface-container-high" />
        <div className="mt-1 h-3 w-2/5 rounded bg-surface-container-high" />
    </div>
)

/** Ô icon tròn của trạng thái rỗng/lỗi. */
const IconBox = ({
    tone,
    children,
    className,
    ...props
}: ComponentProps<'span'> & { tone: 'neutral' | 'error' }): React.JSX.Element => (
    <span
        className={cn(
            'flex size-10 items-center justify-center rounded-full',
            tone === 'error'
                ? 'bg-error-container text-on-error-container'
                : 'bg-surface-container text-on-surface-variant',
            className
        )}
        aria-hidden
        {...props}
    >
        {children}
    </span>
)

/** Tiêu đề trạng thái. */
const Title = ({ className, ...props }: ComponentProps<'p'>): React.JSX.Element => (
    <p className={cn('text-title-md text-on-surface', className)} {...props} />
)

/** Mô tả trạng thái. */
const Description = ({ className, ...props }: ComponentProps<'p'>): React.JSX.Element => (
    <p className={cn('text-body-md text-on-surface-variant', className)} {...props} />
)

// ─────────────────────────── Component ───────────────────────────

/**
 * SessionListStatus
 *
 * Chức năng chính: hiển thị trạng thái tải/rỗng/lỗi của danh sách session.
 *
 * Tính năng:
 * - Loading là skeleton tĩnh (không animation) để không vi phạm quy ước motion của design-system.
 * - Lỗi có nút "Thử lại" gọi lại `load`.
 * - Không render control giả hay nội dung giả khác.
 *
 * Cách dùng:
 * @example
 * ```tsx
 * <SessionListStatus kind="error" message={error.message} onRetry={() => void load()} />
 * ```
 */
export function SessionListStatus({
    kind,
    message,
    onRetry
}: SessionListStatusProps): React.JSX.Element {
    if (kind === 'loading') {
        return (
            <Container aria-busy="true" aria-label={SESSIONS_MESSAGES.loadingLabel}>
                <SkeletonGroup>
                    <SkeletonRow width="full" />
                    <SkeletonRow width="short" />
                    <SkeletonRow width="full" />
                </SkeletonGroup>
            </Container>
        )
    }

    if (kind === 'error') {
        return (
            <Container>
                <IconBox tone="error">
                    <AlertTriangle className="size-5" />
                </IconBox>
                <Title>{SESSIONS_MESSAGES.errorTitle}</Title>
                <Description>{message ?? SESSIONS_MESSAGES.errorTitle}</Description>
                <Button variant="outline" size="sm" onClick={onRetry}>
                    {SESSIONS_MESSAGES.retryAction}
                </Button>
            </Container>
        )
    }

    return (
        <Container>
            <IconBox tone="neutral">
                <MessageSquarePlus className="size-5" />
            </IconBox>
            <Title>{SESSIONS_MESSAGES.emptyTitle}</Title>
            <Description>{SESSIONS_MESSAGES.emptyDescription}</Description>
        </Container>
    )
}
