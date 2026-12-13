import type { ComponentProps } from 'react'
import type { LucideIcon } from 'lucide-react'
import { Moon, Palette, Sun } from 'lucide-react'
import { Card } from '@/components/ui'
import { cn } from '@/shared/utils/cn'
import { useThemeSelection } from '../hooks/useThemeSelection'
import type { Theme } from '../store/theme.store'
import { SETTINGS_MESSAGES } from '../settings.constants'
import { SettingsSection } from './SettingsSection'

/** Một lựa chọn theme trong radio group. */
interface ThemeOption {
    /** Giá trị theme trong store. */
    value: Theme
    /** Nhãn hiển thị. */
    label: string
    /** Icon đại diện. */
    icon: LucideIcon
}

/** Danh sách theme theo design: nền sáng mặc định và Navy tối. */
const THEME_OPTIONS: ThemeOption[] = [
    { value: 'light', label: SETTINGS_MESSAGES.themeLightLabel, icon: Sun },
    { value: 'navy', label: SETTINGS_MESSAGES.themeNavyLabel, icon: Moon }
]

// ─────────────────────────── Styled parts ───────────────────────────

/** Đầu card: tiêu đề + mô tả xếp dọc. */
const CardHeaderBlock = ({ className, ...props }: ComponentProps<'div'>): React.JSX.Element => (
    <div className={cn('flex flex-col gap-1', className)} {...props} />
)

/** Tiêu đề card. */
const CardTitle = ({ className, ...props }: ComponentProps<'h3'>): React.JSX.Element => (
    <h3 className={cn('text-title-md text-on-surface', className)} {...props} />
)

/** Mô tả card. */
const CardDescription = ({ className, ...props }: ComponentProps<'p'>): React.JSX.Element => (
    <p className={cn('text-body-md text-on-surface-variant', className)} {...props} />
)

/** Nhóm radio: hai tile cạnh nhau khi đủ rộng. */
const Group = ({ className, ...props }: ComponentProps<'fieldset'>): React.JSX.Element => (
    <fieldset className={cn('mt-4 flex flex-col gap-3 sm:flex-row', className)} {...props} />
)

/** Nhãn nhóm chỉ dành cho screen reader. */
const Legend = ({ className, ...props }: ComponentProps<'legend'>): React.JSX.Element => (
    <legend className={cn('sr-only', className)} {...props} />
)

/** Tile chọn theme: là `<label>` nên bấm cả vùng cũng chọn; radio thật nằm bên trong. */
const Choice = ({
    variant,
    checked,
    className,
    ...props
}: ComponentProps<'label'> & { variant: Theme; checked: boolean }): React.JSX.Element => (
    <label
        className={cn(
            'flex flex-1 cursor-pointer items-center gap-2 rounded-control border-2 px-4 py-3',
            'transition-colors duration-100 ease-out focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-2 focus-within:ring-offset-background',
            checked ? 'border-secondary' : 'border-outline-variant',
            variant === 'navy'
                ? 'bg-navy-blue text-on-primary-container'
                : 'bg-mint-tint text-primary-container',
            className
        )}
        {...props}
    />
)

/** Radio ẩn: vẫn nhận bàn phím và screen reader, phần hiển thị do `Choice` lo. */
const HiddenRadio = ({ className, ...props }: ComponentProps<'input'>): React.JSX.Element => (
    <input type="radio" className={cn('sr-only', className)} {...props} />
)

/** Icon của tile. */
const ChoiceIcon = ({ icon: Icon }: { icon: LucideIcon }): React.JSX.Element => (
    <Icon className="size-5 shrink-0" aria-hidden />
)

/** Nhãn chữ của tile. */
const ChoiceLabel = ({ className, ...props }: ComponentProps<'span'>): React.JSX.Element => (
    <span className={cn('text-label-lg', className)} {...props} />
)

// ─────────────────────────── Component ───────────────────────────

/**
 * AppearanceSection
 *
 * Chức năng chính: section "Cấu hình giao diện cơ bản" với lựa chọn theme sáng / Navy tối.
 *
 * Tính năng:
 * - Radio group thật (bàn phím mũi tên hoạt động), chọn theme cập nhật store và `<html data-theme>`.
 * - Mỗi lần đổi theme được ghi lại vào `preferences.json` qua IPC (debounced), nên giữ nguyên sau
 *   khi khởi động lại.
 * - Card theme chiếm toàn bộ chiều rộng section (design không còn điều khiển font/ngôn ngữ).
 * - Không có "Bảng màu chủ đạo" vì design-system chưa định nghĩa accent palette chọn được.
 *
 * Cách dùng:
 * @example
 * ```tsx
 * <AppearanceSection />
 * ```
 */
export function AppearanceSection(): React.JSX.Element {
    const { theme, selectTheme } = useThemeSelection()

    return (
        <SettingsSection icon={Palette} title={SETTINGS_MESSAGES.appearanceSectionTitle}>
            <Card className="p-4 sm:p-5">
                <CardHeaderBlock>
                    <CardTitle>{SETTINGS_MESSAGES.themeCardTitle}</CardTitle>
                    <CardDescription>{SETTINGS_MESSAGES.themeCardDescription}</CardDescription>
                </CardHeaderBlock>

                <Group>
                    <Legend>{SETTINGS_MESSAGES.themeGroupLabel}</Legend>
                    {THEME_OPTIONS.map((option) => (
                        <Choice
                            key={option.value}
                            variant={option.value}
                            checked={theme === option.value}
                        >
                            <HiddenRadio
                                name="theme"
                                value={option.value}
                                checked={theme === option.value}
                                onChange={() => selectTheme(option.value)}
                            />
                            <ChoiceIcon icon={option.icon} />
                            <ChoiceLabel>{option.label}</ChoiceLabel>
                        </Choice>
                    ))}
                </Group>
            </Card>
        </SettingsSection>
    )
}
