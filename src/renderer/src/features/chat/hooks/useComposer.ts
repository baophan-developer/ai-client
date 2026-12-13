import { useCallback, useEffect, useState, type RefObject } from 'react'
import { toast } from 'sonner'
import type { Result } from '@/shared/types/result'
import { MAX_CHAT_MESSAGE_LENGTH } from '@/shared/constants/chat.constants'
import { MAX_COMPOSER_ROWS, CHAT_MESSAGES } from '../chat.constants'

interface UseComposerOptions {
    /** Ref của textarea do component sở hữu (hook không tạo ref để tránh đọc ref khi render). */
    textareaRef: RefObject<HTMLTextAreaElement | null>
    /** Session đang mở. */
    sessionId: string
    /** Draft hiện tại. */
    draft: string
    /** Gửi tin nhắn. */
    onSend: (text: string) => Promise<Result<void>>
    /** Dừng câu trả lời. */
    onStop: () => Promise<Result<void>>
    /** Đang stream (nút Gửi đổi thành Dừng). */
    isStreaming: boolean
    /** Đang gửi tin nhắn. */
    isSubmitting: boolean
    /** Ô nhập bị khóa vì thiếu key/kho chỉ đọc. */
    disabled: boolean
    /** Lý do khóa, hiển thị dưới ô nhập. */
    disabledReason: string | null
}

/** Giá trị `useComposer` trả về. */
export interface ComposerController {
    /** Lỗi hiện tại (vượt giới hạn hoặc lỗi gửi). */
    error: string | null
    /** Có thể gửi hay không. */
    canSend: boolean
    /** Đang vượt giới hạn ký tự. */
    isTooLong: boolean
    /** Số ký tự hiện tại. */
    length: number
    /** Nhãn gợi ý bên dưới. */
    hint: string
    /** Xử lý phím trong textarea. */
    handleKeyDown: (event: React.KeyboardEvent<HTMLTextAreaElement>) => void
    /** Gửi tin nhắn hiện tại. */
    handleSend: () => Promise<void>
    /** Dừng câu trả lời. */
    handleStop: () => Promise<void>
}

/** `true` khi tiêu điểm đang ở một ô nhập khác (không được cướp focus). */
function isEditingElsewhere(container: Element | null): boolean {
    const active = document.activeElement
    if (!(active instanceof HTMLElement)) return false
    if (container?.contains(active)) return false

    const tag = active.tagName.toLowerCase()
    return tag === 'input' || tag === 'textarea' || tag === 'select' || active.isContentEditable
}

/**
 * useComposer
 *
 * Chức năng chính: điều khiển ô soạn tin nhắn — auto-resize, phím tắt, gửi/dừng, focus.
 *
 * - Enter gửi; Shift+Enter xuống dòng; Enter trong lúc IME tổ hợp không gửi.
 * - Focus ô nhập khi đổi session hoặc sau khi gửi, nhưng không cướp focus nếu người dùng đang gõ ở
 *   ô nhập khác.
 * - Không tự cắt văn bản: vượt giới hạn thì báo lỗi và khóa gửi.
 *
 * @param options Draft, callback gửi/dừng và trạng thái khóa.
 * @returns Ref, lỗi, cờ canSend và handler.
 *
 * @example
 * ```ts
 * const composer = useComposer({ sessionId, draft, onDraftChange, onSend, onStop, ... })
 * ```
 */
export function useComposer(options: UseComposerOptions): ComposerController {
    const {
        sessionId,
        textareaRef,
        draft,
        onSend,
        onStop,
        isStreaming,
        isSubmitting,
        disabled,
        disabledReason
    } = options

    const [error, setError] = useState<string | null>(null)

    const length = draft.length
    const isTooLong = length > MAX_CHAT_MESSAGE_LENGTH
    const canSend =
        !disabled && !isStreaming && !isSubmitting && !isTooLong && draft.trim().length > 0

    // Auto-resize theo nội dung, tối đa MAX_COMPOSER_ROWS dòng.
    useEffect(() => {
        const textarea = textareaRef.current
        if (!textarea) return

        textarea.style.height = 'auto'
        const lineHeight = 22
        const maxHeight = lineHeight * MAX_COMPOSER_ROWS
        textarea.style.height = `${Math.min(textarea.scrollHeight, maxHeight)}px`
    }, [draft, textareaRef])

    // Focus khi đổi session (không cướp focus nếu đang gõ ở nơi khác).
    useEffect(() => {
        if (disabled) return
        const container = textareaRef.current?.closest('[data-slot="composer"]') ?? null
        if (isEditingElsewhere(container)) return

        const timer = setTimeout(() => textareaRef.current?.focus(), 0)
        return () => clearTimeout(timer)
    }, [sessionId, disabled, textareaRef])

    const handleSend = useCallback(async () => {
        if (isTooLong) {
            setError(CHAT_MESSAGES.tooLong(MAX_CHAT_MESSAGE_LENGTH))
            return
        }
        if (draft.trim().length === 0) {
            setError(CHAT_MESSAGES.emptyInput)
            return
        }
        if (!canSend) return

        setError(null)
        const result = await onSend(draft)
        if (!result.ok) {
            setError(result.error.message)
            toast.error(result.error.message)
            return
        }

        textareaRef.current?.focus()
    }, [canSend, draft, isTooLong, onSend, textareaRef])

    const handleStop = useCallback(async () => {
        const result = await onStop()
        if (!result.ok) toast.error(result.error.message)
        textareaRef.current?.focus()
    }, [onStop, textareaRef])

    const handleKeyDown = useCallback(
        (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
            if (event.key !== 'Enter') return

            // Enter xác nhận tổ hợp IME (tiếng Việt/CJK) không được gửi.
            if (event.nativeEvent.isComposing || event.keyCode === 229) {
                event.preventDefault()
                return
            }

            if (event.shiftKey) return

            event.preventDefault()
            void handleSend()
        },
        [handleSend]
    )

    const hint = disabledReason ?? CHAT_MESSAGES.inputHint

    return {
        error,
        canSend,
        isTooLong,
        length,
        hint,
        handleKeyDown,
        handleSend,
        handleStop
    }
}
