import type { ComponentProps } from 'react'
import { CheckCircle2, Rocket, ShieldCheck, SquareTerminal } from 'lucide-react'
import {
    Button,
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle
} from '@/components/ui'
import { cn } from '@/shared/utils/cn'
import { MODEL_DISPLAY_NAME } from '@/shared/constants/model.constants'
import { ApiKeyForm } from './ApiKeyForm'
import { SETTINGS_MESSAGES } from '../settings.constants'
import { useFirstRunApiKeyDialog } from '../hooks/useFirstRunApiKeyDialog'

interface FirstRunApiKeyDialogProps {
    /** `false` khi route hiện tại không nên hiện hộp thoại (ví dụ trang Cài đặt). */
    enabled?: boolean
}

// ─────────────────────────── Styled parts ───────────────────────────

/** Khối đầu hộp thoại: logo bên trái, nhãn + tiêu đề + mô tả bên phải. */
const Intro = ({ className, ...props }: ComponentProps<'div'>): React.JSX.Element => (
    <div className={cn('flex items-start gap-4', className)} {...props} />
)

/** Ô logo navy với icon terminal mint theo design. */
const LogoBox = ({ className, ...props }: ComponentProps<'span'>): React.JSX.Element => (
    <span
        className={cn(
            'flex size-12 shrink-0 items-center justify-center rounded-card bg-primary-container text-secondary-container',
            className
        )}
        aria-hidden
        {...props}
    />
)

/** Cột nội dung bên phải logo. */
const IntroBody = ({ className, ...props }: ComponentProps<'div'>): React.JSX.Element => (
    <div className={cn('flex min-w-0 flex-col gap-1.5', className)} {...props} />
)

/** Nhãn "Thiết lập lần đầu": chữ navy trên nền mint nhạt. */
const SetupBadge = ({ className, ...props }: ComponentProps<'span'>): React.JSX.Element => (
    <span
        className={cn(
            'inline-flex w-fit items-center rounded-full bg-mint-tint px-2 py-0.5 text-label-sm text-primary-container',
            className
        )}
        {...props}
    />
)

/** Nhóm chọn nhà cung cấp: app chỉ có NVIDIA nên đây là thông tin tĩnh, không phải control. */
const ProviderGroup = ({ className, ...props }: ComponentProps<'div'>): React.JSX.Element => (
    <div className={cn('flex flex-col gap-2', className)} {...props} />
)

/** Nhãn nhỏ phía trên provider. */
const ProviderLabel = ({ className, ...props }: ComponentProps<'p'>): React.JSX.Element => (
    <p className={cn('text-label-lg text-on-surface', className)} {...props} />
)

/** Ô provider duy nhất (NVIDIA), trạng thái đang chọn theo design. */
const ProviderTile = ({ className, ...props }: ComponentProps<'div'>): React.JSX.Element => (
    <div
        className={cn(
            'flex items-center justify-between gap-2 rounded-control border-2 border-secondary bg-mint-tint px-3 py-2',
            className
        )}
        {...props}
    />
)

/** Nhóm tên provider + model trong ô provider. */
const ProviderName = ({ className, ...props }: ComponentProps<'div'>): React.JSX.Element => (
    <div className={cn('flex min-w-0 flex-col', className)} {...props} />
)

/** Tên provider. */
const ProviderTitle = ({ className, ...props }: ComponentProps<'span'>): React.JSX.Element => (
    <span className={cn('text-label-lg text-primary-container', className)} {...props} />
)

/** Tên model đi kèm provider. */
const ProviderModel = ({ className, ...props }: ComponentProps<'span'>): React.JSX.Element => (
    <span className={cn('text-label-sm text-primary-container/70', className)} {...props} />
)

/** Hộp ghi chú màu nền dịu, có icon khiên. */
const InfoBox = ({ className, ...props }: ComponentProps<'div'>): React.JSX.Element => (
    <div
        className={cn(
            'flex items-start gap-2 rounded-card border border-outline-variant bg-surface-container-low p-3',
            className
        )}
        {...props}
    />
)

