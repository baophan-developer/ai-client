import type { ComponentProps } from 'react'
import { History, Trash2 } from 'lucide-react'
import type { RecentWorkspace } from '@/shared/types/workspace'
import { cn } from '@/shared/utils/cn'
import { WORKSPACE_MESSAGES } from '../workspace.constants'

interface RecentWorkspaceListProps {
    /** Danh sách workspace gần đây từ Main. */
    recent: RecentWorkspace[]
    /** Mở workspace (chỉ gọi với mục còn khả dụng). */
    onOpen: (id: string) => void
    /** Xóa khỏi danh sách gần đây. */
    onRemove: (id: string) => void
    /** Đang bận thao tác khác. */
    disabled?: boolean
    /** Class bổ sung. */
    className?: string
}

// ─────────────────────────── Styled parts ───────────────────────────

/** Danh sách gần đây xếp dọc. */
const List = ({ className, ...props }: ComponentProps<'ul'>): React.JSX.Element => (
    <ul className={cn('flex flex-col gap-1', className)} {...props} />
)

/** Một mục gần đây. */
const Row = ({ className, ...props }: ComponentProps<'li'>): React.JSX.Element => (
    <li className={cn('flex items-center gap-1', className)} {...props} />
)

/** Nút mở workspace gần đây. */
const OpenButton = ({
    unavailable,
    className,
    ...props
}: ComponentProps<'button'> & { unavailable: boolean }): React.JSX.Element => (
    <button
        type="button"
        className={cn(
            'flex min-w-0 flex-1 items-center gap-2 rounded-control px-2 py-1.5 text-left text-body-md transition-colors duration-100 ease-out hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-60',
            unavailable && 'text-on-surface-variant',
            className
        )}
        {...props}
    />
)

/** Icon lịch sử. */
const HistoryIcon = (): React.JSX.Element => (
    <History className="size-4 shrink-0 text-on-surface-variant" aria-hidden />
)

/** Cột nhãn tên + đường dẫn hiển thị. */
const Labels = (props: ComponentProps<'span'>): React.JSX.Element => (
    <span className="flex min-w-0 flex-1 flex-col" {...props} />
)

/** Tên workspace. */
const Name = (props: ComponentProps<'span'>): React.JSX.Element => (
    <span className="truncate text-label-lg text-on-surface" {...props} />
)

/** Nhãn đường dẫn/không khả dụng. */
const Detail = ({
    unavailable,
    ...props
}: ComponentProps<'span'> & { unavailable: boolean }): React.JSX.Element => (
    <span
        className={cn(
            'truncate font-mono text-mono-sm',
            unavailable ? 'text-error' : 'text-on-surface-variant'
        )}
        {...props}
    />
)

/** Nút xóa khỏi danh sách. */
const RemoveButton = (props: ComponentProps<'button'>): React.JSX.Element => (
    <button
        type="button"
        className="inline-flex size-7 shrink-0 items-center justify-center rounded-control text-on-surface-variant transition-colors duration-100 ease-out hover:bg-error-container hover:text-on-error-container focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        {...props}
    >
        <Trash2 className="size-4" aria-hidden />
    </button>
)

// ─────────────────────────── Component ───────────────────────────

/**
 * RecentWorkspaceList
 *
 * Chức năng chính: hiển thị workspace gần đây, đánh dấu mục không còn khả dụng và cho phép xóa.
 *
 * Cách dùng:
 * @example
 * ```tsx
 * <RecentWorkspaceList recent={recent} onOpen={openRecent} onRemove={removeRecent} />
 * ```
 */
export function RecentWorkspaceList({
    recent,
    onOpen,
    onRemove,
    disabled = false,
    className
}: RecentWorkspaceListProps): React.JSX.Element {
    return (
        <List className={className} aria-label={WORKSPACE_MESSAGES.recentTitle}>
            {recent.map((item) => (
                <Row key={item.id}>
                    <OpenButton
                        unavailable={!item.available}
                        disabled={disabled || !item.available}
                        onClick={() => onOpen(item.id)}
                        title={item.displayPath}
                    >
                        <HistoryIcon />
                        <Labels>
                            <Name>{item.name}</Name>
                            <Detail unavailable={!item.available}>
                                {item.available
                                    ? item.displayPath
                                    : `${item.displayPath} · ${WORKSPACE_MESSAGES.recentUnavailable}`}
                            </Detail>
                        </Labels>
                    </OpenButton>
                    <RemoveButton
                        aria-label={WORKSPACE_MESSAGES.removeRecent(item.name)}
                        title={WORKSPACE_MESSAGES.removeRecent(item.name)}
                        disabled={disabled}
                        onClick={() => onRemove(item.id)}
                    />
                </Row>
            ))}
        </List>
    )
}
