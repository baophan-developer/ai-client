import type { ComponentProps } from 'react'
import * as DialogPrimitive from '@radix-ui/react-dialog'
import { X } from 'lucide-react'
import { cn } from '@/shared/utils/cn'
import { Button } from './button'

interface DialogContentProps extends ComponentProps<typeof DialogPrimitive.Content> {
    /** `false` để ẩn nút X (dùng cho hộp thoại first-run chỉ có nút Bỏ qua). */
    showClose?: boolean
}

// ─────────────────────────── Styled parts ───────────────────────────

/** Lớp phủ tối phía sau modal, mờ dần khi mở/đóng. */
const Overlay = ({
    className,
    ...props
}: ComponentProps<typeof DialogPrimitive.Overlay>): React.JSX.Element => (
    <DialogPrimitive.Overlay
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

/**
 * Nút đóng ở góc phải trên, chỉ có icon nên cần `aria-label`.
 *
 * Bọc `DialogPrimitive.Close` bằng `asChild`: nút PHẢI là bộ đóng của Radix, nếu chỉ là `<Button>`
 * thuần thì bấm vào không có tác dụng (chỉ Escape và bấm nền mới đóng được).
 */
const CloseButton = ({ className, ...props }: ComponentProps<typeof Button>): React.JSX.Element => (
    <DialogPrimitive.Close asChild>
        <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Đóng"
            className={cn('absolute top-3 right-3', className)}
            {...props}
        >
            <X className="size-4" aria-hidden />
        </Button>
    </DialogPrimitive.Close>
)

/** Khung modal: bo 16px, viền hairline, shadow chỉ dùng cho overlay. */
const Content = ({
    showClose,
    className,
    children,
    ...props
}: DialogContentProps): React.JSX.Element => (
    <DialogPrimitive.Portal>
        <Overlay />
        <DialogPrimitive.Content
            className={cn(
                'fixed top-1/2 left-1/2 z-50 w-full max-w-lg -translate-x-1/2 -translate-y-1/2',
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
            {showClose !== false && <CloseButton />}
        </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
)

/** Phần đầu modal: tiêu đề + mô tả xếp dọc. */
const Header = ({ className, ...props }: ComponentProps<'div'>): React.JSX.Element => (
    <div className={cn('flex flex-col gap-1 pr-8', className)} {...props} />
)

/** Hàng nút hành động ở chân modal (mobile xếp dọc, desktop xếp ngang). */
const Footer = ({ className, ...props }: ComponentProps<'div'>): React.JSX.Element => (
    <div
        className={cn('mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end', className)}
        {...props}
    />
)

/** Tiêu đề modal theo thang headline-md. */
const Title = ({
    className,
    ...props
}: ComponentProps<typeof DialogPrimitive.Title>): React.JSX.Element => (
    <DialogPrimitive.Title
        className={cn('text-headline-md text-on-surface', className)}
        {...props}
    />
)

/** Mô tả ngắn dưới tiêu đề modal. */
const Description = ({
    className,
    ...props
}: ComponentProps<typeof DialogPrimitive.Description>): React.JSX.Element => (
    <DialogPrimitive.Description
        className={cn('text-body-md text-on-surface-variant', className)}
        {...props}
    />
)

// ─────────────────────────── Component ───────────────────────────

/**
 * Dialog
 *
 * Chức năng chính: hộp thoại modal của MintCode (API key lần đầu, cài đặt, xác nhận mềm).
 *
 * Tính năng:
 * - Nền scrim 40%, khung bo 16px, shadow chỉ ở overlay.
 * - Vào 220ms / ra 150ms theo easing của design-system.
 * - Đóng bằng nút góc phải, phím Escape hoặc bấm nền.
 *
 * Cách dùng:
 * @example
 * ```tsx
 * <Dialog>
 *     <DialogTrigger asChild>
 *         <Button variant="outline">Mở cài đặt</Button>
 *     </DialogTrigger>
 *     <DialogContent>
 *         <DialogHeader>
 *             <DialogTitle>Cài đặt</DialogTitle>
 *             <DialogDescription>Model và tham số sinh văn bản.</DialogDescription>
 *         </DialogHeader>
 *         <DialogFooter>
 *             <DialogClose asChild>
 *                 <Button variant="outline">Hủy</Button>
 *             </DialogClose>
 *         </DialogFooter>
 *     </DialogContent>
 * </Dialog>
 * ```
 */
export const Dialog = DialogPrimitive.Root

/** Nút/khu vực mở `Dialog`. Dùng `asChild` để bọc `Button`. */
export const DialogTrigger = DialogPrimitive.Trigger

/** Nút/khu vực đóng `Dialog` từ bên trong. */
export const DialogClose = DialogPrimitive.Close

/** Khung nội dung `Dialog`, tự kèm overlay và nút đóng. */
export function DialogContent(props: DialogContentProps): React.JSX.Element {
    return <Content {...props} />
}

/** Phần đầu của `Dialog`. */
export function DialogHeader(props: ComponentProps<'div'>): React.JSX.Element {
    return <Header {...props} />
}

/** Tiêu đề của `Dialog` (bắt buộc cho screen reader). */
export function DialogTitle(
    props: ComponentProps<typeof DialogPrimitive.Title>
): React.JSX.Element {
    return <Title {...props} />
}

/** Mô tả của `Dialog`. */
export function DialogDescription(
    props: ComponentProps<typeof DialogPrimitive.Description>
): React.JSX.Element {
    return <Description {...props} />
}

/** Chân của `Dialog`, nơi đặt các nút hành động. */
export function DialogFooter(props: ComponentProps<'div'>): React.JSX.Element {
    return <Footer {...props} />
}
