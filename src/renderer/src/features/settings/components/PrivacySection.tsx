import { useCallback, useEffect, useState, type ComponentProps } from 'react'
import { ShieldCheck } from 'lucide-react'
import { toast } from 'sonner'
import { Button, Card } from '@/components/ui'
import { attachmentsClient } from '@/infrastructure/attachments/attachments.client'
import { ATTACHMENT_MESSAGES } from '@/shared/constants/attachments.constants'
import type { AttachmentConsentStatus } from '@/shared/types/attachments'
import { cn } from '@/shared/utils/cn'
import { formatAbsoluteDateTime } from '@/shared/utils/formatRelativeTime'
import { SettingsSection } from './SettingsSection'

/** Khung nội dung của section quyền riêng tư. */
const Panel = ({ className, ...props }: ComponentProps<'div'>): React.JSX.Element => (
    <div className={cn('flex flex-col gap-3', className)} {...props} />
)

/** Chữ giải thích tĩnh. */
const Explanation = ({ className, ...props }: ComponentProps<'p'>): React.JSX.Element => (
    <p className={cn('text-body-md text-on-surface-variant', className)} {...props} />
)

/** Hàng trạng thái đồng ý + nút đặt lại. */
const StatusRow = ({ className, ...props }: ComponentProps<'div'>): React.JSX.Element => (
    <div
        className={cn('flex flex-wrap items-center justify-between gap-3', className)}
        {...props}
    />
)

/** Hộp xác nhận đặt lại (hai bước, bàn phím dùng được). */
const ConfirmBox = ({ className, ...props }: ComponentProps<'div'>): React.JSX.Element => (
    <div
        role="alertdialog"
        aria-label={ATTACHMENT_MESSAGES.resetConsent}
        className={cn(
            'flex flex-col gap-2 rounded-card border border-warning/40 bg-warning/10 p-3',
            className
        )}
        {...props}
    />
)

/**
 * PrivacySection
 *
 * Chức năng chính: mục "Quyền riêng tư và tệp đính kèm" trong Cài đặt — hiển thị trạng thái đồng ý
 * (chỉ đọc từ Main), nút đặt lại kèm xác nhận, giải thích tĩnh về chặn/che best-effort và trỏ tới
 * điều khoản của NVIDIA (không khẳng định chính sách dữ liệu của họ).
 */
export function PrivacySection(): React.JSX.Element {
    const [status, setStatus] = useState<AttachmentConsentStatus | null>(null)
    const [loading, setLoading] = useState(true)
    const [confirming, setConfirming] = useState(false)
    const [resetting, setResetting] = useState(false)

    const refresh = useCallback(async (): Promise<void> => {
        const result = await attachmentsClient.getConsentStatus()
        setStatus(result.ok ? result.data : null)
        setLoading(false)
    }, [])

    useEffect(() => {
        let active = true
        void attachmentsClient.getConsentStatus().then((result) => {
            if (!active) return
            setStatus(result.ok ? result.data : null)
            setLoading(false)
        })
        return () => {
            active = false
        }
    }, [])

    const handleReset = async (): Promise<void> => {
        setResetting(true)
        const result = await attachmentsClient.resetConsent()
        setResetting(false)
        setConfirming(false)
        if (!result.ok) {
            toast.error(ATTACHMENT_MESSAGES.resetConsentFailed)
            return
        }
        await refresh()
    }

    return (
        <SettingsSection icon={ShieldCheck} title={ATTACHMENT_MESSAGES.settingsSectionTitle}>
            <Panel>
                <Explanation>{ATTACHMENT_MESSAGES.settingsSectionDescription}</Explanation>
                <Card className="flex flex-col gap-3 p-4">
                    <StatusRow>
                        <div className="flex min-w-0 flex-col gap-0.5">
                            <span className="text-label-sm text-on-surface-variant">
                                {ATTACHMENT_MESSAGES.consentStatusLabel}
                            </span>
                            <span role="status" className="text-body-md text-on-surface">
                                {loading
                                    ? ATTACHMENT_MESSAGES.consentLoading
                                    : status?.consented && status.consentedAt
                                      ? ATTACHMENT_MESSAGES.consentGranted(
                                            formatAbsoluteDateTime(status.consentedAt)
                                        )
                                      : ATTACHMENT_MESSAGES.consentNotGranted}
                            </span>
                        </div>
                        {!confirming ? (
                            <Button
                                variant="outline"
                                size="sm"
                                disabled={loading || resetting || status?.consented !== true}
                                onClick={() => setConfirming(true)}
                            >
                                {ATTACHMENT_MESSAGES.resetConsent}
                            </Button>
                        ) : null}
                    </StatusRow>
                    {confirming ? (
                        <ConfirmBox>
                            <p className="text-body-md text-on-surface">
                                {ATTACHMENT_MESSAGES.resetConsentConfirmPrompt}
                            </p>
                            <div className="flex flex-wrap justify-end gap-2">
                                <Button
                                    variant="ghost"
                                    size="sm"
                                    disabled={resetting}
                                    onClick={() => setConfirming(false)}
                                >
                                    {ATTACHMENT_MESSAGES.cancel}
                                </Button>
                                <Button
                                    variant="destructive-soft"
                                    size="sm"
                                    disabled={resetting}
                                    onClick={() => void handleReset()}
                                >
                                    {ATTACHMENT_MESSAGES.resetConsentConfirm}
                                </Button>
                            </div>
                        </ConfirmBox>
                    ) : null}
                </Card>
                <Explanation>{ATTACHMENT_MESSAGES.privacyExplanation}</Explanation>
                <Explanation>{ATTACHMENT_MESSAGES.previewDisclaimer}</Explanation>
                <Explanation>{ATTACHMENT_MESSAGES.termsPointer}</Explanation>
            </Panel>
        </SettingsSection>
    )
}
