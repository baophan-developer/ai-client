import { useRef, type ComponentProps } from 'react'
import { Send, Square } from 'lucide-react'
import { Button } from '@/components/ui'
import type { Result } from '@/shared/types/result'
import { MAX_CHAT_MESSAGE_LENGTH } from '@/shared/constants/chat.constants'
import { APP_COMMAND_SHORTCUTS } from '@/shared/constants/appCommand.constants'
import { ATTACHMENT_MESSAGES } from '@/shared/constants/attachments.constants'
import { cn } from '@/shared/utils/cn'
import { formatShortcut } from '@/shared/utils/formatShortcut'
import { CHAT_MESSAGES } from '../chat.constants'
import { useComposer } from '../hooks/useComposer'
import { useChatStore } from '../store/chat.store'
import { AttachmentArea } from './AttachmentArea'

interface ComposerProps {
    /** Session đang mở. */
    sessionId: string
    /** Draft hiện tại của session. */
    draft: string
    /** Cập nhật draft. */
    onDraftChange: (text: string) => void
    /** Gửi tin nhắn. */
    onSend: (text: string) => Promise<Result<void>>
    /** Dừng câu trả lời. */
    onStop: () => Promise<Result<void>>
    /** Đang stream. */
    isStreaming: boolean
    /** Đang gửi. */
    isSubmitting: boolean
    /** Đang dừng. */
    isAborting: boolean
    /** Ô nhập bị khóa (thiếu key/chỉ đọc). */
    disabled: boolean
    /** Lý do khóa. */
    disabledReason: string | null
}

// ─────────────────────────── Styled parts ───────────────────────────

/** Vùng composer ở chân panel; giữ id để F5/F6 focus vào ô nhập. */
const Region = ({ className, ...props }: ComponentProps<'div'>): React.JSX.Element => (
    <div
        id="chat-composer-slot"
        data-slot="composer"
        className={cn(
            'shrink-0 border-t border-outline-variant bg-surface-container-lowest',
            className
        )}
        {...props}
    />
)

/** Cột nội dung giới hạn bề rộng, khớp với danh sách tin nhắn. */
const Inner = ({ className, ...props }: ComponentProps<'div'>): React.JSX.Element => (
    <div className={cn('mx-auto w-full max-w-3xl px-4 py-3 sm:px-6', className)} {...props} />
)

/** Khung nhập: viền đổi theo focus, các nút nằm cùng hàng đáy. */
const Field = ({ className, ...props }: ComponentProps<'form'>): React.JSX.Element => (
    <form
        className={cn(
            'flex items-end gap-2 rounded-card border border-outline-variant bg-background p-2',
            'transition-colors duration-100 ease-out focus-within:border-ring',
            className
        )}
        {...props}
    />
)

/** Textarea: không viền, tự giãn chiều cao, giữ văn bản thuần. */
const Textarea = ({ className, ...props }: ComponentProps<'textarea'>): React.JSX.Element => (
    <textarea
        rows={1}
        className={cn(
            'max-h-44 min-h-10 flex-1 resize-none bg-transparent px-2 py-2',
            'text-body-md text-on-surface placeholder:text-on-surface-variant',
            'focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-60',
            className
        )}
        {...props}
    />
)

/** Hàng dưới: gợi ý/lỗi bên trái, bộ đếm bên phải. */
const Footer = ({ className, ...props }: ComponentProps<'div'>): React.JSX.Element => (
    <div
        className={cn('mt-1.5 flex flex-wrap items-start justify-between gap-2', className)}
        {...props}
    />
)

/** Gợi ý phím tắt hoặc lý do khóa. */
const Hint = ({ className, ...props }: ComponentProps<'p'>): React.JSX.Element => (
    <p className={cn('text-label-sm text-on-surface-variant', className)} {...props} />
)

/** Lỗi của composer. */
const ErrorText = ({ className, ...props }: ComponentProps<'p'>): React.JSX.Element => (
    <p role="alert" className={cn('text-label-sm text-error', className)} {...props} />
)

/** Bộ đếm ký tự; chỉ hiện khi gần giới hạn. */
const Counter = ({ className, ...props }: ComponentProps<'span'>): React.JSX.Element => (
    <span
        className={cn('text-label-sm text-on-surface-variant tabular-nums', className)}
        {...props}
    />
)

