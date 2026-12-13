import type { ComponentProps } from 'react'
import { cn } from '@/shared/utils/cn'
import { CHAT_MESSAGES } from '../chat.constants'

// ─────────────────────────── Styled parts ───────────────────────────

/** Vùng chờ chiếm chỗ danh sách tin nhắn. */
const Region = ({ className, ...props }: ComponentProps<'div'>): React.JSX.Element => (
    <div
        className={cn('flex min-h-0 flex-1 flex-col overflow-hidden px-4 py-5 sm:px-6', className)}
        {...props}
    />
)

/** Cột skeleton khớp bề rộng danh sách thật. */
const Stack = ({ className, ...props }: ComponentProps<'div'>): React.JSX.Element => (
    <div className={cn('mx-auto flex w-full max-w-3xl flex-col gap-5', className)} {...props} />
)

/** Một dòng xương mờ; `motion-safe` để tắt nhấp nháy khi giảm chuyển động. */
const Bone = ({ className, ...props }: ComponentProps<'div'>): React.JSX.Element => (
    <div
        className={cn('rounded-control bg-surface-container motion-safe:animate-pulse', className)}
        {...props}
    />
)

/** Hàng user giả lập: bong bóng bên phải. */
const UserRow = (): React.JSX.Element => (
    <div className="flex flex-col items-end gap-1.5">
        <Bone className="h-3 w-10" />
        <Bone className="h-10 w-2/5 rounded-card" />
    </div>
)

/** Hàng assistant giả lập: avatar + các dòng nội dung. */
const AssistantRow = (): React.JSX.Element => (
    <div className="flex flex-col gap-2">
        <div className="flex items-center gap-1.5">
            <Bone className="size-6 rounded-full" />
            <Bone className="h-3 w-8" />
        </div>
        <Bone className="h-4 w-11/12" />
        <Bone className="h-4 w-4/5" />
    </div>
)

// ─────────────────────────── Component ───────────────────────────

/**
 * ChatLoadingSkeleton
 *
 * Chức năng chính: skeleton tĩnh (có nhấp nháy nhẹ, tôn trọng reduced-motion) khi đang tải tin nhắn.
 *
 * Skeleton giữ đúng nhịp bố cục của `MessageList` để tránh nhảy layout khi dữ liệu về.
 *
 * @example
 * ```tsx
 * {status === 'loading' ? <ChatLoadingSkeleton /> : <MessageList ... />}
 * ```
 */
export function ChatLoadingSkeleton(): React.JSX.Element {
    return (
        <Region role="group" aria-label={CHAT_MESSAGES.loading} aria-busy="true">
            <Stack>
                <UserRow />
                <AssistantRow />
                <UserRow />
                <AssistantRow />
            </Stack>
        </Region>
    )
}
