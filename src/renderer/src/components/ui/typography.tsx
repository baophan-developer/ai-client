import type { ComponentProps } from 'react'
import { cva } from 'class-variance-authority'
import { cn } from '@/shared/utils/cn'

const displayVariants = cva('text-balance text-on-surface', {
    variants: {
        size: {
            /** Tiêu đề hero ở cửa sổ rộng. */
            lg: 'text-display-lg',
            /** Tiêu đề hero ở cửa sổ hẹp. */
            mobile: 'text-display-lg-mobile'
        }
    },
    defaultVariants: { size: 'lg' }
})

const headlineVariants = cva('text-balance text-on-surface', {
    variants: {
        size: {
            /** Tiêu đề panel / modal. */
            lg: 'text-headline-lg',
            /** Tiêu đề khối nội dung nhỏ hơn. */
            md: 'text-headline-md'
        }
    },
    defaultVariants: { size: 'md' }
})

const bodyVariants = cva('text-pretty', {
    variants: {
        size: {
            /** Văn bản chat / đoạn văn dài. */
            lg: 'text-body-lg',
            /** Văn bản UI mặc định. */
            md: 'text-body-md'
        }
    },
    defaultVariants: { size: 'md' }
})

const labelVariants = cva('', {
    variants: {
        size: {
            /** Nhãn button, badge, caption. */
            lg: 'text-label-lg',
            /** Nhãn rất nhỏ, timestamp. */
            sm: 'text-label-sm'
        }
    },
    defaultVariants: { size: 'lg' }
})

const monoVariants = cva('font-mono', {
    variants: {
        size: {
            /** Code block, lệnh terminal. */
            md: 'text-mono-md',
            /** Path, tên file, inline code. */
            sm: 'text-mono-sm'
        }
    },
    defaultVariants: { size: 'md' }
})

// ─────────────────────────── Styled parts ───────────────────────────

/** Thẻ h1 theo thang display. */
const DisplayTag = ({
    size,
    className,
    ...props
}: ComponentProps<'h1'> & { size?: 'lg' | 'mobile' }): React.JSX.Element => (
    <h1 className={cn(displayVariants({ size }), className)} {...props} />
)

/** Thẻ h2 theo thang headline. */
const HeadlineTag = ({
    size,
    className,
    ...props
}: ComponentProps<'h2'> & { size?: 'lg' | 'md' }): React.JSX.Element => (
    <h2 className={cn(headlineVariants({ size }), className)} {...props} />
)

/** Thẻ h3 theo thang title-md. */
const TitleTag = ({ className, ...props }: ComponentProps<'h3'>): React.JSX.Element => (
    <h3 className={cn('text-title-md text-on-surface', className)} {...props} />
)

/** Thẻ p theo thang body. */
const BodyTag = ({
    size,
    className,
    ...props
}: ComponentProps<'p'> & { size?: 'lg' | 'md' }): React.JSX.Element => (
    <p className={cn(bodyVariants({ size }), className)} {...props} />
)

/** Nhãn dạng span (button label, badge, caption). */
const LabelTag = ({
    size,
    className,
    ...props
}: ComponentProps<'span'> & { size?: 'lg' | 'sm' }): React.JSX.Element => (
    <span className={cn(labelVariants({ size }), className)} {...props} />
)

/** Chuỗi dùng Geist Mono cho code, path, key. */
const MonoTab = ({
    size,
    className,
    ...props
}: ComponentProps<'code'> & { size?: 'md' | 'sm' }): React.JSX.Element => (
    <code className={cn(monoVariants({ size }), className)} {...props} />
)

// ─────────────────────────── Components ───────────────────────────

/**
 * Display
 *
 * Chức năng chính: tiêu đề lớn nhất (hero, empty state) theo token `display-lg`.
 *
 * Tính năng:
 * - `size="mobile"` cho cửa sổ hẹp (28px thay vì 36px).
 *
 * Cách dùng:
 * @example
 * ```tsx
 * <Display>Bắt đầu cuộc trò chuyện mới</Display>
 * ```
 */
export function Display(
    props: ComponentProps<'h1'> & { size?: 'lg' | 'mobile' }
): React.JSX.Element {
    return <DisplayTag {...props} />
}

/**
 * Headline
 *
 * Chức năng chính: tiêu đề panel, modal, section lớn (token `headline-lg` / `headline-md`).
 *
 * Cách dùng:
 * @example
 * ```tsx
 * <Headline size="lg">Cài đặt</Headline>
 * ```
 */
export function Headline(props: ComponentProps<'h2'> & { size?: 'lg' | 'md' }): React.JSX.Element {
    return <HeadlineTag {...props} />
}

/**
 * Title
 *
 * Chức năng chính: tiêu đề card hoặc section header (token `title-md`).
 *
 * Cách dùng:
 * @example
 * ```tsx
 * <Title>Model đang dùng</Title>
 * ```
 */
export function Title(props: ComponentProps<'h3'>): React.JSX.Element {
    return <TitleTag {...props} />
}

/**
 * Body
 *
 * Chức năng chính: đoạn văn bản thường (token `body-lg` / `body-md`).
 *
 * Cách dùng:
 * @example
 * ```tsx
 * <Body size="lg">Nhập câu hỏi để bắt đầu.</Body>
 * ```
 */
export function Body(props: ComponentProps<'p'> & { size?: 'lg' | 'md' }): React.JSX.Element {
    return <BodyTag {...props} />
}

/**
 * TextLabel
 *
 * Chức năng chính: chữ nhỏ cho button, badge, caption (token `label-lg` / `label-sm`).
 *
 * Tên khác `Label` của `components/ui/label.tsx` (thẻ `<label>` cho form) để không trùng
 * khi import từ barrel `@/components/ui`.
 *
 * Cách dùng:
 * @example
 * ```tsx
 * <TextLabel size="sm">Đang tạo phản hồi</TextLabel>
 * ```
 */
export function TextLabel(
    props: ComponentProps<'span'> & { size?: 'lg' | 'sm' }
): React.JSX.Element {
    return <LabelTag {...props} />
}

/**
 * Mono
 *
 * Chức năng chính: hiển thị code, đường dẫn file, API key bằng Geist Mono.
 *
 * Cách dùng:
 * @example
 * ```tsx
 * <Mono>src/renderer/app/globals.css</Mono>
 * ```
 */
export function Mono(props: ComponentProps<'code'> & { size?: 'md' | 'sm' }): React.JSX.Element {
    return <MonoTab {...props} />
}
