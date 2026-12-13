import { useCallback, useRef, useState, type ComponentProps, type KeyboardEvent } from 'react'
import { useStorageStatus } from '@/features/storage'
import { useNow } from '@/shared/hooks/useNow'
import { SESSION_RELATIVE_TIME_REFRESH_MS } from '@/shared/constants/session.constants'
import type { SessionIndexEntry } from '@/shared/validators/session.schema'
import { cn } from '@/shared/utils/cn'
import { useSessions } from '../hooks/useSessions'
import { useSessionsBootstrap } from '../hooks/useSessionsBootstrap'
import { SESSIONS_MESSAGES } from '../sessions.constants'
import { DeleteSessionDialog } from './DeleteSessionDialog'
import { SessionActionsDialog } from './SessionActionsDialog'
import { SessionListItem } from './SessionListItem'
import { SessionListStatus } from './SessionListStatus'

// ─────────────────────────── Styled parts ───────────────────────────

/** Danh sách session: cột, không có bullet, chiếm toàn bộ chiều cao pane. */
const List = ({ className, ...props }: ComponentProps<'ul'>): React.JSX.Element => (
    <ul className={cn('flex flex-col gap-0.5', className)} {...props} />
)

/** Ghi chú khi kho chỉ đọc/ghi lỗi: một dòng nhỏ, viền hairline, không phải hành động. */
const Notice = ({ className, ...props }: ComponentProps<'p'>): React.JSX.Element => (
    <p
        className={cn(
            'mb-2 rounded-control border border-outline-variant bg-surface-container-low px-2.5 py-2 text-label-sm text-on-surface-variant',
            className
        )}
        {...props}
    />
)

// ─────────────────────────── Component ───────────────────────────

/**
 * SessionList
 *
 * Chức năng chính: phần thân sidebar "Sessions Chat" — tải danh sách, chọn, đổi tên inline, xóa có
 * xác nhận, và các trạng thái tải/rỗng/lỗi/chỉ đọc.
 *
 * Tính năng:
 * - D2: lần đầu chưa có session thì tự tạo và mở; D3: nút "Session mới" tái sử dụng session rỗng.
 * - Bàn phím: ↑/↓ chuyển focus giữa các mục; Enter/Space chọn (mặc định của nút); F2 đổi tên;
 *   Delete mở xác nhận xóa. Các phím tắt chỉ tác dụng khi mục đang focus.
 * - Sau khi xóa, focus chuyển tới session đang mở mới.
 * - Khi F4 báo chỉ đọc hoặc ghi lỗi, mọi thao tác sửa bị khóa và có ghi chú giải thích (D9).
 *
 * Cách dùng:
 * @example
 * ```tsx
 * <SessionList />
 * ```
 */
