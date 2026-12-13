import { KeyRound } from 'lucide-react'
import {
    Button,
    Dialog,
    DialogClose,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle
} from '@/components/ui'
import { ApiKeyForm } from './ApiKeyForm'
import { SETTINGS_MESSAGES } from '../settings.constants'

interface ApiKeyDialogProps {
    /** Trạng thái mở của hộp thoại. */
    open: boolean
    /** Gọi khi hộp thoại đổi trạng thái mở/đóng. */
    onOpenChange: (open: boolean) => void
    /** `true` khi đã có key: tiêu đề chuyển thành "Thay API Key". */
    configured: boolean
}

/**
 * ApiKeyDialog
 *
 * Chức năng chính: hộp thoại thêm mới hoặc thay thế NVIDIA API Key từ trang Cài đặt.
 *
 * Tính năng:
 * - Dùng lại `ApiKeyForm` (validate, IPC, reset ô nhập sau khi lưu).
 * - Nút "Hủy" nằm trong footer của form; lưu thành công thì tự đóng.
 * - Nội dung không hiển thị key đã lưu, chỉ hướng dẫn nhập key mới.
 *
 * Cách dùng:
 * @example
 * ```tsx
 * <ApiKeyDialog open={open} onOpenChange={setOpen} configured={isConfigured} />
 * ```
 */
export function ApiKeyDialog({
    open,
    onOpenChange,
    configured
}: ApiKeyDialogProps): React.JSX.Element {
    const title = configured
        ? SETTINGS_MESSAGES.replaceDialogTitle
        : SETTINGS_MESSAGES.addDialogTitle

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="max-w-md">
                <DialogHeader>
                    <div className="flex items-center gap-2">
                        <KeyRound className="size-4 text-secondary" aria-hidden />
                        <DialogTitle>{title}</DialogTitle>
                    </div>
                    <DialogDescription>{SETTINGS_MESSAGES.keyDialogDescription}</DialogDescription>
                </DialogHeader>
                <ApiKeyForm
                    className="mt-4"
                    label={SETTINGS_MESSAGES.apiKeyDialogLabel}
                    onSaved={() => onOpenChange(false)}
                >
                    <DialogClose asChild>
                        <Button variant="outline">{SETTINGS_MESSAGES.cancelAction}</Button>
                    </DialogClose>
                </ApiKeyForm>
            </DialogContent>
        </Dialog>
    )
}
