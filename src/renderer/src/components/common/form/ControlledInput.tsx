import { useId, useState, type ChangeEvent, type ComponentProps } from 'react'
import { Controller, type Control, type FieldPath, type FieldValues } from 'react-hook-form'
import { Eye, EyeOff } from 'lucide-react'
import { Button, Input, Label } from '@/components/ui'
import { cn } from '@/shared/utils/cn'

interface ControlledInputProps<TValues extends FieldValues> extends Omit<
    ComponentProps<typeof Input>,
    'name' | 'defaultValue' | 'value' | 'onChange'
> {
    /** `control` lấy từ `useForm`. */
    control: Control<TValues>
    /** Tên field, được kiểm tra kiểu theo schema của form. */
    name: FieldPath<TValues>
    /** Nhãn hiển thị phía trên ô nhập. */
    label: string
    /** Mô tả ngắn hiển thị dưới ô nhập (tự ẩn khi có lỗi). */
    description?: string
    /** `true` khi ô mật khẩu có nút hiện/ẩn nội dung đang gõ (không đọc lại key đã lưu). */
    revealable?: boolean
    /**
     * `true` khi field là số: giá trị được đọc bằng `valueAsNumber` thay vì chuỗi, để schema Zod
     * nhận đúng kiểu `number`. Ô rỗng được ghi là `undefined` (Zod báo lỗi thay vì nhận `NaN`).
     */
    numeric?: boolean
    /** Class bổ sung cho khối field. */
    className?: string
}

// ─────────────────────────── Styled parts ───────────────────────────

/** Khối field: label, ô nhập, mô tả hoặc lỗi xếp dọc. */
const Field = ({ className, ...props }: ComponentProps<'div'>): React.JSX.Element => (
    <div className={cn('flex flex-col gap-1.5', className)} {...props} />
)

/** Mô tả phụ dưới ô nhập. */
const Description = ({ className, ...props }: ComponentProps<'p'>): React.JSX.Element => (
    <p className={cn('text-body-md text-on-surface-variant', className)} {...props} />
)

/** Lỗi validation; `role="alert"` để screen reader đọc ngay khi xuất hiện. */
const ErrorText = ({ className, ...props }: ComponentProps<'p'>): React.JSX.Element => (
    <p role="alert" className={cn('text-label-lg text-error', className)} {...props} />
)

/** Khung bọc ô nhập và nút hiện/ẩn để định vị nút theo mép phải. */
const InputShell = ({ className, ...props }: ComponentProps<'div'>): React.JSX.Element => (
    <div className={cn('relative', className)} {...props} />
)

/** Nút hiện/ẩn nội dung đang gõ; chỉ có icon nên cần `aria-label`. */
const RevealButton = ({
    revealed,
    className,
    ...props
}: ComponentProps<typeof Button> & { revealed: boolean }): React.JSX.Element => (
    <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        aria-label={revealed ? 'Ẩn API Key' : 'Hiện API Key'}
        className={cn('absolute top-1/2 right-1 -translate-y-1/2', className)}
        {...props}
    >
        {revealed ? (
            <EyeOff className="size-4" aria-hidden />
        ) : (
            <Eye className="size-4" aria-hidden />
        )}
    </Button>
)

// ─────────────────────────── Component ───────────────────────────

/**
 * ControlledInput
 *
 * Chức năng chính: ô nhập một dòng đã nối với React Hook Form qua `Controller`, kèm label, mô tả
 * và lỗi validation. Dùng chung cho mọi form trong app để không lặp boilerplate `Controller`.
 *
 * Tính năng:
 * - Tự gắn `htmlFor`/`id`/`aria-describedby`/`aria-invalid` cho khả năng truy cập.
 * - Hiện message lỗi từ Zod (`fieldState.error`) thay cho mô tả khi field không hợp lệ.
 * - Nhận mọi prop của `Input` (`type`, `placeholder`, `autoComplete`...).
 * - `revealable`: thêm nút hiện/ẩn cho ô mật khẩu (chỉ nội dung người dùng đang gõ).
 *
 * Cách dùng:
 * @example
 * ```tsx
 * <ControlledInput
 *     control={control}
 *     name="apiKey"
 *     label="NVIDIA API Key"
 *     type="password"
 *     autoComplete="off"
 * />
 * ```
 */
export function ControlledInput<TValues extends FieldValues>({
    control,
    name,
    label,
    description,
    revealable = false,
    numeric = false,
    className,
    ...inputProps
}: ControlledInputProps<TValues>): React.JSX.Element {
    const id = useId()
    const messageId = `${id}-message`
    const [isRevealed, setIsRevealed] = useState(false)
    const { type = 'text', ...rest } = inputProps
    const resolvedType = revealable ? (isRevealed ? 'text' : 'password') : type

    return (
        <Controller
            control={control}
            name={name}
            render={({ field, fieldState }) => {
                // `valueAsNumber` giữ giá trị là number cho schema; ô rỗng thành `NaN` (schema báo
                // "phải là số"). Dùng `NaN` thay cho `undefined` để input luôn CONTROLLED: nếu giá
                // trị là `undefined`, React coi input là uncontrolled và giữ lại giá trị cũ trong
                // DOM, khiến người dùng gõ tiếp thành số khác.
                const handleChange = numeric
                    ? (event: ChangeEvent<HTMLInputElement>): void => {
                          field.onChange(
                              event.target.value === '' ? Number.NaN : event.target.valueAsNumber
                          )
                      }
                    : field.onChange
                // `NaN` không hiển thị được: render chuỗi rỗng cho ô đang trống.
                const displayValue =
                    numeric && typeof field.value === 'number' && Number.isNaN(field.value)
                        ? ''
                        : field.value

                return (
                    <Field className={className}>
                        <Label htmlFor={id} invalid={fieldState.invalid}>
                            {label}
                        </Label>
                        <InputShell>
                            <Input
                                {...field}
                                {...rest}
                                value={displayValue}
                                onChange={handleChange}
                                id={id}
                                type={resolvedType}
                                invalid={fieldState.invalid}
                                aria-invalid={fieldState.invalid}
                                aria-describedby={
                                    (fieldState.error ?? description) ? messageId : undefined
                                }
                                className={cn(revealable && 'pr-11')}
                            />
                            {revealable && (
                                <RevealButton
                                    revealed={isRevealed}
                                    onClick={() => setIsRevealed((previous) => !previous)}
                                    disabled={rest.disabled}
                                />
                            )}
                        </InputShell>
                        {fieldState.error ? (
                            <ErrorText id={messageId}>{fieldState.error.message}</ErrorText>
                        ) : (
                            description && <Description id={messageId}>{description}</Description>
                        )}
                    </Field>
                )
            }}
        />
    )
}
