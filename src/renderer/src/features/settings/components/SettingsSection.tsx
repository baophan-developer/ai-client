import { useId, type ComponentProps, type ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'
import { cn } from '@/shared/utils/cn'

interface SettingsSectionProps {
    /** Icon lucide đứng trước tiêu đề section. */
    icon: LucideIcon
    /** Tiêu đề section. */
    title: string
    /** Hành động bên phải tiêu đề (ví dụ nút "Thêm Key mới"). */
    action?: ReactNode
    /** Nội dung của section. */
    children: ReactNode
    /** Class bổ sung cho section. */
    className?: string
}

// ─────────────────────────── Styled parts ───────────────────────────

/** Section xếp dọc: hàng tiêu đề rồi tới nội dung. */
const Section = ({ className, ...props }: ComponentProps<'section'>): React.JSX.Element => (
    <section className={cn('flex flex-col gap-3', className)} {...props} />
)

/** Hàng tiêu đề: icon + chữ bên trái, hành động bên phải. */
const HeaderRow = ({ className, ...props }: ComponentProps<'div'>): React.JSX.Element => (
    <div
        className={cn('flex flex-wrap items-center justify-between gap-3', className)}
        {...props}
    />
)

/** Cụm icon + tiêu đề. */
const TitleGroup = ({ className, ...props }: ComponentProps<'div'>): React.JSX.Element => (
    <div className={cn('flex min-w-0 items-center gap-2', className)} {...props} />
)

/** Icon mint của section. */
const SectionIcon = ({
    icon: Icon,
    className
}: {
    /** Icon lucide của section. */
    icon: LucideIcon
    /** Class bổ sung cho icon. */
    className?: string
}): React.JSX.Element => (
    <Icon className={cn('size-4 shrink-0 text-secondary', className)} aria-hidden />
)

/** Tiêu đề section. */
const Title = ({ className, ...props }: ComponentProps<'h2'>): React.JSX.Element => (
    <h2 className={cn('truncate text-title-md text-on-surface', className)} {...props} />
)

// ─────────────────────────── Component ───────────────────────────

/**
 * SettingsSection
 *
 * Chức năng chính: khung chung cho một section trong trang Cài đặt (tiêu đề có icon + hành động).
 *
 * Tính năng:
 * - Hàng tiêu đề ngữ nghĩa (`section` + `aria-labelledby`) cho screen reader.
 * - Hành động tùy chọn ở bên phải, tự xuống dòng khi cửa sổ hẹp.
 *
 * Cách dùng:
 * @example
 * ```tsx
 * <SettingsSection icon={KeyRound} title="Quản lý API Keys" action={<Button>Thêm Key mới</Button>}>
 *     <CredentialStatusCard />
 * </SettingsSection>
 * ```
 */
export function SettingsSection({
    icon,
    title,
    action,
    children,
    className
}: SettingsSectionProps): React.JSX.Element {
    const titleId = useId()

    return (
        <Section aria-labelledby={titleId} className={className}>
            <HeaderRow>
                <TitleGroup>
                    <SectionIcon icon={icon} />
                    <Title id={titleId}>{title}</Title>
                </TitleGroup>
                {action}
            </HeaderRow>
            {children}
        </Section>
    )
}
