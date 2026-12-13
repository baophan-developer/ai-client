import type { ComponentProps } from 'react'
import * as AlertDialogPrimitive from '@radix-ui/react-alert-dialog'
import { cn } from '@/shared/utils/cn'
import { Button } from './button'

// ─────────────────────────── Styled parts ───────────────────────────

/** Lớp phủ tối phía sau hộp thoại xác nhận. */
const Overlay = ({
    className,
    ...props
}: ComponentProps<typeof AlertDialogPrimitive.Overlay>): React.JSX.Element => (
    <AlertDialogPrimitive.Overlay
        className={cn(
            'fixed inset-0 z-50 bg-scrim/40',
            'transition duration-220 ease-surface-enter',
            'starting:opacity-0',
            'data-[state=closed]:opacity-0 data-[state=closed]:duration-150 data-[state=closed]:ease-surface-exit',
            className
        )}
        {...props}
    />
)

/** Khung xác nhận: hẹp hơn `Dialog`, không có nút đóng (phải chọn Hủy hoặc Xác nhận). */
const Content = ({
    className,
    children,
    ...props
}: ComponentProps<typeof AlertDialogPrimitive.Content>): React.JSX.Element => (
    <AlertDialogPrimitive.Portal>
        <Overlay />
        <AlertDialogPrimitive.Content
            className={cn(
                'fixed top-1/2 left-1/2 z-50 w-full max-w-md -translate-x-1/2 -translate-y-1/2',
                'rounded-modal border border-outline-variant bg-popover p-6 text-on-surface shadow-overlay',
                'transition duration-220 ease-surface-enter',
                'starting:scale-95 starting:opacity-0',
                'data-[state=closed]:scale-95 data-[state=closed]:opacity-0 data-[state=closed]:duration-150 data-[state=closed]:ease-surface-exit',
                'focus:outline-none',
                className
            )}
            {...props}
        >
            {children}
        </AlertDialogPrimitive.Content>
    </AlertDialogPrimitive.Portal>
)

/** Phần đầu: tiêu đề + mô tả. */
const Header = ({ className, ...props }: ComponentProps<'div'>): React.JSX.Element => (
    <div className={cn('flex flex-col gap-1', className)} {...props} />
)

/** Tiêu đề câu hỏi xác nhận. */
const Title = ({
    className,
    ...props
}: ComponentProps<typeof AlertDialogPrimitive.Title>): React.JSX.Element => (
    <AlertDialogPrimitive.Title
        className={cn('text-headline-md text-on-surface', className)}
        {...props}
    />
)

/** Giải thích hậu quả của hành động (xóa vĩnh viễn, thu hồi key...). */
const Description = ({
    className,
    ...props
}: ComponentProps<typeof AlertDialogPrimitive.Description>): React.JSX.Element => (
    <AlertDialogPrimitive.Description
        className={cn('text-body-md text-on-surface-variant', className)}
        {...props}
    />
)

/** Hàng nút ở chân: Hủy (trái) và Xác nhận (phải). */
const Footer = ({ className, ...props }: ComponentProps<'div'>): React.JSX.Element => (
    <div
        className={cn('mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end', className)}
        {...props}
    />
)

/** Nút xác nhận hành động phá hủy, đỏ theo token `error`. */
const ConfirmButton = ({
    className,
    ...props
}: ComponentProps<typeof Button>): React.JSX.Element => (
    <Button variant="destructive" className={cn('sm:min-w-28', className)} {...props} />
)

/** Nút hủy, kiểu outline để không tranh sự chú ý với hành động chính. */
const CancelButton = ({
    className,
    ...props
}: ComponentProps<typeof Button>): React.JSX.Element => (
    <Button variant="outline" className={cn('sm:min-w-28', className)} {...props} />
)

// ─────────────────────────── Component ───────────────────────────

/**
 * AlertDialog
 *
 * Chức năng chính: hộp thoại xác nhận hành động phá hủy (xóa session, thu hồi API key).
 *
 * Tính năng:
 * - Không đóng bằng Escape hay bấm nền: người dùng phải chọn rõ ràng.
 * - Nút xác nhận dùng `destructive` (error), nút hủy dùng `outline`.
 *
 * Cách dùng:
 * @example
 * ```tsx
 * <AlertDialog>
 *     <AlertDialogTrigger asChild>
 *         <Button variant="ghost" size="icon" aria-label="Xóa session">
 *             <Trash2 className="size-4" aria-hidden />
 *         </Button>
 *     </AlertDialogTrigger>
 *     <AlertDialogContent>
 *         <AlertDialogHeader>
 *             <AlertDialogTitle>Xóa session này?</AlertDialogTitle>
 *             <AlertDialogDescription>Hành động này không thể hoàn tác.</AlertDialogDescription>
 *         </AlertDialogHeader>
 *         <AlertDialogFooter>
 *             <AlertDialogCancel>Hủy</AlertDialogCancel>
 *             <AlertDialogAction onClick={onDelete}>Xóa session</AlertDialogAction>
 *         </AlertDialogFooter>
 *     </AlertDialogContent>
 * </AlertDialog>
 * ```
 */
export const AlertDialog = AlertDialogPrimitive.Root

/** Nút/khu vực mở `AlertDialog`. Dùng `asChild` để bọc `Button`. */
export const AlertDialogTrigger = AlertDialogPrimitive.Trigger

/** Khung nội dung `AlertDialog`, tự kèm overlay. */
export function AlertDialogContent(
    props: ComponentProps<typeof AlertDialogPrimitive.Content>
): React.JSX.Element {
    return <Content {...props} />
}

/** Phần đầu của `AlertDialog`. */
export function AlertDialogHeader(props: ComponentProps<'div'>): React.JSX.Element {
    return <Header {...props} />
}

/** Tiêu đề của `AlertDialog` (bắt buộc cho screen reader). */
export function AlertDialogTitle(
    props: ComponentProps<typeof AlertDialogPrimitive.Title>
): React.JSX.Element {
    return <Title {...props} />
}

/** Mô tả hậu quả của hành động. */
export function AlertDialogDescription(
    props: ComponentProps<typeof AlertDialogPrimitive.Description>
): React.JSX.Element {
    return <Description {...props} />
}

/** Chân của `AlertDialog`. */
export function AlertDialogFooter(props: ComponentProps<'div'>): React.JSX.Element {
    return <Footer {...props} />
}

/** Nút xác nhận: đóng hộp thoại và chạy handler phá hủy. */
export function AlertDialogAction(
    props: ComponentProps<typeof AlertDialogPrimitive.Action>
): React.JSX.Element {
    return (
        <AlertDialogPrimitive.Action asChild>
            <ConfirmButton {...props} />
        </AlertDialogPrimitive.Action>
    )
}

/** Nút hủy: đóng hộp thoại mà không làm gì. */
export function AlertDialogCancel(
    props: ComponentProps<typeof AlertDialogPrimitive.Cancel>
): React.JSX.Element {
    return (
        <AlertDialogPrimitive.Cancel asChild>
            <CancelButton {...props} />
        </AlertDialogPrimitive.Cancel>
    )
}