export function SessionList(): React.JSX.Element {
    useSessionsBootstrap()

    const {
        sessions,
        activeSessionId,
        phase,
        error,
        isCreating,
        pendingRenameIds,
        pendingDeleteIds,
        load,
        selectSession,
        renameSession,
        deleteSession
    } = useSessions()
    const { status } = useStorageStatus()

    const now = useNow(SESSION_RELATIVE_TIME_REFRESH_MS)
    const itemRefs = useRef(new Map<string, HTMLButtonElement>())

    const [editingId, setEditingId] = useState<string | null>(null)
    const [actionsTarget, setActionsTarget] = useState<SessionIndexEntry | null>(null)
    const [deleteTarget, setDeleteTarget] = useState<SessionIndexEntry | null>(null)

    const isReadOnly = status?.readOnly === true
    const isWriteUnhealthy = status?.writeHealthy === false
    const actionsDisabled = isReadOnly || isWriteUnhealthy

    const registerItem = useCallback((id: string, element: HTMLButtonElement | null): void => {
        if (element) {
            itemRefs.current.set(id, element)
            return
        }
        itemRefs.current.delete(id)
    }, [])

    const focusItem = useCallback((id: string | null): void => {
        if (id === null) return
        // Chờ React commit xong danh sách mới rồi mới chuyển focus.
        setTimeout(() => itemRefs.current.get(id)?.focus(), 0)
    }, [])

    const handleSelect = useCallback(
        (id: string): void => {
            selectSession(id)
        },
        [selectSession]
    )

    const handleStartRename = useCallback((id: string): void => {
        setEditingId(id)
    }, [])

    const handleRenameSave = useCallback(
        async (id: string, title: string): Promise<boolean> => {
            const saved = await renameSession(id, title)
            if (saved) {
                setEditingId(null)
                focusItem(id)
            }
            return saved
        },
        [renameSession, focusItem]
    )

    const handleRenameCancel = useCallback((): void => {
        const id = editingId
        setEditingId(null)
        focusItem(id)
    }, [editingId, focusItem])

    const handleOpenActions = useCallback((session: SessionIndexEntry): void => {
        setActionsTarget(session)
    }, [])

    const handleDeleteRequest = useCallback((session: SessionIndexEntry): void => {
        setActionsTarget(null)
        setDeleteTarget(session)
    }, [])

    const handleDeleteConfirm = (): void => {
        const target = deleteTarget
        setDeleteTarget(null)
        if (!target) return

        deleteSession(target.id)
            .then((nextActiveId) => {
                // D6: focus chuyển tới session đang mở sau khi xóa (store đã chọn session kế tiếp).
                focusItem(nextActiveId)
            })
            .catch(() => undefined)
    }

    const handleKeyDown = useCallback(
        (event: KeyboardEvent<HTMLElement>, session: SessionIndexEntry): void => {
            const index = sessions.findIndex((item) => item.id === session.id)
            if (index < 0) return

            if (event.key === 'ArrowDown') {
                event.preventDefault()
                const next = sessions[index + 1]
                if (next) focusItem(next.id)
                return
            }

            if (event.key === 'ArrowUp') {
                event.preventDefault()
                const previous = sessions[index - 1]
                if (previous) focusItem(previous.id)
                return
            }

            if (event.key === 'F2') {
                event.preventDefault()
                setEditingId(session.id)
                return
            }

            if (event.key === 'Delete') {
                event.preventDefault()
                setDeleteTarget(session)
            }
        },
        [sessions, focusItem]
    )

    if (sessions.length === 0) {
        if (phase === 'loading' || phase === 'idle') {
            return <SessionListStatus kind="loading" />
        }

        if (phase === 'error') {
            return (
                <SessionListStatus
                    kind="error"
                    message={error?.message}
                    onRetry={() => void load()}
                />
            )
        }

        return <SessionListStatus kind="empty" />
    }

    const notice = isReadOnly
        ? SESSIONS_MESSAGES.readOnlyNote
        : isWriteUnhealthy
          ? SESSIONS_MESSAGES.writeFailingNote
          : null

    return (
        <>
            {notice ? <Notice>{notice}</Notice> : null}

            <List aria-label={SESSIONS_MESSAGES.listLabel} aria-busy={isCreating || undefined}>
                {sessions.map((session) => (
                    <SessionListItem
                        key={session.id}
                        session={session}
                        isActive={session.id === activeSessionId}
                        isEditing={session.id === editingId}
                        isRenaming={pendingRenameIds.includes(session.id)}
                        isDeleting={pendingDeleteIds.includes(session.id)}
                        actionsDisabled={actionsDisabled}
                        now={now}
                        onSelect={handleSelect}
                        onRenameSave={handleRenameSave}
                        onRenameCancel={handleRenameCancel}
                        onOpenActions={handleOpenActions}
                        onKeyDown={handleKeyDown}
                        onRef={registerItem}
                    />
                ))}
            </List>

            <SessionActionsDialog
                session={actionsTarget}
                open={actionsTarget !== null}
                onOpenChange={(open) => {
                    if (!open) setActionsTarget(null)
                }}
                onRename={() => {
                    if (actionsTarget) handleStartRename(actionsTarget.id)
                    setActionsTarget(null)
                }}
                onDelete={() => {
                    if (actionsTarget) handleDeleteRequest(actionsTarget)
                }}
            />

            <DeleteSessionDialog
                session={deleteTarget}
                open={deleteTarget !== null}
                onOpenChange={(open) => {
                    if (!open) setDeleteTarget(null)
                }}
                isPending={deleteTarget !== null && pendingDeleteIds.includes(deleteTarget.id)}
                onConfirm={handleDeleteConfirm}
            />
        </>
    )
}
