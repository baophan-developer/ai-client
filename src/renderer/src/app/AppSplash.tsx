import type { ComponentProps } from 'react'
import { SquareTerminal } from 'lucide-react'
import { LAYOUT_MESSAGES } from '@/components/layout/layout.constants'
import { APP_DISPLAY_NAME } from '@/shared/constants/app.constants'
import { cn } from '@/shared/utils/cn'

// ─────────────────────────── Styled parts ───────────────────────────

/** Toàn màn hình, nền theo token để không nháy màu khi theme đổi. */
const Shell = ({ className, ...props }: ComponentProps<'div'>): React.JSX.Element => (
    <div
        className={cn(
            'flex h-screen flex-col items-center justify-center gap-3 bg-background text-on-background',
            className
        )}
        {...props}
    />
)

/** Ô logo mint, cùng hình thức với header để màn hình chờ không lạc tông. */
const LogoBox = ({ className, ...props }: ComponentProps<'span'>): React.JSX.Element => (
    <span
        className={cn(
            'flex size-10 items-center justify-center rounded-control bg-secondary-container text-on-secondary-container',
            className
        )}
        aria-hidden
        {...props}
    />
)

/** Tên ứng dụng. */
const BrandName = ({ className, ...props }: ComponentProps<'p'>): React.JSX.Element => (
    <p className={cn('text-title-md text-on-surface', className)} {...props} />
)

/** Dòng trạng thái tĩnh (không dùng animation vì design-system chỉ cho phép khi đang stream). */
const StatusText = ({ className, ...props }: ComponentProps<'p'>): React.JSX.Element => (
    <p className={cn('text-body-md text-on-surface-variant', className)} {...props} />
)

// ─────────────────────────── Component ───────────────────────────

/**
 * AppSplash
 *
 * Chức năng chính: màn hình chờ tối giản trong lúc nạp preferences đã lưu, TRƯỚC khi render UI
 * chính (nhờ vậy UI chính không bao giờ hiện sai theme).
 *
 * Tính năng:
 * - Chỉ logo, tên app và một dòng chữ trạng thái; không spinner/animation.
 * - Cùng token nền với app nên chuyển sang UI chính không bị nháy màu.
 *
 * Cách dùng:
 * @example
 * ```tsx
 * root.render(<AppSplash />)
 * void hydratePreferences().then(() => root.render(<App />))
 * ```
 */
export function AppSplash(): React.JSX.Element {
    return (
        <Shell aria-busy="true" aria-label={LAYOUT_MESSAGES.splashLoading}>
            <LogoBox>
                <SquareTerminal className="size-5" aria-hidden />
            </LogoBox>
            <BrandName>{APP_DISPLAY_NAME}</BrandName>
            <StatusText>{LAYOUT_MESSAGES.splashLoading}</StatusText>
        </Shell>
    )
}