/** Nút gửi: icon + aria-label. */
const SendButton = ({ className, ...props }: ComponentProps<typeof Button>): React.JSX.Element => (
    <Button
        variant="primary"
        size="icon"
        aria-label={CHAT_MESSAGES.send}
        className={cn('mb-0.5 shrink-0', className)}
        {...props}
    >
        <Send className="size-4" aria-hidden />
    </Button>
)

/** Nút dừng: icon vuông, tông phá hủy nhẹ. */
const StopButton = ({ className, ...props }: ComponentProps<typeof Button>): React.JSX.Element => (
    <Button
        variant="destructive-soft"
        size="icon"
        aria-label={CHAT_MESSAGES.stop}
        className={cn('mb-0.5 shrink-0', className)}
        {...props}
    >
        <Square className="size-4" aria-hidden />
    </Button>
)

// ─────────────────────────── Component ───────────────────────────

/**
 * ChatComposer
 *
 * Chức năng chính: ô soạn tin nhắn với nút Gửi/Dừng và các trạng thái khóa.
 *
 * Tính năng:
 * - Enter gửi, Shift+Enter xuống dòng, IME-safe.
 * - Tự giãn tối đa 8 dòng; không tự cắt văn bản, báo lỗi khi quá giới hạn.
 * - Khi đang stream, nút Dừng thay nút Gửi; draft vẫn giữ được nhập tiếp.
 * - Khóa khi thiếu API Key, kho chỉ đọc hoặc lần ghi gần nhất thất bại, kèm lý do.
 *
 * Cách dùng:
 * @example
 * ```tsx
 * <ChatComposer sessionId={id} draft={draft} onDraftChange={setDraft} onSend={submit} onStop={stop} ... />
 * ```
 */
export function ChatComposer({
    sessionId,
    draft,
    onDraftChange,
    onSend,
    onStop,
    isStreaming,
    isSubmitting,
    isAborting,
    disabled,
    disabledReason
}: ComposerProps): React.JSX.Element {
    const textareaRef = useRef<HTMLTextAreaElement>(null)
    const composer = useComposer({
        sessionId,
        textareaRef,
        draft,
        onSend,
        onStop,
        isStreaming,
        isSubmitting,
        disabled,
        disabledReason
    })

    const showCounter = composer.length >= MAX_CHAT_MESSAGE_LENGTH * 0.8 || composer.isTooLong
    const hasAttachments = useChatStore(
        (state) => (state.attachmentsBySession[sessionId]?.length ?? 0) > 0
    )

    return (
        <Region>
            <Inner>
                <AttachmentArea sessionId={sessionId} />
                <Field
                    onSubmit={(event) => {
                        event.preventDefault()
                        void composer.handleSend()
                    }}
                >
                    <Textarea
                        ref={textareaRef}
                        value={draft}
                        onChange={(event) => onDraftChange(event.target.value)}
                        onKeyDown={composer.handleKeyDown}
                        placeholder={CHAT_MESSAGES.inputPlaceholder}
                        aria-label={CHAT_MESSAGES.inputLabel}
                        aria-invalid={composer.error !== null || undefined}
                        disabled={disabled}
                        autoComplete="off"
                        spellCheck={false}
                        data-composer-input=""
                    />

                    {isStreaming ? (
                        <StopButton
                            onClick={() => void composer.handleStop()}
                            disabled={isAborting}
                            title={`${CHAT_MESSAGES.stop} (${formatShortcut(APP_COMMAND_SHORTCUTS['chat.stop'])})`}
                        />
                    ) : (
                        <SendButton
                            type="submit"
                            disabled={!composer.canSend}
                            aria-busy={isSubmitting || undefined}
                            title={`${CHAT_MESSAGES.send} (Enter)`}
                        />
                    )}
                </Field>

                <Footer>
                    {composer.error ? (
                        <ErrorText>{composer.error}</ErrorText>
                    ) : (
                        <Hint>
                            {isSubmitting && hasAttachments
                                ? ATTACHMENT_MESSAGES.consentPending
                                : composer.hint}
                        </Hint>
                    )}
                    {showCounter ? (
                        <Counter className={cn(composer.isTooLong && 'text-error')}>
                            {CHAT_MESSAGES.lengthCounter(composer.length, MAX_CHAT_MESSAGE_LENGTH)}
                        </Counter>
                    ) : null}
                </Footer>
            </Inner>
        </Region>
    )
}
