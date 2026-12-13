import type { ComponentProps } from 'react'
import { MessageSquarePlus } from 'lucide-react'
import { cn } from '@/shared/utils/cn'
import { SIDEBAR_MESSAGES } from './layout.constants'

// ─────────────────────────── Styled parts ───────────────────────────

/** Sidebar cố định bên trái, nền sáng hơn vùng chat một bước tông. */
const Aside = ({ className, ...props }: ComponentProps<'aside'>): React.JSX.Element => (
    <aside
        className={cn(
            'flex w-72 shrink-0 flex-col border-r border-outline-variant bg-surface-container-lowest',
            className
        )}
        {...props}
    />
)

/** Phần đầu sidebar: tiêu đề khu vực session. */
const Header = ({ className, ...props }: ComponentProps<'div'>): React.JSX.Element => (
    <div
        className={cn(
            'flex h-14 shrink-0 items-center justify-between gap-2 border-b border-outline-variant px-4',
            className
        )}
        {...props}
    />
)

/** Tiêu đề "Sessions Chat". */
const Title = ({ className, ...props }: ComponentProps<'h2'>): React.JSX.Element => (
    <h2 className={cn('text-label-lg text-on-surface', className)} {...props} />
)

/** Vùng danh sách session; là pane cuộn riêng. */
const ListRegion = ({ className, ...props }: ComponentProps<'div'>): React.JSX.Element => (
    <div className={cn('min-h-0 flex-1 overflow-y-auto p-3', className)} {...props} />
)

/** Khối trạng thái rỗng, căn giữa theo chiều dọc của pane. */
const EmptyState = ({ className, ...props }: ComponentProps<'div'>): React.JSX.Element => (
    <div
        className={cn(
            'flex h-full flex-col items-center justify-center gap-2 px-4 text-center',
            className
        )}
        {...props}
    />
)

/** Ô icon của trạng thái rỗng. */
const EmptyIcon = ({ className, ...props }: ComponentProps<'span'>): React.JSX.Element => (
    <span
        className={cn(
            'flex size-10 items-center justify-center rounded-full bg-surface-container text-on-surface-variant',
            className
        )}
        aria-hidden
        {...props}
    />
)

/** Tiêu đề của trạng thái rỗng. */
const EmptyTitle = ({ className, ...props }: ComponentProps<'p'>): React.JSX.Element => (
    <p className={cn('text-title-md text-on-surface', className)} {...props} />
)

/** Mô tả của trạng thái rỗng. */
const EmptyDescription = ({ className, ...props }: ComponentProps<'p'>): React.JSX.Element => (
    <p className={cn('text-body-md text-on-surface-variant', className)} {...props} />
)

// ─────────────────────────── Component ───────────────────────────

/**
 * SessionSidebar
 *
 * Chức năng chính: khung sidebar "Sessions Chat" của Workspace.
 *
 * Tính năng:
 * - Có sẵn vùng tiêu đề, vùng danh sách cuộn riêng và trạng thái rỗng trung tính.
 * - Chừa sẵn chỗ cho nút tạo session và danh sách session của F5; hiện KHÔNG render nút giả.
 *
 * Cách dùng:
 * @example
 * ```tsx
 * <SessionSidebar />
 * ```
 */
export function SessionSidebar(): React.JSX.Element {
    return (
        <Aside aria-label="Session chat">
            <Header>
                <Title>{SIDEBAR_MESSAGES.title}</Title>
                {/* Slot F5: nút "Session mới" sẽ được đặt ở đây khi có backend session. */}
            </Header>
            <ListRegion>
                {/* Slot F5: danh sách session sẽ thay cho trạng thái rỗng này. */}
                <EmptyState>
                    <EmptyIcon>
                        <MessageSquarePlus className="size-5" aria-hidden />
                    </EmptyIcon>
                    <EmptyTitle>{SIDEBAR_MESSAGES.emptyTitle}</EmptyTitle>
                    <EmptyDescription>{SIDEBAR_MESSAGES.emptyDescription}</EmptyDescription>
                </EmptyState>
            </ListRegion>
        </Aside>
    )
}
