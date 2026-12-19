import { useEffect, useMemo, useRef, useState, type ComponentProps } from 'react'
import { Check, Copy } from 'lucide-react'
import { Button } from '@/components/ui'
import type { HighlightedToken } from '@/shared/services/highlighter.service'
import { cn } from '@/shared/utils/cn'
import { useFileViewer } from '../hooks/useFileViewer'
import type { WorkspaceTab } from '../types/workspace.types'
import { WORKSPACE_MESSAGES, WORKSPACE_VIEW } from '../workspace.constants'

interface FileViewerProps {
    /** Tab đang mở (nội dung đã là text). */
    tab: WorkspaceTab
    /** Class bổ sung. */
    className?: string
}

// ─────────────────────────── Styled parts ───────────────────────────

/** Khung viewer: toolbar copy + vùng nội dung cuộn. */
const Viewer = ({ className, ...props }: ComponentProps<'div'>): React.JSX.Element => (
    <div className={cn('flex min-h-0 flex-1 flex-col', className)} {...props} />
)

/** Toolbar trên vùng mã. */
const Toolbar = ({ className, ...props }: ComponentProps<'div'>): React.JSX.Element => (
    <div
        className={cn(
            'flex h-9 shrink-0 items-center justify-end gap-2 border-b border-outline-variant px-2',
            className
        )}
        {...props}
    />
)

/** Phản hồi sao chép. */
const CopyFeedback = ({
    failed,
    ...props
}: ComponentProps<'span'> & { failed: boolean }): React.JSX.Element => (
    <span className={cn('text-label-sm', failed ? 'text-error' : 'text-secondary')} {...props} />
)

/** Vùng cuộn; focus được để cuộn bằng bàn phím. */
const ScrollArea = ({ className, ...props }: ComponentProps<'div'>): React.JSX.Element => (
    <div
        className={cn(
            'min-h-0 flex-1 overflow-auto bg-surface-container-lowest font-mono text-mono-md text-on-surface focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
            className
        )}
        tabIndex={0}
        {...props}
    />
)

/** Khung dòng đã cắt theo cửa sổ. */
const Rows = ({ className, ...props }: ComponentProps<'div'>): React.JSX.Element => (
    <div className={cn('min-w-max', className)} {...props} />
)

/** Một dòng mã. */
const Line = ({ className, ...props }: ComponentProps<'div'>): React.JSX.Element => (
    <div
        className={cn(
            'flex min-w-max items-start leading-5 hover:bg-surface-container-low',
            className
        )}
        style={{ height: WORKSPACE_VIEW.viewerRowHeight }}
        {...props}
    />
)

/** Cột số dòng; không chọn/copy được. */
const Gutter = ({ className, ...props }: ComponentProps<'span'>): React.JSX.Element => (
    <span
        aria-hidden="true"
        className={cn(
            'sticky left-0 z-10 w-14 shrink-0 select-none border-r border-outline-variant bg-surface-container-lowest pr-3 text-right text-mono-sm text-on-surface-variant tabular-nums',
            className
        )}
        {...props}
    />
)

/** Nội dung một dòng; không xuống dòng, cuộn ngang. */
const CodeLine = ({ className, ...props }: ComponentProps<'span'>): React.JSX.Element => (
    <span className={cn('whitespace-pre pl-3 pr-4', className)} {...props} />
)

/** Marker dòng quá dài (không nằm trong nội dung copy). */
const LongLineMarker = (props: ComponentProps<'span'>): React.JSX.Element => (
    <span
        className="ml-2 rounded-control bg-surface-container px-1.5 py-0.5 text-label-sm text-on-surface-variant"
        {...props}
    >
        {WORKSPACE_MESSAGES.longLine}
    </span>
)

/** Một token highlight; React tự escape nội dung. */
const Token = ({ token }: { token: HighlightedToken }): React.JSX.Element => (
    <span
        className={cn(
            token.italic && 'italic',
            token.bold && 'font-semibold',
            token.underline && 'underline'
        )}
        style={token.color ? { color: token.color } : undefined}
    >
        {token.content}
    </span>
)

// ─────────────────────────── Component ───────────────────────────

