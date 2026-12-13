import { memo, type ComponentProps, type KeyboardEvent } from 'react'
import { MoreHorizontal } from 'lucide-react'
import { Button } from '@/components/ui'
import { useSessionGenerating } from '@/shared/stores/sessionActivity.store'
import { DEFAULT_SESSION_TITLE } from '@/shared/constants/session.constants'
import type { SessionIndexEntry } from '@/shared/validators/session.schema'
import { cn } from '@/shared/utils/cn'
import { formatAbsoluteDateTime, formatRelativeTime } from '@/shared/utils/formatRelativeTime'
import { SESSIONS_MESSAGES } from '../sessions.constants'
import { SessionRenameInput } from './SessionRenameInput'

interface SessionListItemProps {
    /** Session cần hiển thị. */
    session: SessionIndexEntry
    /** Đang là session mở. */
    isActive: boolean
    /** Đang sửa tên inline. */
    isEditing: boolean
    /** Đang chờ Main lưu tên mới (optimistic). */
    isRenaming: boolean
    /** Đang chờ Main xóa. */
    isDeleting: boolean
    /** Kho đang chỉ đọc/ghi lỗi: ẩn và vô hiệu hóa mọi thao tác sửa. */
    actionsDisabled: boolean
    /** Mốc thời gian hiện tại để tính nhãn tương đối. */
    now: number
    /** Chọn session. */
    onSelect: (id: string) => void
    /** Lưu tên mới; trả `true` khi thành công. */
    onRenameSave: (id: string, title: string) => Promise<boolean>
    /** Hủy sửa tên. */
    onRenameCancel: () => void
    /** Mở menu thao tác. */
    onOpenActions: (session: SessionIndexEntry) => void
    /** Xử lý phím tắt khi mục đang được focus. */
    onKeyDown: (event: KeyboardEvent<HTMLElement>, session: SessionIndexEntry) => void
    /** Gắn ref cho nút chọn (điều hướng focus bằng bàn phím). */
    onRef: (id: string, element: HTMLButtonElement | null) => void
}

// ─────────────────────────── Styled parts ───────────────────────────

/** Một hàng session: nền nhấn khi đang mở, viền focus do nút bên trong lo. */
const Row = ({ className, ...props }: ComponentProps<'li'>): React.JSX.Element => (
    <li
        className={cn(
            'group flex items-center gap-1 rounded-control px-1 py-0.5',
            'transition-colors duration-100 ease-out',
            className
        )}
        {...props}
    />
)

/** Nút chọn session: chiếm phần lớn hàng, chứa tiêu đề + thời gian. */
const SelectButton = ({
    active,
    className,
    ...props
}: ComponentProps<'button'> & { active: boolean }): React.JSX.Element => (
    <button
        type="button"
        className={cn(
            'flex min-w-0 flex-1 flex-col gap-0.5 rounded-control px-2 py-1.5 text-left',
            'transition-colors duration-100 ease-out',
            'focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
            active ? 'bg-accent' : 'hover:bg-accent',
            className
        )}
        {...props}
    />
)

/** Tiêu đề session: một dòng, cắt bằng ellipsis; mờ khi vẫn là tiêu đề mặc định. */
const TitleText = ({
    muted,
    className,
    ...props
}: ComponentProps<'span'> & { muted: boolean }): React.JSX.Element => (
    <span
        className={cn(
            'block truncate text-body-md',
            muted ? 'text-on-surface-variant' : 'text-on-surface',
            className
        )}
        {...props}
    />
)

/** Dòng phụ hiển thị thời gian tương đối. */
const TimeText = ({ className, ...props }: ComponentProps<'span'>): React.JSX.Element => (
    <span
        className={cn('block text-label-sm text-on-surface-variant tabular-nums', className)}
        {...props}
    />
)

/** Hàng phụ: thời gian + chỉ báo đang tạo câu trả lời. */
const MetaRow = ({ className, ...props }: ComponentProps<'span'>): React.JSX.Element => (
    <span className={cn('flex items-center gap-1.5', className)} {...props} />
)

/** Chấm mint nhấp nháy báo session đang tạo câu trả lời (F6). */
const GeneratingDot = ({ className, ...props }: ComponentProps<'span'>): React.JSX.Element => (
    <span
        className={cn(
            'size-1.5 shrink-0 rounded-full bg-secondary motion-safe:animate-pulse',
            className
        )}
        aria-hidden
        {...props}
    />
)

