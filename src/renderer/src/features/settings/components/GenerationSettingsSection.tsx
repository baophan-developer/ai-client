import type { ComponentProps } from 'react'
import { SlidersHorizontal } from 'lucide-react'
import { Button, Card } from '@/components/ui'
import { ControlledInput } from '@/components/common/form/ControlledInput'
import {
    ControlledSegmented,
    type SegmentedOption
} from '@/components/common/form/ControlledSegmented'
import { GENERATION_LIMITS } from '@/shared/constants/generation.constants'
import { cn } from '@/shared/utils/cn'
import { useGenerationSettingsForm } from '../hooks/useGenerationSettingsForm'
import { SETTINGS_MESSAGES } from '../settings.constants'
import { SettingsSection } from './SettingsSection'

/** Ba mức suy luận, theo đúng thứ tự tăng dần chi phí. */
const THINKING_OPTIONS: SegmentedOption[] = [
    {
        value: 'off',
        label: SETTINGS_MESSAGES.thinkingOffLabel,
        description: SETTINGS_MESSAGES.thinkingOffDescription
    },
    {
        value: 'medium',
        label: SETTINGS_MESSAGES.thinkingMediumLabel,
        description: SETTINGS_MESSAGES.thinkingMediumDescription
    },
    {
        value: 'on',
        label: SETTINGS_MESSAGES.thinkingOnLabel,
        description: SETTINGS_MESSAGES.thinkingOnDescription
    }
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

/** Form xếp dọc các field. */
const Form = ({ className, ...props }: ComponentProps<'form'>): React.JSX.Element => (
    <form className={cn('mt-4 flex flex-col gap-4', className)} noValidate {...props} />
)

/** Ba ô số cạnh nhau khi đủ rộng, xếp dọc khi cửa sổ hẹp. */
const NumericGrid = ({ className, ...props }: ComponentProps<'div'>): React.JSX.Element => (
    <div className={cn('grid gap-3 sm:grid-cols-3', className)} {...props} />
)

/** Hàng hành động: khôi phục mặc định bên trái, lưu bên phải. */
const Footer = ({ className, ...props }: ComponentProps<'div'>): React.JSX.Element => (
    <div
        className={cn('flex flex-wrap items-center justify-between gap-3', className)}
        {...props}
    />
)

// ─────────────────────────── Component ───────────────────────────

/**
 * GenerationSettingsSection
 *
 * Chức năng chính: section "Cấu hình Generation" trong trang Cài đặt — nơi người dùng chỉnh cách
 * model sinh câu trả lời.
 *
 * Tính năng:
 * - Chọn mức suy luận (tắt / vừa / bật) bằng segmented control dạng radio.
 * - Nhập temperature, top_p và max_tokens; validate bằng Zod với message tiếng Việt ngay dưới ô.
 * - "Khôi phục mặc định" đưa form về giá trị mặc định; "Lưu thiết lập" ghi vào store trong bộ nhớ.
 * - Không persist: việc lưu xuống đĩa được quyết định ở F4/F8.
 *
 * Cách dùng:
 * @example
 * ```tsx
 * <GenerationSettingsSection />
 * ```
 */
export function GenerationSettingsSection(): React.JSX.Element {
    const { control, onSubmit, isSubmitting, resetToDefaults } = useGenerationSettingsForm()

    return (
        <SettingsSection icon={SlidersHorizontal} title={SETTINGS_MESSAGES.generationSectionTitle}>
            <Card className="p-4 sm:p-5">
                <CardHeaderBlock>
                    <CardTitle>{SETTINGS_MESSAGES.generationCardTitle}</CardTitle>
                    <CardDescription>{SETTINGS_MESSAGES.generationCardDescription}</CardDescription>
                </CardHeaderBlock>

                <Form onSubmit={onSubmit}>
                    <ControlledSegmented
                        control={control}
                        name="thinkingMode"
                        label={SETTINGS_MESSAGES.thinkingModeLabel}
                        description={SETTINGS_MESSAGES.thinkingModeDescription}
                        options={THINKING_OPTIONS}
                    />

                    <NumericGrid>
                        <ControlledInput
                            control={control}
                            name="temperature"
                            label={SETTINGS_MESSAGES.temperatureLabel}
                            description={SETTINGS_MESSAGES.temperatureHelp}
                            type="number"
                            numeric
                            inputMode="decimal"
                            step="0.05"
                            min={GENERATION_LIMITS.temperatureMinExclusive}
                            max={GENERATION_LIMITS.temperatureMax}
                        />
                        <ControlledInput
                            control={control}
                            name="topP"
                            label={SETTINGS_MESSAGES.topPLabel}
                            description={SETTINGS_MESSAGES.topPHelp}
                            type="number"
                            numeric
                            inputMode="decimal"
                            step="0.01"
                            min={GENERATION_LIMITS.topPMinExclusive}
                            max={GENERATION_LIMITS.topPMax}
                        />
                        <ControlledInput
                            control={control}
                            name="maxTokens"
                            label={SETTINGS_MESSAGES.maxTokensLabel}
                            description={SETTINGS_MESSAGES.maxTokensHelp}
                            type="number"
                            numeric
                            inputMode="numeric"
                            step="1"
                            min={GENERATION_LIMITS.maxTokensMin}
                            max={GENERATION_LIMITS.maxTokensMax}
                        />
                    </NumericGrid>

                    <Footer>
                        <Button type="button" variant="outline" onClick={resetToDefaults}>
                            {SETTINGS_MESSAGES.resetGenerationAction}
                        </Button>
                        <Button type="submit" disabled={isSubmitting}>
                            {SETTINGS_MESSAGES.saveGenerationAction}
                        </Button>
                    </Footer>
                </Form>
            </Card>
        </SettingsSection>
    )
}
