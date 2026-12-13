import { useEffect, useId, useRef, useState, type ComponentProps, type KeyboardEvent } from 'react'
import { cn } from '@/shared/utils/cn'
import { validateSessionTitle } from '@/shared/utils/sessionTitle'
import { SESSIONS_MESSAGES } from '../sessions.constants'

interface SessionRenameInputProps {
    /** Tiêu đề hiện tại tại thời điểm bắt đầu sửa (dùng để phát hiện không đổi). */
    initialTitle: string
    /** Gọi khi người dùng xác nhận; trả `true` khi Main lưu thành công. */
    onSave: (title: string) => Promise<boolean>
    /** Gọi khi người dùng hủy (Escape hoặc blur). */
    onCancel: () => void
    /** Class bổ sung cho khung ngoài. */
    className?: string
}

// ─────────────────────────── Styled parts ───────────────────────────

/** Khối ô nhập + lỗi xếp dọc, chừa chỗ cho nút thao tác bên phải. */
const Container = ({ className, ...props }: ComponentProps<'div'>): React.JSX.Element => (
    <div className={cn('flex min-w-0 flex-1 flex-col gap-0.5', className)} {...props} />
)

/** Ô nhập tên session, kích thước gọn trong hàng danh sách. */
const TextInput = ({ className, ...props }: ComponentProps<'input'>): React.JSX.Element => (
    <input
        type="text"
        className={cn(
            'h-8 w-full rounded-control border border-ring bg-surface-container-lowest px-2',
            'text-body-md text-on-surface',
            'focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
            'aria-invalid:border-error aria-invalid:focus-visible:ring-error',
            className
        )}
        {...props}
    />
)

/** Lỗi validate hiển thị ngay dưới ô nhập. */
const ErrorText = ({ className, ...props }: ComponentProps<'p'>): React.JSX.Element => (
    <p role="alert" className={cn('text-label-sm text-error', className)} {...props} />
)

// ─────────────────────────── Component ───────────────────────────

/**
 * SessionRenameInput
 *
 * Chức năng chính: ô nhập đổi tên session ngay trong hàng danh sách (inline rename).
 *
 * Hành vi (đã chốt):
 * - Enter: lưu. Escape: hủy. Blur: HỦY (không lưu) để tránh đổi tên ngoài ý muốn khi người dùng
 *   bấm sang chỗ khác.
 * - Enter đang trong lúc IME đang tổ hợp (tiếng Việt/CJK) KHÔNG lưu: kiểm tra `isComposing` và
 *   `keyCode === 229`.
 * - Tiêu đề được làm sạch + validate bằng đúng quy tắc F5; lỗi hiển thị inline.
 *
 * Cách dùng:
 * @example
 * ```tsx
 * <SessionRenameInput
 *     initialTitle={session.title}
 *     onSave={(title) => renameSession(session.id, title)}
 *     onCancel={() => setEditingId(null)}
 * />
 * ```
 */
export function SessionRenameInput({
    initialTitle,
    onSave,
    onCancel,
    className
}: SessionRenameInputProps): React.JSX.Element {
    const inputId = useId()
    const errorId = `${inputId}-error`

    const inputRef = useRef<HTMLInputElement>(null)
    const [value, setValue] = useState(initialTitle)
    const [error, setError] = useState<string | null>(null)
    const [isSaving, setIsSaving] = useState(false)

    // Focus ngay và nhắc lại ở macrotask kế tiếp: khi ô nhập này mở từ menu Dialog, Radix có thể
    // trả focus về nút đã mở menu ngay sau khi dialog đóng và "cướp" focus của ô nhập.
    useEffect(() => {
        const element = inputRef.current
        if (!element) return

        const focusAndSelect = (): void => {
            element.focus()
            element.select()
        }

        focusAndSelect()
        const timer = setTimeout(focusAndSelect, 0)
        return () => clearTimeout(timer)
    }, [])

    const save = async (): Promise<void> => {
        if (isSaving) return

        const validation = validateSessionTitle(value)
        if (!validation.ok) {
            setError(SESSIONS_MESSAGES.invalidTitle)
            return
        }

        if (validation.value === initialTitle) {
            onCancel()
            return
        }

        setError(null)
        setIsSaving(true)
        const saved = await onSave(validation.value)
        setIsSaving(false)
        if (!saved) setError(SESSIONS_MESSAGES.invalidTitle)
    }

    const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>): void => {
        if (event.key === 'Escape') {
            event.preventDefault()
            onCancel()
            return
        }

        if (event.key !== 'Enter') return

        // Không lưu khi Enter đang là phím xác nhận tổ hợp IME.
        if (event.nativeEvent.isComposing || event.keyCode === 229) {
            event.preventDefault()
            return
        }

        event.preventDefault()
        void save()
    }

    return (
        <Container className={className}>
            <TextInput
                ref={inputRef}
                id={inputId}
                value={value}
                onChange={(event) => {
                    setValue(event.target.value)
                    if (error) setError(null)
                }}
                onKeyDown={handleKeyDown}
                onFocus={(event) => event.currentTarget.select()}
                onBlur={() => {
                    if (!isSaving) onCancel()
                }}
                disabled={isSaving}
                aria-label={SESSIONS_MESSAGES.renameLabel}
                aria-invalid={error !== null || undefined}
                aria-describedby={error ? errorId : undefined}
                autoComplete="off"
                spellCheck={false}
            />
            {error ? <ErrorText id={errorId}>{error}</ErrorText> : null}
        </Container>
    )
}