/** Nút "thao tác": hiện khi hover/focus trên desktop, luôn hiện trên màn hình nhỏ (touch). */
const ActionsButton = ({
    className,
    ...props
}: ComponentProps<typeof Button>): React.JSX.Element => (
    <Button
        variant="ghost"
        size="icon-sm"
        className={cn(
            'shrink-0 text-on-surface-variant',
            'opacity-100 sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100 sm:focus-visible:opacity-100',
            className
        )}
        {...props}
    />
)

// ─────────────────────────── Component ───────────────────────────

/**
 * SessionListItem
 *
 * Chức năng chính: một dòng trong danh sách session — chọn, hiển thị thời gian, sửa tên inline và
 * mở menu thao tác.
 *
 * Tính năng:
 * - Tiêu đề một dòng, cắt ellipsis nhưng vẫn có tooltip (`title`) đầy đủ; tiêu đề mặc định hiển thị
 *   mờ để phân biệt với tên người dùng đặt.
 * - Nút thao tác hiện khi hover/focus (desktop) và luôn hiện trên màn hình nhỏ.
 * - Đang xóa/đang lưu tên thì mờ và không nhận tương tác.
 * - `aria-current` cho mục đang mở.
 *
 * Cách dùng:
 * @example
 * ```tsx
 * <SessionListItem session={session} isActive={isActive} ... />
 * ```
 */
export const SessionListItem = memo(function SessionListItem({
    session,
    isActive,
    isEditing,
    isRenaming,
    isDeleting,
    actionsDisabled,
    now,
    onSelect,
    onRenameSave,
    onRenameCancel,
    onOpenActions,
    onKeyDown,
    onRef
}: SessionListItemProps): React.JSX.Element {
    const relativeTime = formatRelativeTime(session.updatedAt, now)
    const absoluteTime = formatAbsoluteDateTime(session.updatedAt)
    const isPending = isRenaming || isDeleting
    const isGenerating = useSessionGenerating(session.id)

    /** Phím tắt sửa/xóa chỉ hoạt động khi kho cho phép ghi. */
    const handleItemKeyDown = (event: KeyboardEvent<HTMLElement>): void => {
        if (actionsDisabled && (event.key === 'F2' || event.key === 'Delete')) return
        onKeyDown(event, session)
    }

    return (
        <Row
            className={cn(isPending && 'opacity-60')}
            aria-busy={isDeleting || isGenerating || undefined}
        >
            {isEditing ? (
                <SessionRenameInput
                    initialTitle={session.title}
                    onSave={(title) => onRenameSave(session.id, title)}
                    onCancel={onRenameCancel}
                />
            ) : (
                <>
                    <SelectButton
                        ref={(element) => onRef(session.id, element)}
                        active={isActive}
                        aria-current={isActive ? 'true' : undefined}
                        title={session.title}
                        disabled={isDeleting}
                        onClick={() => onSelect(session.id)}
                        onKeyDown={handleItemKeyDown}
                    >
                        <TitleText muted={session.title === DEFAULT_SESSION_TITLE}>
                            {session.title}
                        </TitleText>
                        <MetaRow>
                            <TimeText
                                title={
                                    absoluteTime
                                        ? SESSIONS_MESSAGES.updatedAtTooltip(absoluteTime)
                                        : undefined
                                }
                            >
                                {relativeTime}
                            </TimeText>
                            {isGenerating ? (
                                <>
                                    <GeneratingDot />
                                    <span className="sr-only">
                                        {SESSIONS_MESSAGES.generatingIndicator}
                                    </span>
                                </>
                            ) : null}
                        </MetaRow>
                    </SelectButton>

                    <ActionsButton
                        aria-label={SESSIONS_MESSAGES.actionsFor(session.title)}
                        title={SESSIONS_MESSAGES.actionsFor(session.title)}
                        disabled={isPending || actionsDisabled}
                        onClick={() => onOpenActions(session)}
                    >
                        <MoreHorizontal className="size-4" aria-hidden />
                    </ActionsButton>
                </>
            )}
        </Row>
    )
})
