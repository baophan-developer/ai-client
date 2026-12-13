import type { ComponentProps, ReactNode } from 'react'
import { Bot, KeyRound, ShieldAlert } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useCredentialStatus } from '@/features/settings'
import { useActiveSession } from '@/features/sessions'
import type { CredentialStatus } from '@/shared/types/credential'
import { cn } from '@/shared/utils/cn'
import { CHAT_PANEL_MESSAGES } from './layout.constants'

// ─────────────────────────── Styled parts ───────────────────────────

/** Panel chat chiếm toàn bộ cột main và chia ba vùng: title bar, messages, composer. */
const Panel = ({ className, ...props }: ComponentProps<'section'>): React.JSX.Element => (
    <section className={cn('flex min-h-0 flex-1 flex-col bg-background', className)} {...props} />
)

/** Thanh tiêu đề trên cùng của panel. */
const TitleBar = ({ className, ...props }: ComponentProps<'div'>): React.JSX.Element => (
    <div
        className={cn(
            'flex h-14 shrink-0 items-center justify-between gap-3 border-b border-outline-variant bg-surface-container-lowest px-4',
            className
        )}
        {...props}
    />
)

/** Cụm icon + tiêu đề bên trái title bar. */
const TitleGroup = ({ className, ...props }: ComponentProps<'div'>): React.JSX.Element => (
    <div className={cn('flex min-w-0 items-center gap-2', className)} {...props} />
)

/** Tiêu đề phiên trò chuyện hiện tại. */
const Title = ({ className, ...props }: ComponentProps<'h1'>): React.JSX.Element => (
    <h1 className={cn('truncate text-title-md text-on-surface', className)} {...props} />
)

/** Nhãn trạng thái session, tông trung tính. */
const StatusPill = ({ className, ...props }: ComponentProps<'span'>): React.JSX.Element => (
    <span
        className={cn(
            'hidden shrink-0 rounded-full bg-surface-container px-2.5 py-1 text-label-sm text-on-surface-variant sm:inline',
            className
        )}
        {...props}
    />
)

/** Vùng tin nhắn, tự cuộn và co giãn. */
const MessageRegion = ({ className, ...props }: ComponentProps<'div'>): React.JSX.Element => (
    <div
        className={cn(
            'flex min-h-0 flex-1 items-center justify-center overflow-y-auto p-6',
            className
        )}
        {...props}
    />
)

/** Card trạng thái rỗng / nhắc cấu hình key. */
const EmptyCard = ({ className, ...props }: ComponentProps<'div'>): React.JSX.Element => (
    <div
        className={cn(
            'flex w-full max-w-md flex-col items-center gap-3 rounded-card border border-outline-variant bg-surface-container-lowest p-6 text-center',
            className
        )}
        {...props}
    />
)

/** Ô icon tròn của trạng thái rỗng. */
const EmptyIcon = ({
    tone = 'neutral',
    children,
    className,
    ...props
}: ComponentProps<'span'> & { tone?: 'neutral' | 'warning' }): React.JSX.Element => (
    <span
        className={cn(
            'flex size-11 items-center justify-center rounded-full',
            tone === 'warning'
                ? 'bg-error-container text-on-error-container'
                : 'bg-secondary-container text-on-secondary-container',
            className
        )}
        aria-hidden
        {...props}
    >
        {children}
    </span>
)

/** Tiêu đề của card trạng thái rỗng. */
const EmptyTitle = ({ className, ...props }: ComponentProps<'p'>): React.JSX.Element => (
    <p className={cn('text-title-md text-on-surface', className)} {...props} />
)

/** Mô tả của card trạng thái rỗng. */
const EmptyDescription = ({ className, ...props }: ComponentProps<'p'>): React.JSX.Element => (
    <p className={cn('text-body-md text-on-surface-variant', className)} {...props} />
)

/** Liên kết dẫn sang Cài đặt, mang hình thức của nút primary. */
const PrimaryLink = ({ className, ...props }: ComponentProps<typeof Link>): React.JSX.Element => (
    <Link
        className={cn(
            'inline-flex h-10 items-center justify-center rounded-control bg-primary px-4',
            'text-label-lg text-on-primary transition-colors duration-100 ease-out',
            'hover:bg-primary-container hover:text-on-primary-container',
            'focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background focus-visible:outline-none',
            className
        )}
        {...props}
    />
)

/** Vùng composer ở chân panel, giữ chỗ cho F3/F6. */
const ComposerRegion = ({ className, ...props }: ComponentProps<'div'>): React.JSX.Element => (
    <div
        id="chat-composer-slot"
        data-slot="composer"
        className={cn(
            'shrink-0 border-t border-outline-variant bg-surface-container-lowest p-4',
            className
        )}
        {...props}
    />
)

/** Khung composer trung tính: chưa phải control thật nên không render input/nút giả. */
const ComposerPlaceholder = ({ className, ...props }: ComponentProps<'div'>): React.JSX.Element => (
    <div
        className={cn(
            'flex min-h-24 flex-col justify-between gap-3 rounded-card border border-dashed border-outline-variant bg-surface-container-low p-4',
            className
        )}
        {...props}
    />
)

/** Tiêu đề nhỏ của vùng composer giữ chỗ. */
const ComposerTitle = ({ className, ...props }: ComponentProps<'p'>): React.JSX.Element => (
    <p className={cn('text-label-lg text-on-surface-variant', className)} {...props} />
)

