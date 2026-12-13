import type { ComponentProps } from 'react'
import { Pencil, Trash2 } from 'lucide-react'
import {
    Button,
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle
} from '@/components/ui'
import type { SessionIndexEntry } from '@/shared/validators/session.schema'
import { cn } from '@/shared/utils/cn'
import { SESSIONS_MESSAGES } from '../sessions.constants'

interface SessionActionsDialogProps {
    /** Session đang mở menu; `null` khi đóng. */
    session: SessionIndexEntry | null
    /** Trạng thái mở của hộp thoại. */
    open: boolean
    /** Đổi trạng thái mở. */
    onOpenChange: (open: boolean) => void
    /** Người dùng chọn đổi tên. */
    onRename: () => void
    /** Người dùng chọn xóa. */
    onDelete: () => void
}

// ─────────────────────────── Styled parts ───────────────────────────

/** Danh sách hành động xếp dọc, mỗi hành động một nút rộng hết khung. */
const ActionList = ({ className, ...props }: ComponentProps<'div'>): React.JSX.Element => (
    <div className={cn('mt-5 flex flex-col gap-2', className)} {...props} />
)

/** Nút hành động: căn trái, icon bên trái, nhãn cụ thể. */
const ActionButton = ({
    className,
    ...props
}: ComponentProps<typeof Button>): React.JSX.Element => (
    <Button variant="outline" className={cn('w-full justify-start gap-2', className)} {...props} />
)

// ─────────────────────────── Component ───────────────────────────

/**
 * SessionActionsDialog
 *
 * Chức năng chính: hộp thoại chọn thao tác cho một session (đổi tên / xóa).
 *
 * Vì project chưa cài primitive dropdown-menu (và F5 không được thêm dependency), menu được triển
 * khai bằng `Dialog` sẵn có: luôn truy cập được bằng bàn phím, không cần định vị popover thủ công.
 * Đóng hộp thoại xong, Radix tự trả focus về nút đã mở nó.
 *
 * Cách dùng:
 * @example
 * ```tsx
 * <SessionActionsDialog session={target} open={target !== null} onOpenChange={...} ... />
 * ```
 */
export function SessionActionsDialog({
    session,
    open,
    onOpenChange,
    onRename,
    onDelete
}: SessionActionsDialogProps): React.JSX.Element {
    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>{session?.title ?? SESSIONS_MESSAGES.actionsTitle}</DialogTitle>
                    <DialogDescription>{SESSIONS_MESSAGES.actionsDescription}</DialogDescription>
                </DialogHeader>

                <ActionList>
                    <ActionButton onClick={onRename}>
                        <Pencil className="size-4" aria-hidden />
                        {SESSIONS_MESSAGES.renameAction}
                    </ActionButton>
                    <ActionButton variant="destructive-soft" onClick={onDelete}>
                        <Trash2 className="size-4" aria-hidden />
                        {SESSIONS_MESSAGES.deleteAction}
                    </ActionButton>
                </ActionList>
            </DialogContent>
        </Dialog>
    )
}
