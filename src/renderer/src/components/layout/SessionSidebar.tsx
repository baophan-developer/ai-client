import type { ComponentProps } from 'react'
import { PanelLeftClose } from 'lucide-react'
import { Button } from '@/components/ui'
import { NewSessionButton, SessionList } from '@/features/sessions'
import { cn } from '@/shared/utils/cn'
import { SIDEBAR_MESSAGES } from './layout.constants'

interface SessionSidebarProps {
    /** Class bổ sung cho `<aside>` (dùng khi nằm trong cột trái của F9). */
    className?: string
    /** Ẩn cột Session (nếu layout có nút thu gọn). */
    onCollapse?: () => void
}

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

/** Phần đầu sidebar: tiêu đề khu vực session + nút tạo session. */
const Header = ({ className, ...props }: ComponentProps<'div'>): React.JSX.Element => (
    <div
        className={cn(
            'flex h-14 shrink-0 items-center justify-between gap-2 border-b border-outline-variant px-3',
            className
        )}
        {...props}
    />
)

/** Tiêu đề "Sessions Chat". */
const Title = ({ className, ...props }: ComponentProps<'h2'>): React.JSX.Element => (
    <h2 className={cn('truncate text-label-lg text-on-surface', className)} {...props} />
)

/** Cụm nút thao tác ở đầu sidebar. */
const HeaderActions = ({ className, ...props }: ComponentProps<'div'>): React.JSX.Element => (
    <div className={cn('flex shrink-0 items-center gap-1', className)} {...props} />
)

/** Vùng danh sách session; là pane cuộn RIÊNG (cửa sổ không bao giờ cuộn). */
const ListRegion = ({ className, ...props }: ComponentProps<'div'>): React.JSX.Element => (
    <div className={cn('min-h-0 flex-1 overflow-y-auto p-2', className)} {...props} />
)

// ─────────────────────────── Component ───────────────────────────

/**
 * SessionSidebar
 *
 * Chức năng chính: khung sidebar "Sessions Chat" của Workspace, lắp feature Sessions vào các slot
 * mà UI shell đã chừa sẵn.
 *
 * Tính năng:
 * - Header có tiêu đề và nút "Session mới" (logic nằm trong feature Sessions).
 * - Vùng danh sách cuộn riêng, chứa danh sách session + các trạng thái tải/rỗng/lỗi.
 * - Không giữ logic session nào: mọi thứ thuộc feature Sessions.
 *
 * Cách dùng:
 * @example
 * ```tsx
 * <SessionSidebar />
 * ```
 */
export function SessionSidebar({ className, onCollapse }: SessionSidebarProps): React.JSX.Element {
    return (
        <Aside aria-label="Session chat" className={className}>
            <Header>
                <Title>{SIDEBAR_MESSAGES.title}</Title>
                <HeaderActions>
                    <NewSessionButton />
                    {onCollapse ? (
                        <Button
                            variant="ghost"
                            size="icon-sm"
                            aria-label={SIDEBAR_MESSAGES.collapseAction}
                            title={SIDEBAR_MESSAGES.collapseAction}
                            onClick={onCollapse}
                        >
                            <PanelLeftClose className="size-4" aria-hidden />
                        </Button>
                    ) : null}
                </HeaderActions>
            </Header>
            <ListRegion>
                <SessionList />
            </ListRegion>
        </Aside>
    )
}
