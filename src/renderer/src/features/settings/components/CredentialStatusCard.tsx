import type { ComponentProps } from 'react'
import { ShieldAlert } from 'lucide-react'
import { CredentialStatusBadge } from '@/components/common/CredentialStatusBadge'
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
    AlertDialogTrigger,
    Button,
    Card,
    Mono
} from '@/components/ui'
import { SETTINGS_MESSAGES } from '../settings.constants'
import type { CredentialStatus } from '@/shared/types/credential'
import { cn } from '@/shared/utils/cn'
import { formatLatency } from '@/shared/utils/formatLatency'
import { useConnectionCheck } from '../hooks/useConnectionCheck'
import { formatDate } from '@/shared/utils/formatDate'
import { useClearApiKey } from '../hooks/useClearApiKey'
import { useCredentialStatus } from '../hooks/useCredentialStatus'
import { ConnectionCheckButton } from './ConnectionCheckButton'

interface CredentialStatusCardProps {
    /** Gọi khi người dùng muốn thay key; bỏ trống thì không hiện nút "Thay Key". */
    onEditKey?: () => void
    /** Class bổ sung cho card. */
    className?: string
}

// ─────────────────────────── Styled parts ───────────────────────────

/** Hàng nội dung: thông tin key bên trái, hành động bên phải (xuống dòng khi hẹp). */
const Row = ({ className, ...props }: ComponentProps<'div'>): React.JSX.Element => (
    <div
        className={cn(
            'flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between',
            className
        )}
        {...props}
    />
)

/** Cột thông tin key. */
const Info = ({ className, ...props }: ComponentProps<'div'>): React.JSX.Element => (
    <div className={cn('flex min-w-0 flex-col gap-1.5', className)} {...props} />
)

/** Hàng tên provider + badge trạng thái. */
const TitleRow = ({ className, ...props }: ComponentProps<'div'>): React.JSX.Element => (
    <div className={cn('flex flex-wrap items-center gap-2', className)} {...props} />
)

/** Tên provider kèm model. */
const Provider = ({ className, ...props }: ComponentProps<'h3'>): React.JSX.Element => (
    <h3 className={cn('text-title-md text-on-surface', className)} {...props} />
)

/** Dòng key đã che + thời điểm cập nhật. */
const KeyLine = ({ className, ...props }: ComponentProps<'div'>): React.JSX.Element => (
    <div
        className={cn(
            'flex flex-wrap items-center gap-x-2 gap-y-1 text-label-sm text-on-surface-variant',
            className
        )}
        {...props}
    />
)

/** Mặt nạ cố định của key (không suy ra từ key thật). */
const Mask = ({ className, ...props }: ComponentProps<typeof Mono>): React.JSX.Element => (
    <Mono size="sm" className={cn('tracking-widest text-on-surface', className)} {...props} />
)

/** Mốc cập nhật gần nhất. */
const UpdatedAt = ({ className, ...props }: ComponentProps<'span'>): React.JSX.Element => (
    <span className={cn('tabular-nums', className)} {...props} />
)

/** Dấu phân cách giữa mặt nạ key và mốc cập nhật. */
const Separator = ({ className, ...props }: ComponentProps<'span'>): React.JSX.Element => (
    <span className={cn('text-outline', className)} aria-hidden {...props}>
        ·
    </span>
)

/** Giải thích ý nghĩa của trạng thái hiện tại. */
const Explanation = ({ className, ...props }: ComponentProps<'p'>): React.JSX.Element => (
    <p className={cn('text-body-md text-on-surface-variant', className)} {...props} />
)

/** Nhóm nút hành động của card. */
const Actions = ({ className, ...props }: ComponentProps<'div'>): React.JSX.Element => (
    <div className={cn('flex shrink-0 flex-wrap items-center gap-2', className)} {...props} />
)

