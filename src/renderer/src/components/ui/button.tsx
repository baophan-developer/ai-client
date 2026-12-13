import type { ComponentProps } from 'react'
import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from '@/shared/utils/cn'

/**
 * Biến thể của Button. Export để nơi khác có thể tái dùng (ví dụ `Link` mang class của
 * `primary`) mà không phải tạo thêm một component nút khác.
 */
const buttonVariants = cva(
    [
        'inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-control',
        'transition-colors duration-100 ease-out',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background',
        'disabled:pointer-events-none disabled:opacity-50',
        '[&_svg]:pointer-events-none [&_svg]:shrink-0'
    ].join(' '),
    {
        variants: {
            variant: {
                /** Nền navy đậm: hành động chính của màn hình. */
                primary:
                    'bg-primary text-on-primary hover:bg-primary-container hover:text-on-primary-container',
                /** Nền mint: agent đang hoạt động, hành động đã được chấp thuận. */
                secondary:
                    'bg-secondary-container text-on-secondary-container hover:bg-secondary hover:text-on-secondary',
                /** Viền hairline, nền trong suốt: hành động phụ. */
                outline:
                    'border border-outline-variant bg-transparent text-on-surface hover:bg-accent',
                /** Không viền, không nền: hành động phụ trong toolbar/danh sách. */
                ghost: 'bg-transparent text-on-surface hover:bg-accent',
                /** Chỉ dùng cho hành động phá hủy (xóa session, thu hồi key). */
                destructive:
                    'bg-error text-on-error hover:bg-error-container hover:text-on-error-container',
                /** Hành động phá hủy nhẹ, dùng trong card/danh sách (ví dụ "Xóa Key"). */
                'destructive-soft':
                    'bg-error-container text-on-error-container hover:bg-error hover:text-on-error',
                /** Trông như liên kết: điều hướng, mở tài liệu. */
                link: 'bg-transparent text-secondary underline-offset-4 hover:underline'
            },
            size: {
                /** Nút nhỏ trong hàng danh sách, toolbar dày đặc. */
                sm: 'h-8 px-3 text-label-sm [&_svg]:size-4',
                /** Kích thước mặc định của form và dialog. */
                md: 'h-10 px-4 text-label-lg [&_svg]:size-4',
                /** Lời gọi hành động cuối màn hình (empty state, xác nhận). */
                lg: 'h-12 px-6 text-body-md [&_svg]:size-5',
                /** Nút chỉ có icon, cần `aria-label`. */
                icon: 'size-10 [&_svg]:size-4',
                /** Nút icon nhỏ trong header/card. */
                'icon-sm': 'size-8 [&_svg]:size-4'
            }
        },
        defaultVariants: { variant: 'primary', size: 'md' }
    }
)

export interface ButtonProps extends ComponentProps<'button'>, VariantProps<typeof buttonVariants> {
    /** Kiểu hiển thị: quyết định cặp màu nền/chữ theo MintCode. */
    variant?:
        'primary' | 'secondary' | 'outline' | 'ghost' | 'destructive' | 'destructive-soft' | 'link'
    /** Kích thước: `icon*` dành cho nút chỉ có icon. */
    size?: 'sm' | 'md' | 'lg' | 'icon' | 'icon-sm'
}

// ─────────────────────────── Styled parts ───────────────────────────

/** Nút gốc: một `<button>` với class sinh từ `buttonVariants`. */
const BaseButton = ({
    variant,
    size,
    className,
    type = 'button',
    ...props
}: ButtonProps): React.JSX.Element => (
    <button type={type} className={cn(buttonVariants({ variant, size }), className)} {...props} />
)

// ─────────────────────────── Component ───────────────────────────

/**
 * Button
 *
 * Chức năng chính: nút bấm chuẩn của MintCode, dùng cho mọi hành động trong UI.
 *
 * Tính năng:
 * - 7 variant: `primary`, `secondary` (mint), `outline`, `ghost`, `destructive`,
 *   `destructive-soft`, `link`.
 * - 5 size: `sm`, `md`, `lg`, `icon`, `icon-sm`. Nút `icon*` bắt buộc có `aria-label`.
 * - Có focus ring, trạng thái `disabled`, transition màu 100ms.
 *
 * Cách dùng:
 * @example
 * ```tsx
 * <Button onClick={save}>Lưu API Key</Button>
 * <Button variant="secondary" size="sm">Chấp nhận lệnh</Button>
 * <Button variant="ghost" size="icon" aria-label="Xóa session">
 *     <Trash2 className="size-4" aria-hidden />
 * </Button>
 * ```
 */
export function Button(props: ButtonProps): React.JSX.Element {
    return <BaseButton {...props} />
}
