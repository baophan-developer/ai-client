import type { ComponentProps, ReactNode } from 'react'
import { Button } from '@/components/ui'
import { ControlledInput } from '@/components/common/form/ControlledInput'
import { cn } from '@/shared/utils/cn'
import { useApiKeyForm } from '../hooks/useApiKeyForm'
import { SETTINGS_MESSAGES } from '../settings.constants'

interface ApiKeyFormProps {
    /** Nhãn của ô nhập key. */
    label?: string
    /** Nhãn nút gửi form. */
    submitLabel?: string
    /** Icon (tùy chọn) đặt trước nhãn nút gửi. */
    submitIcon?: ReactNode
    /** Hành động phụ ở bên trái footer, ví dụ nút "Bỏ qua lần này" hoặc "Hủy". */
    children?: ReactNode
    /** Khối ghi chú hiển thị ngay trên hàng hành động (ví dụ hộp thông tin first-run). */
    footnote?: ReactNode
    /** Gọi sau khi lưu key thành công. */
    onSaved?: () => void
    /** Hiện dòng mô tả an toàn dưới ô nhập. */
    showHelp?: boolean
    /** Class bổ sung cho form. */
    className?: string
}

// ─────────────────────────── Styled parts ───────────────────────────

/** Form xếp dọc: ô nhập rồi tới hàng hành động. */
const Form = ({ className, ...props }: ComponentProps<'form'>): React.JSX.Element => (
    <form className={cn('flex flex-col gap-4', className)} noValidate {...props} />
)

/** Hàng hành động: hành động phụ bên trái, nút lưu bên phải. */
const Footer = ({ className, ...props }: ComponentProps<'div'>): React.JSX.Element => (
    <div className={cn('flex items-center justify-between gap-3', className)} {...props} />
)

/** Nhóm hành động phụ (nếu có) để giữ nút lưu ở mép phải khi không có hành động phụ. */
const SecondaryActions = ({ className, ...props }: ComponentProps<'div'>): React.JSX.Element => (
    <div className={cn('flex items-center gap-2', className)} {...props} />
)

// ─────────────────────────── Component ───────────────────────────

/**
 * ApiKeyForm
 *
 * Chức năng chính: form nhập và lưu NVIDIA API Key, dùng trong trang Cài đặt và hộp thoại
 * thiết lập lần đầu.
 *
 * Tính năng:
 * - Ô nhập dạng password, có nút hiện/ẩn nội dung đang gõ, tắt autocomplete.
 * - Validate bằng Zod, hiện lỗi tiếng Việt ngay dưới ô nhập, khóa nút khi đang lưu.
 * - Sau khi lưu thành công: reset ô nhập (key rời React state/DOM) rồi gọi `onSaved`.
 * - Footer nhận hành động phụ qua `children` (Hủy / Bỏ qua lần này).
 *
 * Cách dùng:
 * @example
 * ```tsx
 * <ApiKeyForm submitLabel="Lưu Key & bắt đầu" onSaved={close}>
 *     <Button variant="outline" onClick={close}>Bỏ qua lần này</Button>
 * </ApiKeyForm>
 * ```
 */
export function ApiKeyForm({
    label = SETTINGS_MESSAGES.apiKeyLabel,
    submitLabel = SETTINGS_MESSAGES.saveAction,
    submitIcon,
    children,
    footnote,
    onSaved,
    showHelp = true,
    className
}: ApiKeyFormProps): React.JSX.Element {
    const { control, onSubmit, isSubmitting } = useApiKeyForm({ onSaved })

    return (
        <Form onSubmit={onSubmit} className={className}>
            <ControlledInput
                control={control}
                name="apiKey"
                label={label}
                description={showHelp ? SETTINGS_MESSAGES.apiKeyHelp : undefined}
                type="password"
                revealable
                autoComplete="off"
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                placeholder="nvapi-..."
            />
            {footnote}
            <Footer>
                {children ? <SecondaryActions>{children}</SecondaryActions> : <span />}
                <Button type="submit" disabled={isSubmitting}>
                    {submitIcon}
                    {submitLabel}
                </Button>
            </Footer>
        </Form>
    )
}
