import type { ComponentProps } from 'react'
import { cva } from 'class-variance-authority'
import { resolveCredentialTone, type CredentialTone } from '@/components/common/credentialStatus'
import type { CredentialStatus } from '@/shared/types/credential'
import { cn } from '@/shared/utils/cn'

interface CredentialStatusBadgeProps {
    /** Trạng thái credential hiện tại; `null` khi chưa đọc xong hoặc đọc thất bại. */
    status: CredentialStatus | null
    /** `true` khi đang đọc trạng thái (hiện nhãn "đang kiểm tra"). */
    isLoading?: boolean
    /** Class bổ sung cho phần tử ngoài cùng. */
    className?: string
}

// ─────────────────────────── Styled parts ───────────────────────────

const badgeVariants = cva(
    'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-label-sm whitespace-nowrap',
    {
        variants: {
            tone: {
                /** Key đã lưu an toàn: mint = trạng thái tốt. */
                configured: 'bg-secondary-container text-on-secondary-container',
                /** Chưa có key: trung tính, không dùng màu trạng thái. */
                missing: 'bg-surface-container text-on-surface-variant',
                /** OS không có kho mã hóa: error. */
                blocked: 'bg-error-container text-on-error-container',
                /** Đang đọc: trung tính. */
                loading: 'bg-surface-container text-on-surface-variant'
            }
        },
        defaultVariants: { tone: 'missing' }
    }
)

const dotVariants = cva('size-1.5 rounded-full', {
    variants: {
        tone: {
            configured: 'bg-secondary',
            missing: 'bg-outline',
            blocked: 'bg-error',
            loading: 'bg-outline'
        }
    },
    defaultVariants: { tone: 'missing' }
})

/** Viên thuốc trạng thái, màu theo `tone`. */
const Pill = ({
    tone,
    className,
    ...props
}: ComponentProps<'span'> & { tone: CredentialTone }): React.JSX.Element => (
    <span className={cn(badgeVariants({ tone }), className)} {...props} />
)

/** Chấm tròn báo trạng thái (chỉ trang trí). */
const Dot = ({ tone }: { tone: CredentialTone }): React.JSX.Element => (
    <span className={dotVariants({ tone })} aria-hidden />
)

// ─────────────────────────── Logic trình bày ───────────────────────────

/** Nhãn ngắn của từng trạng thái. */
const BADGE_LABELS: Record<CredentialTone, string> = {
    configured: 'API Key đã cấu hình',
    missing: 'Chưa có API Key',
    blocked: 'Thiếu kho mã hóa',
    loading: 'Đang kiểm tra API Key'
}

// ─────────────────────────── Component ───────────────────────────

/**
 * CredentialStatusBadge
 *
 * Chức năng chính: chỉ báo ngắn gọn trạng thái NVIDIA API Key, dùng ở header và ở trang Cài đặt.
 *
 * Tính năng:
 * - Bốn trạng thái: đã cấu hình (mint), chưa cấu hình, thiếu kho mã hóa (error), đang kiểm tra.
 * - `role="status"` để screen reader thông báo khi trạng thái đổi.
 * - Không nhận và không hiển thị bất kỳ phần nào của key.
 *
 * Cách dùng:
 * @example
 * ```tsx
 * <CredentialStatusBadge status={status} isLoading={isLoading} />
 * ```
 */
export function CredentialStatusBadge({
    status,
    isLoading = false,
    className
}: CredentialStatusBadgeProps): React.JSX.Element {
    const tone = resolveCredentialTone(status, isLoading)

    return (
        <Pill tone={tone} className={className} role="status">
            <Dot tone={tone} />
            {BADGE_LABELS[tone]}
        </Pill>
    )
}