/** Hộp cảnh báo khi kho mã hóa không khả dụng. */
const WarningBox = ({ className, ...props }: ComponentProps<'div'>): React.JSX.Element => (
    <div
        className={cn(
            'mt-4 flex items-start gap-2 rounded-card border border-error/40 bg-error-container p-3',
            'text-body-md text-on-error-container',
            className
        )}
        role="alert"
        {...props}
    />
)

/** Icon cảnh báo trong hộp cảnh báo. */
const WarningIcon = ({
    className,
    ...props
}: ComponentProps<typeof ShieldAlert>): React.JSX.Element => (
    <ShieldAlert className={cn('mt-0.5 size-4 shrink-0', className)} aria-hidden {...props} />
)

/** Lỗi đọc trạng thái, hiển thị inline. */
const InlineError = ({ className, ...props }: ComponentProps<'p'>): React.JSX.Element => (
    <p role="alert" className={cn('mt-3 text-body-md text-error', className)} {...props} />
)

/** Khối "Kiểm tra": nút bấm và gợi ý về chi phí của lần kiểm tra. */
const CheckSection = ({ className, ...props }: ComponentProps<'div'>): React.JSX.Element => (
    <div className={cn('mt-4 flex flex-wrap items-center gap-x-3 gap-y-2', className)} {...props} />
)

/** Gợi ý ngắn cạnh nút "Kiểm tra". */
const CheckHint = ({ className, ...props }: ComponentProps<'p'>): React.JSX.Element => (
    <p className={cn('text-label-sm text-on-surface-variant', className)} {...props} />
)

/** Kết quả của lần kiểm tra gần nhất; màu theo `tone`. */
const CheckResult = ({
    tone,
    className,
    ...props
}: ComponentProps<'p'> & { tone: 'success' | 'error' }): React.JSX.Element => (
    <p
        className={cn(
            'mt-2 text-body-md',
            tone === 'success' ? 'text-secondary' : 'text-error',
            className
        )}
        {...props}
    />
)

// ─────────────────────────── Logic trình bày ───────────────────────────

/**
 * Chọn câu giải thích cho trạng thái hiện tại.
 *
 * Ưu tiên cảnh báo thiếu kho mã hóa trước, vì khi đó app từ chối lưu key và người dùng cần biết
 * lý do thay vì chỉ thấy "chưa cấu hình".
 */
function resolveExplanation(status: CredentialStatus | null, isLoading: boolean): string {
    if (!status) {
        return isLoading
            ? SETTINGS_MESSAGES.describedLoading
            : SETTINGS_MESSAGES.describedNotConfigured
    }

    if (!status.secureStorageAvailable) {
        return SETTINGS_MESSAGES.describedSecureStorageUnavailable
    }

    return status.configured
        ? SETTINGS_MESSAGES.describedConfigured
        : SETTINGS_MESSAGES.describedNotConfigured
}

// ─────────────────────────── Component ───────────────────────────

/**
 * CredentialStatusCard
 *
 * Chức năng chính: thẻ quản lý NVIDIA API Key trong trang Cài đặt.
 *
 * Tính năng:
 * - Tên provider + badge trạng thái, mặt nạ key CỐ ĐỊNH và ngày cập nhật (không suy ra từ key).
 * - Nút "Thay Key" (mở hộp thoại) và "Xóa Key" (xác nhận bằng AlertDialog).
 * - Nút "Kiểm tra": gửi một yêu cầu tối giản qua Main để xác nhận key + kết nối + model, có trạng
 *   thái đang chạy, thành công (kèm độ trễ) và lỗi theo từng mã lỗi.
 * - Cảnh báo rõ khi OS thiếu kho mã hóa an toàn, lỗi đọc trạng thái hiển thị inline.
 *
 * Cách dùng:
 * @example
 * ```tsx
 * <CredentialStatusCard onEditKey={() => setDialogOpen(true)} />
 * ```
 */
