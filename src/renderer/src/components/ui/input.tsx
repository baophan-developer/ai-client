import type { ComponentProps } from 'react'
import type { LucideIcon } from 'lucide-react'
import { cn } from '@/shared/utils/cn'

export interface InputProps extends ComponentProps<'input'> {
    /** Icon lucide đặt bên trái ô nhập (ví dụ ô tìm kiếm). Bỏ trống thì không có icon. */
    icon?: LucideIcon
    /** `true` khi giá trị không hợp lệ: viền và focus ring chuyển sang màu error. */
    invalid?: boolean
}

// ─────────────────────────── Styled parts ───────────────────────────

/** Khung bọc khi ô nhập có icon; giữ icon định vị theo ô nhập. */
const Field = ({ className, ...props }: ComponentProps<'div'>): React.JSX.Element => (
    <div className={cn('relative w-full', className)} {...props} />
)

/** Icon trang trí nằm trong ô nhập, không nhận sự kiện chuột. */
const IconSlot = ({ icon: Icon }: { icon: LucideIcon }): React.JSX.Element => (
    <Icon
        className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-on-surface-variant"
        aria-hidden
    />
)

/** Ô nhập gốc: viền hairline, bo 8px, focus ring mint (`ring`). */
const BaseInput = ({
    invalid,
    hasIcon,
    className,
    ...props
}: ComponentProps<'input'> & { invalid: boolean; hasIcon: boolean }): React.JSX.Element => (
    <input
        aria-invalid={invalid || undefined}
        className={cn(
            'h-10 w-full rounded-control border border-outline-variant bg-surface-container-lowest px-3',
            'text-body-md text-on-surface placeholder:text-on-surface-variant',
            'transition-colors duration-100 ease-out',
            'focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
            'disabled:cursor-not-allowed disabled:opacity-50',
            'aria-[invalid=true]:border-error aria-[invalid=true]:focus-visible:ring-error',
            'file:border-0 file:bg-transparent file:text-label-lg file:text-on-surface',
            hasIcon && 'pl-9',
            className
        )}
        {...props}
    />
)

// ─────────────────────────── Component ───────────────────────────

/**
 * Input
 *
 * Chức năng chính: ô nhập một dòng của MintCode, có biến thể kèm icon bên trái.
 *
 * Tính năng:
 * - Focus ring mint, viền chuyển sang `error` khi `invalid`.
 * - Trạng thái `disabled` mờ 50% và không nhận tương tác.
 * - Luôn cao 40px để thẳng hàng với `<Button size="md">`.
 *
 * Cách dùng:
 * @example
 * ```tsx
 * <Input placeholder="Nhập API Key" aria-label="API Key" />
 * <Input icon={Search} placeholder="Tìm session..." aria-label="Tìm session" />
 * <Input invalid aria-describedby="api-key-error" />
 * ```
 */
export function Input({
    icon,
    invalid = false,
    className,
    ...props
}: InputProps): React.JSX.Element {
    // Không có icon thì trả về đúng ô nhập, tránh thêm một lớp DOM không cần thiết.
    if (!icon) {
        return <BaseInput invalid={invalid} hasIcon={false} className={className} {...props} />
    }

    return (
        <Field>
            <IconSlot icon={icon} />
            <BaseInput invalid={invalid} hasIcon className={className} {...props} />
        </Field>
    )
}
