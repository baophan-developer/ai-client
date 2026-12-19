import type { ComponentProps } from 'react'
import { File, PanelRightClose, Paperclip, RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui'
import { ATTACHMENT_MESSAGES } from '@/shared/constants/attachments.constants'
import { cn } from '@/shared/utils/cn'
import { useAttachmentActions } from '@/features/chat/hooks/useAttachmentActions'
import { useCodePanel } from '../hooks/useCodePanel'
import { useWorkspaceStore } from '../store/workspace.store'
import { WORKSPACE_MESSAGES } from '../workspace.constants'
import { FileTabs } from './FileTabs'
import { FileViewer } from './FileViewer'

interface CodePanelProps {
    /** Ẩn code panel (nếu layout cho phép). */
    onCollapse?: () => void
    /** Class bổ sung. */
    className?: string
}

// ─────────────────────────── Styled parts ───────────────────────────

/** Panel code bên phải. */
const Panel = ({ className, ...props }: ComponentProps<'section'>): React.JSX.Element => (
    <section
        aria-label={WORKSPACE_MESSAGES.codePanelTitle}
        className={cn(
            'flex min-h-0 h-full min-w-0 flex-col border-l border-outline-variant bg-surface-container-lowest',
            className
        )}
        {...props}
    />
)

/** Hàng đầu panel: tab + nút ẩn. */
const Header = ({ className, ...props }: ComponentProps<'div'>): React.JSX.Element => (
    <div
        className={cn(
            'flex h-11 shrink-0 items-center gap-1 border-b border-outline-variant bg-surface-container-lowest',
            className
        )}
        {...props}
    />
)

/** Nút icon trong header. */
const IconButton = (props: ComponentProps<typeof Button>): React.JSX.Element => (
    <Button variant="ghost" size="icon-sm" {...props} />
)

/** Vùng nội dung chính của panel. */
const Body = ({ className, ...props }: ComponentProps<'div'>): React.JSX.Element => (
    <div className={cn('flex min-h-0 flex-1 flex-col', className)} {...props} />
)

/** Banner trạng thái file. */
const Banner = ({
    tone = 'warning',
    className,
    ...props
}: ComponentProps<'div'> & { tone?: 'warning' | 'error' | 'muted' }): React.JSX.Element => (
    <div
        className={cn(
            'flex shrink-0 items-center justify-between gap-2 border-b border-outline-variant px-3 py-1.5 text-label-sm',
            tone === 'error'
                ? 'bg-error-container text-on-error-container'
                : tone === 'warning'
                  ? 'bg-warning/10 text-on-surface'
                  : 'bg-surface-container text-on-surface-variant',
            className
        )}
        {...props}
    />
)

/** Nội dung banner. */
const BannerText = (props: ComponentProps<'span'>): React.JSX.Element => (
    <span className="min-w-0 truncate" {...props} />
)

/** Khung trạng thái giữa panel (rỗng/lỗi/đang tải). */
const Placeholder = ({ className, ...props }: ComponentProps<'div'>): React.JSX.Element => (
    <div
        className={cn(
            'flex min-h-0 flex-1 flex-col items-center justify-center gap-2 p-6 text-center',
            className
        )}
        {...props}
    />
)

/** Icon placeholder. */
const PlaceholderIcon = ({ tone = 'muted' }: { tone?: 'muted' | 'error' }): React.JSX.Element => (
    <File
        className={cn('size-7', tone === 'error' ? 'text-error' : 'text-on-surface-variant')}
        aria-hidden
    />
)

/** Tiêu đề placeholder. */
const PlaceholderTitle = (props: ComponentProps<'p'>): React.JSX.Element => (
    <p className="text-title-md text-on-surface" {...props} />
)

/** Mô tả placeholder. */
const PlaceholderDescription = (props: ComponentProps<'p'>): React.JSX.Element => (
    <p className="max-w-64 text-body-md text-on-surface-variant" {...props} />
)

// ─────────────────────────── Component ───────────────────────────

/**
 * CodePanel
 *
 * Chức năng chính: panel xem tệp chỉ đọc — thanh tab, banner trạng thái, viewer text/binary/không
 * hỗ trợ mã hóa và các trạng thái rỗng/tải/lỗi.
 *
 * Cách dùng:
 * @example
 * ```tsx
 * <CodePanel onCollapse={hidePanel} />
 * ```
 */
export function CodePanel({ onCollapse, className }: CodePanelProps): React.JSX.Element {
    const { activeTab, reloadTab } = useCodePanel()
    const content = activeTab?.content ?? null
    const attachmentActions = useAttachmentActions()
    const lineSelection = useWorkspaceStore((state) =>
        activeTab ? (state.lineSelectionByPath[activeTab.path] ?? null) : null
    )

    const textReady = activeTab?.status === 'ready' && content?.kind === 'text'
    const fileDisabledReason = !activeTab
        ? ATTACHMENT_MESSAGES.fileNotReadyForAttach
        : !textReady
          ? activeTab.status === 'loading'
              ? ATTACHMENT_MESSAGES.fileNotReadyForAttach
              : ATTACHMENT_MESSAGES.binaryCannotAttach
          : attachmentActions.disabledReason
    const rangeDisabledReason =
        fileDisabledReason ?? (!lineSelection ? ATTACHMENT_MESSAGES.noLineSelection : null)

    return (
        <Panel className={className}>
            <Header>
                <FileTabs />
                <Button
                    variant="ghost"
                    size="sm"
                    className="shrink-0"
                    disabled={fileDisabledReason !== null || !activeTab}
                    title={fileDisabledReason ?? ATTACHMENT_MESSAGES.attachFile}
                    onClick={() => {
                        if (activeTab) void attachmentActions.attach(activeTab.path, null)
                    }}
                >
                    <Paperclip className="size-3.5" aria-hidden />
                    {ATTACHMENT_MESSAGES.attachFile}
                </Button>
                <Button
                    variant="ghost"
                    size="sm"
                    className="shrink-0"
                    disabled={rangeDisabledReason !== null || !activeTab || lineSelection === null}
                    title={rangeDisabledReason ?? ATTACHMENT_MESSAGES.attachSelectedLines}
                    onClick={() => {
                        if (activeTab && lineSelection) {
                            void attachmentActions.attach(activeTab.path, {
                                startLine: lineSelection.startLine,
                                endLine: lineSelection.endLine
                            })
                        }
                    }}
                >
                    <Paperclip className="size-3.5" aria-hidden />
                    {ATTACHMENT_MESSAGES.attachSelectedLines}
                </Button>
                {onCollapse ? (
                    <IconButton
                        className="mr-1 cursor-pointer"
                        aria-label={WORKSPACE_MESSAGES.hideCodePanel}
                        title={WORKSPACE_MESSAGES.hideCodePanel}
                        onClick={onCollapse}
                    >
                        <PanelRightClose className="size-4" aria-hidden />
                    </IconButton>
                ) : null}
            </Header>

            <Body>
                {!activeTab ? (
                    <Placeholder>
                        <PlaceholderIcon />
                        <PlaceholderTitle>{WORKSPACE_MESSAGES.noFileOpen}</PlaceholderTitle>
                    </Placeholder>
                ) : (
                    <>
                        {activeTab.stale === 'deleted' ? (
                            <Banner tone="error" role="alert">
                                <BannerText>{WORKSPACE_MESSAGES.deletedBanner}</BannerText>
                            </Banner>
                        ) : null}
                        {activeTab.stale === 'changed' ? (
                            <Banner tone="warning">
                                <BannerText>{WORKSPACE_MESSAGES.changedBanner}</BannerText>
                                <Button
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => reloadTab(activeTab.path)}
                                >
                                    <RefreshCw className="size-3.5" aria-hidden />
                                    {WORKSPACE_MESSAGES.reload}
                                </Button>
                            </Banner>
                        ) : null}
                        {content?.kind === 'text' && content.truncated ? (
                            <Banner tone="muted">
                                <BannerText>{WORKSPACE_MESSAGES.partialBanner}</BannerText>
                            </Banner>
                        ) : null}
                        {activeTab.status === 'error' && activeTab.error ? (
                            <Banner tone="error" role="alert">
                                <BannerText>{activeTab.error.message}</BannerText>
                                <Button
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => reloadTab(activeTab.path)}
                                >
                                    <RefreshCw className="size-3.5" aria-hidden />
                                    {WORKSPACE_MESSAGES.retry}
                                </Button>
                            </Banner>
                        ) : null}

                        {activeTab.status === 'loading' && !content ? (
                            <Placeholder>
                                <PlaceholderIcon />
                                <PlaceholderTitle>
                                    {WORKSPACE_MESSAGES.loadingFile}
                                </PlaceholderTitle>
                            </Placeholder>
                        ) : !content ? (
                            <Placeholder>
                                <PlaceholderIcon
                                    tone={activeTab.status === 'error' ? 'error' : 'muted'}
                                />
                                <PlaceholderTitle>
                                    {activeTab.status === 'error'
                                        ? (activeTab.error?.message ??
                                          WORKSPACE_MESSAGES.fileLoadErrorTitle)
                                        : WORKSPACE_MESSAGES.noFileOpen}
                                </PlaceholderTitle>
                            </Placeholder>
                        ) : content.kind === 'binary' ? (
                            <Placeholder>
                                <PlaceholderIcon />
                                <PlaceholderTitle>
                                    {WORKSPACE_MESSAGES.binaryTitle}
                                </PlaceholderTitle>
                                <PlaceholderDescription>
                                    {WORKSPACE_MESSAGES.binaryDescription}
                                </PlaceholderDescription>
                            </Placeholder>
                        ) : content.kind === 'unsupported-encoding' ? (
                            <Placeholder>
                                <PlaceholderIcon />
                                <PlaceholderTitle>
                                    {WORKSPACE_MESSAGES.unsupportedEncodingTitle}
                                </PlaceholderTitle>
                                <PlaceholderDescription>
                                    {WORKSPACE_MESSAGES.unsupportedEncodingDescription}
                                </PlaceholderDescription>
                            </Placeholder>
                        ) : (
                            <FileViewer tab={activeTab} />
                        )}
                    </>
                )}
            </Body>
        </Panel>
    )
}
