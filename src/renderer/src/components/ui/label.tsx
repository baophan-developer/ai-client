import type { ComponentProps } from 'react'
import { cn } from '@/shared/utils/cn'

export interface LabelProps extends ComponentProps<'label'> {
    /** `true` khi trường liên quan không hợp lệ: nhãn chuyển sang màu error. */
    invalid?: boolean
}

// ─────────────────────────── Styled parts ───────────────────────────

/** Nhãn gốc: chữ label-lg, màu chữ chính, mờ đi khi trường bị disable. */
const BaseLabel = ({
    invalid,
    className,
    ...props
}: ComponentProps<'label'> & { invalid: boolean }): React.JSX.Element => (
    <label
        data-invalid={invalid || undefined}
        className={cn(
            'text-label-lg text-on-surface',
            'peer-disabled:cursor-not-allowed peer-disabled:opacity-60',
            'data-[invalid=true]:text-error',
            className
        )}
        {...props}
    />
)

// ─────────────────────────── Component ───────────────────────────

/**
 * Label
 *
 * Chức năng chính: nhãn cho input/select trong form, liên kết với trường qua `htmlFor`.
 *
 * Tính năng:
 * - Dùng token `text-label-lg` (13px, 600) theo MintCode.
 * - Tự mờ và đổi màu error theo trạng thái của trường (`disabled`, `invalid`).
 *
 * Cách dùng:
 * @example
 * ```tsx
 * <Label htmlFor="api-key">API Key</Label>
 * <Input id="api-key" type="password" />
 * <Label htmlFor="api-key" invalid>API Key</Label>
 * ```
 */
export function Label({ invalid = false, ...props }: LabelProps): React.JSX.Element {
    return <BaseLabel invalid={invalid} {...props} />
}