/** Icon khiên mint trong hộp ghi chú. */
const InfoIcon = ({
    className,
    ...props
}: ComponentProps<typeof ShieldCheck>): React.JSX.Element => (
    <ShieldCheck
        className={cn('mt-0.5 size-4 shrink-0 text-secondary', className)}
        aria-hidden
        {...props}
    />
)

/** Nội dung chữ của hộp ghi chú. */
const InfoText = ({ className, ...props }: ComponentProps<'p'>): React.JSX.Element => (
    <p className={cn('text-body-md text-on-surface-variant', className)} {...props} />
)

// ─────────────────────────── Component ───────────────────────────

/**
 * FirstRunApiKeyDialog
 *
 * Chức năng chính: hộp thoại chào mừng và nhập NVIDIA API Key trong lần chạy đầu tiên.
 *
 * Tính năng:
 * - Tự mở khi chưa có key và kho mã hóa khả dụng; "Bỏ qua lần này" chỉ đóng cho phiên hiện tại.
 * - Enter trong ô nhập gửi form (hành vi submit chuẩn), nút "Lưu Key & bắt đầu" cũng gửi form.
 * - Dùng lại `ApiKeyForm` nên validate/IPC/reset key giống hệt trang Cài đặt.
 * - Không có nút X theo design; đóng bằng "Bỏ qua lần này" hoặc Escape.
 *
 * @param enabled Tắt hộp thoại theo route mà không làm mất trạng thái "đã bỏ qua".
 * Cách dùng:
 * @example
 * ```tsx
 * <FirstRunApiKeyDialog />
 * ```
 */
export function FirstRunApiKeyDialog({
    enabled = true
}: FirstRunApiKeyDialogProps): React.JSX.Element {
    const { open, dismiss } = useFirstRunApiKeyDialog(enabled)

    return (
        <Dialog open={open} onOpenChange={(next) => !next && dismiss()}>
            <DialogContent className="max-w-lg" showClose={false}>
                <DialogHeader className="pr-0">
                    <Intro>
                        <LogoBox>
                            <SquareTerminal className="size-5" aria-hidden />
                        </LogoBox>
                        <IntroBody>
                            <SetupBadge>{SETTINGS_MESSAGES.firstRunBadge}</SetupBadge>
                            <DialogTitle>{SETTINGS_MESSAGES.firstRunTitle}</DialogTitle>
                            <DialogDescription>
                                {SETTINGS_MESSAGES.firstRunDescription}
                            </DialogDescription>
                        </IntroBody>
                    </Intro>
                </DialogHeader>

                <ProviderGroup className="mt-4">
                    <ProviderLabel>{SETTINGS_MESSAGES.providerLabel}</ProviderLabel>
                    <ProviderTile>
                        <ProviderName>
                            <ProviderTitle>{SETTINGS_MESSAGES.providerName}</ProviderTitle>
                            <ProviderModel>{MODEL_DISPLAY_NAME}</ProviderModel>
                        </ProviderName>
                        <CheckCircle2 className="size-4 shrink-0 text-secondary" aria-hidden />
                    </ProviderTile>
                </ProviderGroup>

                <ApiKeyForm
                    className="mt-4"
                    label={SETTINGS_MESSAGES.apiKeyDialogLabel}
                    submitLabel={SETTINGS_MESSAGES.saveAndStartAction}
                    submitIcon={<Rocket className="size-4" aria-hidden />}
                    footnote={
                        <InfoBox>
                            <InfoIcon />
                            <InfoText>{SETTINGS_MESSAGES.firstRunInfo}</InfoText>
                        </InfoBox>
                    }
                    onSaved={dismiss}
                >
                    <Button variant="outline" onClick={dismiss}>
                        {SETTINGS_MESSAGES.skipAction}
                    </Button>
                </ApiKeyForm>
            </DialogContent>
        </Dialog>
    )
}
