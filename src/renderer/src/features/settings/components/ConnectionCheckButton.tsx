import type { ComponentProps } from 'react'
import { PlugZap } from 'lucide-react'
import { Button } from '@/components/ui'
import { cn } from '@/shared/utils/cn'
import { SETTINGS_MESSAGES } from '../settings.constants'

interface ConnectionCheckButtonProps {
    /** `true` khi không được kiểm tra (chưa có key hoặc thiếu kho mã hóa an toàn). */
    disabled?: boolean
    /** `true` khi một lần kiểm tra đang chạy. */
    isChecking: boolean
    /** Gọi khi người dùng bấm nút. */
    onClick: () => void
    /** Class bổ sung cho nút. */
    className?: string
}

// ─────────────────────────── Styled parts ───────────────────────────

/** Nút "Kiểm tra": viền hairline vì đây là hành động phụ của thẻ key. */
const CheckButton = ({ className, ...props }: ComponentProps<typeof Button>): React.JSX.Element => (
    <Button variant="outline" className={cn(className)} {...props} />
)

/** Icon ổn định cho cả hai trạng thái (không dùng animation lặp theo design-system §7). */
const CheckIcon = (): React.JSX.Element => <PlugZap aria-hidden />

// ─────────────────────────── Component ───────────────────────────

/**
 * ConnectionCheckButton
 *
 * Chức năng chính: nút "Kiểm tra" trên thẻ API Key, có trạng thái nghẽn khi đang chạy.
 *
 * Tính năng:
 * - Tự vô hiệu hóa khi thiếu key / thiếu kho mã hóa, hoặc khi đang kiểm tra.
 * - Đổi nhãn sang "Đang kiểm tra…" và đặt `aria-busy` để screen reader biết.
 * - Không tự gọi mạng: hành vi nằm trong `useConnectionCheck`; component chỉ nhận props.
 *
 * Cách dùng:
 * @example
 * ```tsx
 * <ConnectionCheckButton isChecking={isChecking} onClick={() => void check()} disabled={!canCheck} />
 * ```
 */
export function ConnectionCheckButton({
    disabled = false,
    isChecking,
    onClick,
    className
}: ConnectionCheckButtonProps): React.JSX.Element {
    return (
        <CheckButton
            onClick={onClick}
            disabled={disabled || isChecking}
            aria-busy={isChecking}
            className={className}
        >
            <CheckIcon />
            {isChecking
                ? SETTINGS_MESSAGES.checkConnectionRunning
                : SETTINGS_MESSAGES.checkConnectionAction}
        </CheckButton>
    )
}
