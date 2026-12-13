import type { ComponentProps } from 'react'
import * as DialogPrimitive from '@radix-ui/react-dialog'
import { cva, type VariantProps } from 'class-variance-authority'
import { X } from 'lucide-react'
import { cn } from '@/shared/utils/cn'
import { Button } from './button'

/**
 * Vị trí và hướng trượt của drawer. Mỗi phía chỉ còn viền ở cạnh tiếp giáp panel chính.
 */
const sheetVariants = cva(
    'fixed z-50 flex flex-col gap-4 bg-popover p-6 shadow-overlay transition duration-220 ease-surface-enter',
    {
        variants: {
            side: {
                /** Drawer bên phải: inspector, chi tiết diff. */
                right: 'inset-y-0 right-0 h-full w-80 border-l border-outline-variant starting:translate-x-full data-[state=closed]:translate-x-full',
                /** Drawer bên trái: danh sách session, file tree. */
                left: 'inset-y-0 left-0 h-full w-80 border-r border-outline-variant starting:-translate-x-full data-[state=closed]:-translate-x-full',
                /** Drawer từ trên xuống: thông báo, command palette dạng cột. */
                top: 'inset-x-0 top-0 w-full border-b border-outline-variant starting:-translate-y-full data-[state=closed]:-translate-y-full',
                /** Drawer từ dưới lên: bảng điều khiển terminal. */
                bottom: 'inset-x-0 bottom-0 w-full border-t border-outline-variant starting:translate-y-full data-[state=closed]:translate-y-full'
            }
        },
        defaultVariants: { side: 'right' }
    }
)

export interface SheetContentProps
    extends ComponentProps<typeof DialogPrimitive.Content>, VariantProps<typeof sheetVariants> {
    /** Cạnh mà drawer trượt ra. Mặc định `right`. */
    side?: 'right' | 'left' | 'top' | 'bottom'
}

// ─────────────────────────── Styled parts ───────────────────────────

/** Lớp phủ tối phía sau drawer. */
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
 * Nút đóng ở góc phải trên của drawer.
 *
 * Bọc `DialogPrimitive.Close` bằng `asChild`: nút PHẢI là bộ đóng của Radix, nếu chỉ là `<Button>`
 * thuần thì bấm vào không có tác dụng.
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

/** Khung drawer trượt theo `side`. */
const Content = ({ side, className, children, ...props }: SheetContentProps): React.JSX.Element => (
    <DialogPrimitive.Portal>
        <Overlay />
        <DialogPrimitive.Content className={cn(sheetVariants({ side }), className)} {...props}>
            {children}
            <CloseButton />
        </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
)

/** Phần đầu drawer: tiêu đề + mô tả. */
const Header = ({ className, ...props }: ComponentProps<'div'>): React.JSX.Element => (
    <div className={cn('flex flex-col gap-1 pr-8', className)} {...props} />
)

/** Tiêu đề drawer. */
const Title = ({
    className,
    ...props
}: ComponentProps<typeof DialogPrimitive.Title>): React.JSX.Element => (
    <DialogPrimitive.Title
        className={cn('text-headline-md text-on-surface', className)}
        {...props}
    />
)

/** Mô tả ngắn dưới tiêu đề drawer. */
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
 * Sheet
 *
 * Chức năng chính: panel trượt (drawer) cho inspector, danh sách session hoặc terminal.
 *
 * Tính năng:
 * - 4 phía: `right` (mặc định), `left`, `top`, `bottom`.
 * - Trượt vào 220ms / ra 150ms, nền scrim 40%.
 * - Đóng bằng nút góc phải, Escape hoặc bấm nền.
 *
 * Cách dùng:
 * @example
 * ```tsx
 * <Sheet>
 *     <SheetTrigger asChild>
 *         <Button variant="outline">Mở inspector</Button>
 *     </SheetTrigger>
 *     <SheetContent side="right">
 *         <SheetHeader>
 *             <SheetTitle>Diff</SheetTitle>
 *             <SheetDescription>Thay đổi trong session hiện tại.</SheetDescription>
 *         </SheetHeader>
 *     </SheetContent>
 * </Sheet>
 * ```
 */
export const Sheet = DialogPrimitive.Root

/** Nút/khu vực mở `Sheet`. Dùng `asChild` để bọc `Button`. */
export const SheetTrigger = DialogPrimitive.Trigger

/** Nút/khu vực đóng `Sheet` từ bên trong. */
export const SheetClose = DialogPrimitive.Close

/** Khung nội dung `Sheet`, tự kèm overlay và nút đóng. */
export function SheetContent(props: SheetContentProps): React.JSX.Element {
    return <Content {...props} />
}

/** Phần đầu của `Sheet`. */
export function SheetHeader(props: ComponentProps<'div'>): React.JSX.Element {
    return <Header {...props} />
}

/** Tiêu đề của `Sheet` (bắt buộc cho screen reader). */
export function SheetTitle(props: ComponentProps<typeof DialogPrimitive.Title>): React.JSX.Element {
    return <Title {...props} />
}

/** Mô tả của `Sheet`. */
export function SheetDescription(
    props: ComponentProps<typeof DialogPrimitive.Description>
): React.JSX.Element {
    return <Description {...props} />
}
