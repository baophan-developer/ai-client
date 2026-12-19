import { useId, type ComponentProps } from 'react'
import { Controller, type Control, type FieldPath, type FieldValues } from 'react-hook-form'
import { cn } from '@/shared/utils/cn'

/** Một lựa chọn của segmented control. */
export interface SegmentedOption {
    /** Giá trị được ghi vào form khi chọn. */
    value: string
    /** Nhãn ngắn hiển thị trên tile. */
    label: string
    /** Mô tả một dòng dưới nhãn (tùy chọn). */
    description?: string
}

interface ControlledSegmentedProps<TValues extends FieldValues> {
    /** `control` lấy từ `useForm`. */
    control: Control<TValues>
    /** Tên field, được kiểm tra kiểu theo schema của form. */
    name: FieldPath<TValues>
    /** Nhãn của cả nhóm lựa chọn. */
    label: string
    /** Mô tả ngắn dưới nhãn nhóm (tùy chọn). */
    description?: string
    /** Danh sách lựa chọn, theo thứ tự hiển thị. */
    options: readonly SegmentedOption[]
    /** Class bổ sung cho khối field. */
    className?: string
}

// ─────────────────────────── Styled parts ───────────────────────────

/** Khối field: nhãn nhóm, các tile lựa chọn và lỗi validation xếp dọc. */
const Field = ({ className, ...props }: ComponentProps<'fieldset'>): React.JSX.Element => (
    <fieldset className={cn('flex min-w-0 flex-col gap-2', className)} {...props} />
)

/** Nhãn của nhóm lựa chọn. */
const LegendText = ({ className, ...props }: ComponentProps<'legend'>): React.JSX.Element => (
    <legend className={cn('text-label-lg text-on-surface', className)} {...props} />
)

/** Mô tả phụ dưới nhãn nhóm. */
const Description = ({ className, ...props }: ComponentProps<'p'>): React.JSX.Element => (
    <p className={cn('text-body-md text-on-surface-variant', className)} {...props} />
)

/** Hàng tile lựa chọn; tự xuống dòng khi cửa sổ hẹp. */
const Options = ({ className, ...props }: ComponentProps<'div'>): React.JSX.Element => (
    <div className={cn('mt-1 flex flex-col gap-2 sm:flex-row', className)} {...props} />
)

/** Tile bấm được: là `<label>` nên bấm cả vùng cũng chọn; radio thật nằm bên trong. */
const Choice = ({
    checked,
    className,
    ...props
}: ComponentProps<'label'> & { checked: boolean }): React.JSX.Element => (
    <label
        className={cn(
            'flex flex-1 cursor-pointer flex-col gap-0.5 rounded-control border-2 px-3 py-2',
            'transition-colors duration-100 ease-out focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-2 focus-within:ring-offset-background',
            checked ? 'border-secondary bg-mint-tint' : 'border-outline-variant bg-transparent',
            className
        )}
        {...props}
    />
)

/** Radio ẩn: vẫn nhận bàn phím và screen reader, phần hiển thị do `Choice` lo. */
const HiddenRadio = ({ className, ...props }: ComponentProps<'input'>): React.JSX.Element => (
    <input type="radio" className={cn('sr-only', className)} {...props} />
)

/** Nhãn chữ của tile. */
const ChoiceLabel = ({ className, ...props }: ComponentProps<'span'>): React.JSX.Element => (
    <span className={cn('text-label-lg text-on-surface', className)} {...props} />
)

/** Mô tả một dòng của tile. */
const ChoiceDescription = ({ className, ...props }: ComponentProps<'span'>): React.JSX.Element => (
    <span className={cn('text-label-sm text-on-surface-variant', className)} {...props} />
)

/** Lỗi validation; `role="alert"` để screen reader đọc ngay khi xuất hiện. */
const ErrorText = ({ className, ...props }: ComponentProps<'p'>): React.JSX.Element => (
    <p role="alert" className={cn('text-label-lg text-error', className)} {...props} />
)

// ─────────────────────────── Component ───────────────────────────

/**
 * ControlledSegmented
 *
 * Chức năng chính: nhóm lựa chọn dạng tile đã nối với React Hook Form qua `Controller`.
 *
 * Tính năng:
 * - Radio thật trong `fieldset` + `legend` nên điều hướng bằng phím mũi tên hoạt động và screen
 *   reader đọc được cả nhóm.
 * - Hiện lỗi validation từ Zod ngay dưới nhóm.
 * - Dùng lại được cho mọi field kiểu chuỗi hữu hạn (mức suy luận, chế độ hiển thị...).
 *
 * Cách dùng:
 * @example
 * ```tsx
 * <ControlledSegmented
 *     control={control}
 *     name="thinkingMode"
 *     label="Chế độ suy luận"
 *     options={[{ value: 'on', label: 'Bật' }]}
 * />
 * ```
 */
export function ControlledSegmented<TValues extends FieldValues>({
    control,
    name,
    label,
    description,
    options,
    className
}: ControlledSegmentedProps<TValues>): React.JSX.Element {
    const id = useId()
    const messageId = `${id}-message`

    return (
        <Controller
            control={control}
            name={name}
            render={({ field, fieldState }) => (
                <Field
                    className={className}
                    aria-describedby={fieldState.error ? messageId : undefined}
                >
                    <LegendText>{label}</LegendText>
                    {description && <Description>{description}</Description>}
                    <Options>
                        {options.map((option) => {
                            const isChecked = String(field.value) === option.value

                            return (
                                <Choice key={option.value} checked={isChecked}>
                                    <HiddenRadio
                                        name={field.name}
                                        value={option.value}
                                        checked={isChecked}
                                        onChange={() => field.onChange(option.value)}
                                        onBlur={field.onBlur}
                                    />
                                    <ChoiceLabel
                                        className={isChecked ? 'text-primary-container' : ''}
                                    >
                                        {option.label}
                                    </ChoiceLabel>
                                    {option.description && (
                                        <ChoiceDescription
                                            className={isChecked ? 'text-primary-container' : ''}
                                        >
                                            {option.description}
                                        </ChoiceDescription>
                                    )}
                                </Choice>
                            )
                        })}
                    </Options>
                    {fieldState.error && (
                        <ErrorText id={messageId}>{fieldState.error.message}</ErrorText>
                    )}
                </Field>
            )}
        />
    )
}
