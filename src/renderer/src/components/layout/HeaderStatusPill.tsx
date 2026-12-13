import type { ComponentProps } from 'react'
import { cva } from 'class-variance-authority'
import { resolveCredentialTone, type CredentialTone } from '@/components/common/credentialStatus'
import { MODEL_DISPLAY_NAME } from '@/shared/constants/model.constants'
import type { CredentialStatus } from '@/shared/types/credential'
import { cn } from '@/shared/utils/cn'
import { HEADER_STATUS_LABELS } from './layout.constants'

interface HeaderStatusPillProps {
    /** Trạng thái credential hiện tại; `null` khi chưa đọc xong. */
    status: CredentialStatus | null
    /** `true` khi đang đọc trạng thái. */
    isLoading?: boolean
    /** Class bổ sung cho viên thuốc. */
    className?: string
}

// ─────────────────────────── Styled parts ───────────────────────────

const dotVariants = cva('size-1.5 shrink-0 rounded-full', {
    variants: {
        tone: {
            /** Key đã lưu: mint = trạng thái tốt. */
            configured: 'bg-secondary-container',
            /** Chưa có key: trung tính, không dùng màu trạng thái. */
            missing: 'bg-on-primary-container/50',
            /** OS thiếu kho mã hóa: error. */
            blocked: 'bg-error',
            /** Đang đọc: trung tính. */
            loading: 'bg-on-primary-container/50'
        }
    },
    defaultVariants: { tone: 'missing' }
})

/** Viên thuốc nằm trên header navy: nền sáng mờ, chữ sáng, không dùng shadow. */
const Pill = ({ className, ...props }: ComponentProps<'span'>): React.JSX.Element => (
    <span
        className={cn(
            'inline-flex max-w-xs items-center gap-2 rounded-full border border-on-primary-container/20',
            'bg-on-primary-container/10 px-3 py-1.5 text-label-sm whitespace-nowrap text-on-primary-container',
            className
        )}
        {...props}
    />
)

/** Chấm tròn báo trạng thái (chỉ trang trí). */
const Dot = ({ tone }: { tone: CredentialTone }): React.JSX.Element => (
    <span className={dotVariants({ tone })} aria-hidden />
)

/** Phần chữ có thể cắt bớt khi cửa sổ hẹp. */
const Label = ({ className, ...props }: ComponentProps<'span'>): React.JSX.Element => (
    <span className={cn('truncate', className)} {...props} />
)

// ─────────────────────────── Component ───────────────────────────

/**
 * HeaderStatusPill
 *
 * Chức năng chính: chỉ báo model cố định kèm trạng thái API Key trên header navy của app.
 *
 * Tính năng:
 * - Chỉ hiển thị metadata không nhạy cảm: tên model + trạng thái key, không bao giờ là key.
 * - Là nhãn trạng thái (`role="status"`), không phải control chọn model.
 * - Màu chấm theo `resolveCredentialTone` để khớp badge trong Cài đặt.
 *
 * Cách dùng:
 * @example
 * ```tsx
 * <HeaderStatusPill status={status} isLoading={isLoading} />
 * ```
 */
export function HeaderStatusPill({
    status,
    isLoading = false,
    className
}: HeaderStatusPillProps): React.JSX.Element {
    const tone = resolveCredentialTone(status, isLoading)

    return (
        <Pill className={className} role="status">
            <Dot tone={tone} />
            <Label>
                {MODEL_DISPLAY_NAME} · {HEADER_STATUS_LABELS[tone]}
            </Label>
        </Pill>
    )
}
