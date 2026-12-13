import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle
} from '@/components/ui'
import type { SessionIndexEntry } from '@/shared/validators/session.schema'
import { SESSIONS_MESSAGES } from '../sessions.constants'

interface DeleteSessionDialogProps {
    /** Session cần xóa; `null` khi không có. */
    session: SessionIndexEntry | null
    /** Trạng thái mở của hộp thoại. */
    open: boolean
    /** Đổi trạng thái mở. */
    onOpenChange: (open: boolean) => void
    /** Đang chờ Main xác nhận xóa. */
    isPending: boolean
    /** Người dùng xác nhận xóa. */
    onConfirm: () => void
}

/**
 * DeleteSessionDialog
 *
 * Chức năng chính: hộp thoại xác nhận xóa session (D6 — luôn hỏi).
 *
 * Tính năng:
 * - Tiêu đề session hiển thị dạng VĂN BẢN THUẦN trong mô tả; không render HTML/Markdown.
 * - Nút xác nhận dùng `destructive`, nút hủy là mặc định để tránh xóa nhầm.
 * - Khóa nút xác nhận khi đang chờ Main.
 *
 * Cách dùng:
 * @example
 * ```tsx
 * <DeleteSessionDialog session={target} open={target !== null} onConfirm={...} />
 * ```
 */
export function DeleteSessionDialog({
    session,
    open,
    onOpenChange,
    isPending,
    onConfirm
}: DeleteSessionDialogProps): React.JSX.Element {
    return (
        <AlertDialog open={open} onOpenChange={onOpenChange}>
            <AlertDialogContent>
                <AlertDialogHeader>
                    <AlertDialogTitle>{SESSIONS_MESSAGES.deleteDialogTitle}</AlertDialogTitle>
                    <AlertDialogDescription>
                        {session
                            ? SESSIONS_MESSAGES.deleteDialogDescription(session.title)
                            : SESSIONS_MESSAGES.deleteDialogTitle}
                    </AlertDialogDescription>
                </AlertDialogHeader>

                <AlertDialogFooter>
                    <AlertDialogCancel disabled={isPending}>
                        {SESSIONS_MESSAGES.deleteCancel}
                    </AlertDialogCancel>
                    <AlertDialogAction disabled={isPending} onClick={onConfirm}>
                        {SESSIONS_MESSAGES.deleteConfirm}
                    </AlertDialogAction>
                </AlertDialogFooter>
            </AlertDialogContent>
        </AlertDialog>
    )
}