export function CredentialStatusCard({
    onEditKey,
    className
}: CredentialStatusCardProps): React.JSX.Element {
    const { status, isLoading, error } = useCredentialStatus()
    const { clear, isClearing } = useClearApiKey()
    const { state: checkState, isChecking, check } = useConnectionCheck()

    const isConfigured = status?.configured === true
    // Chỉ kiểm tra được khi đã có key và OS có kho mã hóa: cả hai thiếu đều khiến Main từ chối.
    const canCheck = isConfigured && status?.secureStorageAvailable !== false
    const updatedAtMs = status?.updatedAt ? Date.parse(status.updatedAt) : Number.NaN
    const showUpdatedAt = isConfigured && !Number.isNaN(updatedAtMs)

    return (
        <Card className={cn('p-4 sm:p-5', className)}>
            <Row>
                <Info>
                    <TitleRow>
                        <Provider>
                            {SETTINGS_MESSAGES.providerName} {SETTINGS_MESSAGES.providerModel}
                        </Provider>
                        <CredentialStatusBadge status={status} isLoading={isLoading} />
                    </TitleRow>

                    {isConfigured ? (
                        <KeyLine>
                            <Mask aria-hidden>{SETTINGS_MESSAGES.keyMask}</Mask>
                            <Separator />
                            <UpdatedAt>
                                {SETTINGS_MESSAGES.updatedAtLabel}{' '}
                                {showUpdatedAt
                                    ? formatDate(updatedAtMs)
                                    : SETTINGS_MESSAGES.updatedAtUnavailable}
                            </UpdatedAt>
                        </KeyLine>
                    ) : status?.secureStorageAvailable === false ? null : (
                        <Explanation>{resolveExplanation(status, isLoading)}</Explanation>
                    )}
                </Info>

                {isConfigured && (
                    <Actions>
                        {onEditKey && (
                            <Button variant="outline" onClick={onEditKey}>
                                {SETTINGS_MESSAGES.replaceKeyAction}
                            </Button>
                        )}
                        <AlertDialog>
                            <AlertDialogTrigger asChild>
                                <Button variant="destructive-soft" disabled={isClearing}>
                                    {SETTINGS_MESSAGES.clearAction}
                                </Button>
                            </AlertDialogTrigger>
                            <AlertDialogContent>
                                <AlertDialogHeader>
                                    <AlertDialogTitle>
                                        {SETTINGS_MESSAGES.clearDialogTitle}
                                    </AlertDialogTitle>
                                    <AlertDialogDescription>
                                        {SETTINGS_MESSAGES.clearDialogDescription}
                                    </AlertDialogDescription>
                                </AlertDialogHeader>
                                <AlertDialogFooter>
                                    <AlertDialogCancel>
                                        {SETTINGS_MESSAGES.clearDialogCancel}
                                    </AlertDialogCancel>
                                    <AlertDialogAction
                                        onClick={() => void clear()}
                                        disabled={isClearing}
                                    >
                                        {SETTINGS_MESSAGES.clearDialogConfirm}
                                    </AlertDialogAction>
                                </AlertDialogFooter>
                            </AlertDialogContent>
                        </AlertDialog>
                    </Actions>
                )}
            </Row>

            {isConfigured && (
                <Explanation className="mt-2">{resolveExplanation(status, isLoading)}</Explanation>
            )}

            <CheckSection>
                <ConnectionCheckButton
                    isChecking={isChecking}
                    onClick={() => void check()}
                    disabled={!canCheck}
                />
                <CheckHint>{SETTINGS_MESSAGES.checkConnectionHint}</CheckHint>
            </CheckSection>

            {checkState.status === 'success' && (
                <CheckResult role="status" tone="success">
                    {SETTINGS_MESSAGES.checkConnectionSuccessInline(
                        formatLatency(checkState.latencyMs)
                    )}
                </CheckResult>
            )}

            {checkState.status === 'error' && (
                <CheckResult role="alert" tone="error">
                    {checkState.error.message}
                </CheckResult>
            )}

            {status && !status.secureStorageAvailable && (
                <WarningBox>
                    <WarningIcon />
                    <span>{SETTINGS_MESSAGES.describedSecureStorageUnavailable}</span>
                </WarningBox>
            )}

            {error && <InlineError>{error.message}</InlineError>}
        </Card>
    )
}
