import type { ComponentProps } from 'react'
import { Plus } from 'lucide-react'
import { Button } from '@/components/ui'
import { useStorageStatus } from '@/features/storage'
import { APP_COMMAND_SHORTCUTS } from '@/shared/constants/appCommand.constants'
import { cn } from '@/shared/utils/cn'
import { formatShortcut } from '@/shared/utils/formatShortcut'
import { useSessions } from '../hooks/useSessions'
import { SESSIONS_MESSAGES } from '../sessions.constants'
import { focusComposerSlot } from '../utils/focusComposer'

interface NewSessionButtonProps {
    /** Class bổ sung cho nút. */
    className?: string
}

// ─────────────────────────── Styled parts ───────────────────────────

/** Nút tạo session: nhỏ, đặt trong header sidebar. */
const Trigger = ({ className, ...props }: ComponentProps<typeof Button>): React.JSX.Element => (
    <Button variant="primary" size="sm" className={cn('shrink-0', className)} {...props} />
)

// ─────────────────────────── Component ───────────────────────────

/**
 * NewSessionButton
 *
 * Chức năng chính: nút "Session mới" trong header sidebar, tạo hoặc tái sử dụng session rỗng.
 *
 * Tính năng:
 * - Khóa khi đang tạo, khi kho chỉ đọc hoặc khi lần ghi gần nhất thất bại (D9), kèm giải thích qua
 *   tooltip (`title`) để người dùng biết vì sao.
 * - D3: nếu session đang mở chưa có tin nhắn, nút chỉ kích hoạt lại session đó (không tạo thêm).
 * - Sau khi tạo/chọn session, focus được chuyển tới ô soạn tin nhắn nếu F6 đã đặt input vào slot.
 *
 * Cách dùng:
 * @example
 * ```tsx
 * <NewSessionButton />
 * ```
 */
export function NewSessionButton({ className }: NewSessionButtonProps): React.JSX.Element {
    const { isCreating, createSession } = useSessions()
    const { status } = useStorageStatus()

    const isReadOnly = status?.readOnly === true
    const isWriteUnhealthy = status?.writeHealthy === false
    const disabled = isCreating || isReadOnly || isWriteUnhealthy

    const disabledReason = isReadOnly
        ? SESSIONS_MESSAGES.readOnlyNote
        : isWriteUnhealthy
          ? SESSIONS_MESSAGES.writeFailingNote
          : undefined

    const handleClick = async (): Promise<void> => {
        await createSession()
        focusComposerSlot()
    }

    return (
        <Trigger
            className={className}
            disabled={disabled}
            aria-busy={isCreating || undefined}
            aria-label={SESSIONS_MESSAGES.newSessionLabel}
            title={
                disabledReason ??
                `${SESSIONS_MESSAGES.newSession} (${formatShortcut(APP_COMMAND_SHORTCUTS['session.new'])})`
            }
            onClick={() => void handleClick()}
        >
            <Plus className="size-4" aria-hidden />
            {SESSIONS_MESSAGES.newSession}
        </Trigger>
    )
}