/**
 * FileViewer
 *
 * Chức năng chính: hiển thị nội dung text chỉ đọc với số dòng, highlight lười và nút sao chép.
 *
 * Tính năng:
 * - Không render HTML; nội dung là text node/token React.
 * - File > 1.500 dòng dùng cửa sổ dòng cố định; nút copy vẫn chép toàn bộ text đang có.
 * - Dòng quá dài bị cắt hiển thị kèm marker và không highlight.
 * - Gutter `aria-hidden`, không selectable.
 *
 * Cách dùng:
 * @example
 * ```tsx
 * <FileViewer tab={activeTab} />
 * ```
 */
export function FileViewer({ tab, className }: FileViewerProps): React.JSX.Element {
    const { lines, highlighted, virtualized, copyStatus, copy, rawText } = useFileViewer(tab)
    const scrollRef = useRef<HTMLDivElement>(null)
    const [scrollTop, setScrollTop] = useState(0)
    const [viewportHeight, setViewportHeight] = useState(600)

    useEffect(() => {
        const element = scrollRef.current
        if (!element) return
        const update = (): void => {
            setViewportHeight(element.clientHeight > 0 ? element.clientHeight : 600)
        }
        update()
        if (typeof ResizeObserver !== 'function') return
        const observer = new ResizeObserver(update)
        observer.observe(element)
        return () => observer.disconnect()
    }, [])

    const start = virtualized
        ? Math.max(
              0,
              Math.floor(scrollTop / WORKSPACE_VIEW.viewerRowHeight) -
                  WORKSPACE_VIEW.viewerOverscanRows
          )
        : 0
    const end = virtualized
        ? Math.min(
              lines.length,
              Math.ceil((scrollTop + viewportHeight) / WORKSPACE_VIEW.viewerRowHeight) +
                  WORKSPACE_VIEW.viewerOverscanRows
          )
        : lines.length
    const visibleLines = useMemo(() => lines.slice(start, end), [lines, start, end])
    const lineDigits = Math.max(1, String(lines.length).length)

    const feedback =
        copyStatus === 'copied'
            ? WORKSPACE_MESSAGES.copied
            : copyStatus === 'failed'
              ? WORKSPACE_MESSAGES.copyFailed
              : ''

    return (
        <Viewer className={className}>
            <Toolbar>
                <CopyFeedback failed={copyStatus === 'failed'} aria-live="polite">
                    {feedback}
                </CopyFeedback>
                <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                        void copy(rawText)
                    }}
                >
                    {copyStatus === 'copied' ? (
                        <Check className="size-4" aria-hidden />
                    ) : (
                        <Copy className="size-4" aria-hidden />
                    )}
                    {WORKSPACE_MESSAGES.copyContent}
                </Button>
            </Toolbar>
            <ScrollArea
                ref={scrollRef}
                aria-label={WORKSPACE_MESSAGES.viewerAriaLabel}
                onScroll={(event) => {
                    if (virtualized) setScrollTop(event.currentTarget.scrollTop)
                }}
            >
                <Rows
                    style={{
                        paddingTop: virtualized
                            ? start * WORKSPACE_VIEW.viewerRowHeight
                            : undefined,
                        paddingBottom: virtualized
                            ? (lines.length - end) * WORKSPACE_VIEW.viewerRowHeight
                            : undefined
                    }}
                >
                    {visibleLines.map((line, index) => {
                        const lineNumber = start + index + 1
                        const tokens =
                            highlighted && !line.long ? highlighted[lineNumber - 1] : undefined
                        return (
                            <Line key={lineNumber} data-line-row="">
                                <Gutter style={{ width: `${lineDigits + 2}ch` }}>
                                    {lineNumber}
                                </Gutter>
                                <CodeLine>
                                    {tokens
                                        ? tokens.map((token, tokenIndex) => (
                                              <Token key={tokenIndex} token={token} />
                                          ))
                                        : line.text}
                                    {line.long ? <LongLineMarker /> : null}
                                </CodeLine>
                            </Line>
                        )
                    })}
                </Rows>
            </ScrollArea>
        </Viewer>
    )
}
