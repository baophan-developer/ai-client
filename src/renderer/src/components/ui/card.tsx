import type { ComponentProps } from 'react'
import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from '@/shared/utils/cn'

/**
 * Biến thể của Card: độ "nổi" đến từ bước tông màu + viền hairline, không dùng shadow
 * (shadow chỉ dành cho overlay nổi, theo design-system mục 5).
 */
const cardVariants = cva('rounded-card border border-outline-variant', {
    variants: {
        variant: {
            /** Card mặc định trên nền app: trắng nhất, tách khỏi `bg-background`. */
            elevated: 'bg-surface-container-lowest',
            /** Card nằm trong panel: cùng tông với panel để giảm tiếng ồn thị giác. */
            flat: 'bg-surface-container-low',
            /** Card bấm được: đổi nền + viền khi hover. */
            interactive:
                'cursor-pointer bg-surface-container-lowest transition-colors duration-100 ease-out hover:border-outline hover:bg-surface-container-low',
            /** Card có footer hành động (xem `CardFooter`). */
            action: 'bg-surface-container-lowest'
        }
    },
    defaultVariants: { variant: 'elevated' }
})

export interface CardProps extends ComponentProps<'div'>, VariantProps<typeof cardVariants> {
    /** Kiểu card: mặc định `elevated`, dùng `interactive` khi cả card là một hành động. */
    variant?: 'elevated' | 'flat' | 'interactive' | 'action'
}

export interface CardTitleProps extends ComponentProps<'h3'> {
    /** `true` khi card không có heading ngữ nghĩa phù hợp hơn (mặc định `h3`). */
    as?: 'h2' | 'h3' | 'h4'
}

// ─────────────────────────── Styled parts ───────────────────────────

/** Vỏ card: viền hairline, bo 12px, nền theo `variant`. */
const Container = ({ variant, className, ...props }: CardProps): React.JSX.Element => (
    <div className={cn(cardVariants({ variant }), className)} {...props} />
)

/** Phần đầu card: tiêu đề + mô tả xếp dọc. */
const Header = ({ className, ...props }: ComponentProps<'div'>): React.JSX.Element => (
    <div className={cn('flex flex-col gap-1 p-4', className)} {...props} />
)

/** Tiêu đề card: chữ title-md (16px, 600). */
const Title = ({ as: Heading = 'h3', className, ...props }: CardTitleProps): React.JSX.Element => (
    <Heading className={cn('text-title-md text-on-surface', className)} {...props} />
)

/** Mô tả phụ dưới tiêu đề: chữ body-md, màu on-surface-variant. */
const Description = ({ className, ...props }: ComponentProps<'p'>): React.JSX.Element => (
    <p className={cn('text-body-md text-on-surface-variant', className)} {...props} />
)

/** Nội dung chính của card, luôn nối liền phần header. */
const Content = ({ className, ...props }: ComponentProps<'div'>): React.JSX.Element => (
    <div className={cn('p-4 pt-0', className)} {...props} />
)

/** Chân card: nơi đặt hành động, ngăn cách bằng hairline. */
const Footer = ({ className, ...props }: ComponentProps<'div'>): React.JSX.Element => (
    <div
        className={cn('flex items-center gap-2 border-t border-outline-variant p-4', className)}
        {...props}
    />
)

// ─────────────────────────── Component ───────────────────────────

/**
 * Card
 *
 * Chức năng chính: khung nội dung nhóm (settings, model, session) theo phong cách MintCode.
 *
 * Tính năng:
 * - 4 variant: `elevated`, `flat`, `interactive`, `action`.
 * - Kèm các phần `CardHeader`, `CardTitle`, `CardDescription`, `CardContent`, `CardFooter`.
 * - Độ nổi đến từ tông màu + viền, không dùng shadow.
 *
 * Cách dùng:
 * @example
 * ```tsx
 * <Card>
 *     <CardHeader>
 *         <CardTitle>NVIDIA API</CardTitle>
 *         <CardDescription>Khóa API được lưu an toàn trong Main process.</CardDescription>
 *     </CardHeader>
 *     <CardContent>...</CardContent>
 *     <CardFooter>
 *         <Button>Lưu API Key</Button>
 *     </CardFooter>
 * </Card>
 * ```
 */
export function Card(props: CardProps): React.JSX.Element {
    return <Container {...props} />
}

/** Phần đầu của `Card`; nhận tiêu đề và mô tả làm con. */
export function CardHeader(props: ComponentProps<'div'>): React.JSX.Element {
    return <Header {...props} />
}

/** Tiêu đề của `Card`; mặc định là `h3`, đổi bằng prop `as`. */
export function CardTitle(props: CardTitleProps): React.JSX.Element {
    return <Title {...props} />
}

/** Mô tả phụ của `Card`, đặt ngay dưới tiêu đề. */
export function CardDescription(props: ComponentProps<'p'>): React.JSX.Element {
    return <Description {...props} />
}

/** Nội dung chính của `Card`. */
export function CardContent(props: ComponentProps<'div'>): React.JSX.Element {
    return <Content {...props} />
}

/** Chân của `Card`, dùng cho các nút hành động. */
export function CardFooter(props: ComponentProps<'div'>): React.JSX.Element {
    return <Footer {...props} />
}