/** Gợi ý phím tắt của composer sẽ dùng ở F6. */
const ComposerHint = ({ className, ...props }: ComponentProps<'p'>): React.JSX.Element => (
    <p className={cn('text-label-sm text-on-surface-variant', className)} {...props} />
)

/** Mô tả ngắn trong vùng composer giữ chỗ. */
const ComposerDescription = ({ className, ...props }: ComponentProps<'p'>): React.JSX.Element => (
    <p className={cn('text-body-md text-on-surface-variant', className)} {...props} />
)

// ─────────────────────────── Logic trình bày ───────────────────────────

/** Chọn nội dung vùng tin nhắn theo trạng thái credential. */
function resolveEmptyContent(status: CredentialStatus | null, isLoading: boolean): ReactNode {
    if (isLoading) {
        return (
            <EmptyCard>
                <EmptyIcon>
                    <Bot className="size-5" aria-hidden />
                </EmptyIcon>
                <EmptyDescription>{CHAT_PANEL_MESSAGES.checkingKey}</EmptyDescription>
            </EmptyCard>
        )
    }

    if (status?.secureStorageAvailable === false) {
        return (
            <EmptyCard>
                <EmptyIcon tone="warning">
                    <ShieldAlert className="size-5" aria-hidden />
                </EmptyIcon>
                <EmptyTitle>{CHAT_PANEL_MESSAGES.secureStorageTitle}</EmptyTitle>
                <EmptyDescription>{CHAT_PANEL_MESSAGES.secureStorageDescription}</EmptyDescription>
                <PrimaryLink to="/settings">{CHAT_PANEL_MESSAGES.noKeyAction}</PrimaryLink>
            </EmptyCard>
        )
    }

    if (status && !status.configured) {
        return (
            <EmptyCard>
                <EmptyIcon>
                    <KeyRound className="size-5" aria-hidden />
                </EmptyIcon>
                <EmptyTitle>{CHAT_PANEL_MESSAGES.noKeyTitle}</EmptyTitle>
                <EmptyDescription>{CHAT_PANEL_MESSAGES.noKeyDescription}</EmptyDescription>
                <PrimaryLink to="/settings">{CHAT_PANEL_MESSAGES.noKeyAction}</PrimaryLink>
            </EmptyCard>
        )
    }

    return (
        <EmptyCard>
            <EmptyIcon>
                <Bot className="size-5" aria-hidden />
            </EmptyIcon>
            <EmptyTitle>{CHAT_PANEL_MESSAGES.emptyTitle}</EmptyTitle>
            <EmptyDescription>{CHAT_PANEL_MESSAGES.emptyDescription}</EmptyDescription>
        </EmptyCard>
    )
}

// ─────────────────────────── Component ───────────────────────────

/**
 * ChatPanelFrame
 *
 * Chức năng chính: khung panel trò chuyện của Workspace — title bar, vùng tin nhắn và composer.
 *
 * Tính năng:
 * - Trạng thái rỗng thông minh theo credential: chưa có key thì mời mở Cài đặt, thiếu kho mã hóa
 *   thì cảnh báo, đã có key thì hiện trạng thái trung tính.
 * - Thanh tiêu đề hiển thị tiêu đề của session đang mở (F5); chưa có session thì dùng tiêu đề
 *   trung tính.
 * - Composer chỉ là vùng giữ chỗ có ghi chú; KHÔNG render input/nút "Gửi" giả.
 *
 * Điểm mở rộng:
 * - F3/F6 thay `MessageRegion`/`ComposerPlaceholder` bằng danh sách tin nhắn và ô nhập thật.
 * - Vùng composer có `id="chat-composer-slot"` + `data-slot="composer"`; F6 đặt `[data-composer-input]`
 *   vào đây và có thể focus theo id này sau khi tạo session.
 *
 * Cách dùng:
 * @example
 * ```tsx
 * <ChatPanelFrame />
 * ```
 */
export function ChatPanelFrame(): React.JSX.Element {
    const { status, isLoading } = useCredentialStatus()
    const activeSession = useActiveSession()
    const title = activeSession?.title ?? CHAT_PANEL_MESSAGES.title

    return (
        <Panel aria-labelledby="chat-panel-title">
            <TitleBar>
                <TitleGroup>
                    <Bot className="size-4 shrink-0 text-secondary" aria-hidden />
                    <Title id="chat-panel-title" title={activeSession?.title}>
                        {title}
                    </Title>
                </TitleGroup>
                <StatusPill>
                    {activeSession
                        ? CHAT_PANEL_MESSAGES.activeStatus
                        : CHAT_PANEL_MESSAGES.noActiveStatus}
                </StatusPill>
            </TitleBar>

            <MessageRegion>{resolveEmptyContent(status, isLoading)}</MessageRegion>

            <ComposerRegion>
                {/* Slot F3/F6: ô nhập, nút Gửi/Dừng và hàng gợi ý sẽ render trong khung này. */}
                <ComposerPlaceholder>
                    <div>
                        <ComposerTitle>{CHAT_PANEL_MESSAGES.composerTitle}</ComposerTitle>
                        <ComposerDescription>
                            {CHAT_PANEL_MESSAGES.composerDescription}
                        </ComposerDescription>
                    </div>
                    <ComposerHint>{CHAT_PANEL_MESSAGES.composerHint}</ComposerHint>
                </ComposerPlaceholder>
            </ComposerRegion>
        </Panel>
    )
}
