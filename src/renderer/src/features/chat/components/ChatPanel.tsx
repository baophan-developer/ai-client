import { useCallback, type ComponentProps } from 'react'
import { Bot, KeyRound, MessageSquare, ShieldAlert, TriangleAlert } from 'lucide-react'
import { toast } from 'sonner'
import { useCredentialStatus } from '@/features/settings'
import { useActiveSession, useSessionStore } from '@/features/sessions'
import { useStorageStatus } from '@/features/storage'
import { cn } from '@/shared/utils/cn'
import { CHAT_MESSAGES } from '../chat.constants'
import { ChatComposer } from './ChatComposer'
import { ChatLoadingSkeleton } from './ChatLoadingSkeleton'
import { ChatPanelState } from './ChatPanelState'
import { MessageList } from './MessageList'
import { useChat, useChatBootstrap, useChatSession } from '../hooks/useChat'
import { useChatStore } from '../store/chat.store'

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

/** Tiêu đề phiên trò chuyện hiện tại; tooltip chứa tiêu đề đầy đủ. */
const Title = ({ className, ...props }: ComponentProps<'h1'>): React.JSX.Element => (
    <h1 className={cn('truncate text-title-md text-on-surface', className)} {...props} />
)

/** Nhãn trạng thái của session, tông trung tính. */
const StatusPill = ({ className, ...props }: ComponentProps<'span'>): React.JSX.Element => (
    <span
        className={cn(
            'inline-flex shrink-0 items-center gap-1.5 rounded-full bg-surface-container px-2.5 py-1 text-label-sm text-on-surface-variant',
            className
        )}
        {...props}
    />
)

/** Chấm mint nhấp nháy khi AI đang trả lời (animation chỉ cho trạng thái đang chạy). */
const LiveDot = ({ className, ...props }: ComponentProps<'span'>): React.JSX.Element => (
    <span
        className={cn('size-1.5 rounded-full bg-secondary motion-safe:animate-pulse', className)}
        aria-hidden
        {...props}
    />
)

// ─────────────────────────── Component ───────────────────────────

/**
 * ChatPanel
 *
 * Chức năng chính: panel trò chuyện của Workspace — tiêu đề session, danh sách tin nhắn và composer.
 *
 * Tính năng:
 * - Chọn session đang mở từ F5; tải tin nhắn và đồng bộ luồng đang chạy với Main.
 * - Trạng thái rõ ràng: chưa có session, đang tải, lỗi (thử lại), thiếu API Key, thiếu kho mã hóa,
 *   session rỗng, kho chỉ đọc/ghi lỗi; composer bị khóa kèm lý do khi không thể gửi.
 * - Gửi/Dừng/Thử lại; lỗi thao tác được báo bằng toast, lỗi của câu trả lời nằm trong banner.
 *
 * Cách dùng:
 * @example
 * ```tsx
 * <ChatPanel />
 * ```
 */
export function ChatPanel(): React.JSX.Element {
    const activeSession = useActiveSession()
    const activeSessionId = activeSession?.id ?? null
    const reloadSessions = useSessionStore((state) => state.load)

    const chat = useChat(activeSessionId)
    const retryChat = useChatStore((state) => state.retry)
    const { status: credentialStatus, isLoading: isCredentialLoading } = useCredentialStatus()
    const { status: storageStatus } = useStorageStatus()

    useChatBootstrap()
    useChatSession(activeSessionId)

    const loadError = chat.error
    const historyTruncatedByMessage = useChatStore((state) => state.historyTruncatedByMessage)

    const readOnly = storageStatus?.readOnly === true
    const writeUnhealthy = storageStatus?.writeHealthy === false
    const noKey = credentialStatus !== null && credentialStatus.configured === false
    const noSecureStorage = credentialStatus?.secureStorageAvailable === false

    const disabledReason = noKey
        ? CHAT_MESSAGES.noKeyDescription
        : noSecureStorage
          ? CHAT_MESSAGES.secureStorageDescription
          : readOnly
            ? CHAT_MESSAGES.readOnlyNote
            : writeUnhealthy
              ? CHAT_MESSAGES.writeFailingNote
              : null

    const disabled = noKey || noSecureStorage || readOnly || writeUnhealthy

    const handleRetry = useCallback((): void => {
        if (!activeSessionId) return
        void retryChat(activeSessionId).then((result) => {
            if (!result.ok) toast.error(result.error.message)
        })
    }, [activeSessionId, retryChat])

    const handleReload = useCallback((): void => {
        if (!activeSessionId) return
        void useChatStore.getState().loadSession(activeSessionId)
        void reloadSessions()
    }, [activeSessionId, reloadSessions])

    /** Chọn nội dung vùng tin nhắn theo trạng thái hiện tại. */
    function renderBody(): React.JSX.Element {
        if (!activeSessionId) {
            return (
                <ChatPanelState
                    icon={MessageSquare}
                    title={CHAT_MESSAGES.noSessionTitle}
                    description={CHAT_MESSAGES.noSessionDescription}
                />
            )
        }

        if (chat.status === 'loading' || chat.status === 'idle') {
            return <ChatLoadingSkeleton />
        }

        if (chat.status === 'error') {
            return (
                <ChatPanelState
                    icon={TriangleAlert}
                    tone="error"
                    title={CHAT_MESSAGES.loadErrorTitle}
                    description={loadError?.message ?? CHAT_MESSAGES.loadErrorTitle}
                    action={{ label: CHAT_MESSAGES.retryLoad, onClick: handleReload }}
                />
            )
        }

        if (chat.messages.length === 0 && !chat.isStreaming) {
            // Khi chưa có tin nhắn nào, trạng thái chặn (thiếu key/kho mã hóa) quan trọng hơn
            // trạng thái rỗng thông thường. Khi đã có lịch sử, vẫn hiển thị lịch sử để đọc.
            if (noSecureStorage) {
                return (
                    <ChatPanelState
                        icon={ShieldAlert}
                        tone="warning"
                        title={CHAT_MESSAGES.secureStorageTitle}
                        description={CHAT_MESSAGES.secureStorageDescription}
                        link={{ label: CHAT_MESSAGES.openSettings, to: '/settings' }}
                    />
                )
            }

            if (noKey) {
                return (
                    <ChatPanelState
                        icon={KeyRound}
                        title={CHAT_MESSAGES.noKeyTitle}
                        description={CHAT_MESSAGES.noKeyDescription}
                        link={{ label: CHAT_MESSAGES.openSettings, to: '/settings' }}
                    />
                )
            }

            return (
                <ChatPanelState
                    icon={Bot}
                    title={CHAT_MESSAGES.emptyTitle}
                    description={CHAT_MESSAGES.emptyDescription}
                />
            )
        }

        return (
            <MessageList
                sessionId={activeSessionId}
                messages={chat.messages}
                isStreaming={chat.isStreaming}
                retryDisabled={disabled || chat.isStreaming || chat.isSubmitting || chat.isAborting}
                historyTruncatedByMessage={historyTruncatedByMessage}
                onRetry={handleRetry}
            />
        )
    }

    const title = activeSession?.title ?? CHAT_MESSAGES.noSessionTitle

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
                    {chat.isStreaming ? <LiveDot /> : null}
                    {chat.isStreaming ? CHAT_MESSAGES.statusStreaming : CHAT_MESSAGES.statusReady}
                </StatusPill>
            </TitleBar>

            {renderBody()}

            {activeSessionId ? (
                <ChatComposer
                    sessionId={activeSessionId}
                    draft={chat.draft}
                    onDraftChange={chat.setDraft}
                    onSend={chat.submit}
                    onStop={chat.stop}
                    isStreaming={chat.isStreaming}
                    isSubmitting={chat.isSubmitting}
                    isAborting={chat.isAborting}
                    disabled={disabled || isCredentialLoading}
                    disabledReason={disabledReason}
                />
            ) : null}
        </Panel>
    )
}
