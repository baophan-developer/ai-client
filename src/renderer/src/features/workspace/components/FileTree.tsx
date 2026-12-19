import { useEffect, useMemo, useRef, useState, type ComponentProps, type ReactNode } from 'react'
import {
    AlertTriangle,
    ChevronDown,
    ChevronRight,
    File,
    FileCode,
    FileJson,
    FileText,
    Folder,
    FolderOpen,
    Link2,
    Lock,
    Paperclip,
    RefreshCw
} from 'lucide-react'
import { ATTACHMENT_MESSAGES } from '@/shared/constants/attachments.constants'
import type { DirEntryKind } from '@/shared/types/workspace'
import { cn } from '@/shared/utils/cn'
import { useAttachmentActions } from '@/features/chat/hooks/useAttachmentActions'
import { useFileTree, type VisibleTreeRow } from '../hooks/useFileTree'
import { WORKSPACE_MESSAGES, WORKSPACE_VIEW } from '../workspace.constants'

interface FileTreeProps {
    /** Class bổ sung cho vùng cuộn. */
    className?: string
}

/** Chọn icon theo loại entry/tên file. */
function entryIcon(kind: DirEntryKind, name: string, expanded: boolean): ReactNode {
    if (kind === 'directory' || kind === 'link-directory') {
        return expanded ? (
            <FolderOpen className="size-4 shrink-0 text-on-surface-variant" aria-hidden />
        ) : (
            <Folder className="size-4 shrink-0 text-on-surface-variant" aria-hidden />
        )
    }
    if (kind === 'link-file') {
        return <Link2 className="size-4 shrink-0 text-on-surface-variant" aria-hidden />
    }
    if (kind !== 'file') {
        return <File className="size-4 shrink-0 text-on-surface-variant" aria-hidden />
    }

    const lower = name.toLowerCase()
    if (lower.endsWith('.json') || lower.endsWith('.jsonc')) {
        return <FileJson className="size-4 shrink-0 text-on-surface-variant" aria-hidden />
    }
    if (
        /\.(ts|tsx|js|jsx|mjs|cjs|py|rs|go|java|kt|c|h|cpp|cs|rb|php|sh|ps1|css|html|xml|svg|sql)$/.test(
            lower
        )
    ) {
        return <FileCode className="size-4 shrink-0 text-on-surface-variant" aria-hidden />
    }
    if (/\.(md|mdx|txt|log|ya?ml|csv)$/.test(lower)) {
        return <FileText className="size-4 shrink-0 text-on-surface-variant" aria-hidden />
    }
    return <File className="size-4 shrink-0 text-on-surface-variant" aria-hidden />
}

/** Tên hiển thị an toàn cho tooltip (giữ nguyên tên đã được Main làm sạch). */
function rowTitle(row: VisibleTreeRow): string {
    if (!row.accessible) {
        return row.kind.startsWith('link')
            ? WORKSPACE_MESSAGES.inaccessibleLink
            : WORKSPACE_MESSAGES.inaccessibleEntry
    }
    if (row.ignored) return `${row.name} · ${WORKSPACE_MESSAGES.ignoredEntry}`
    return row.name
}

// ─────────────────────────── Styled parts ───────────────────────────

/** Vùng cuộn của cây; cũng là `role="tree"`. */
const TreeContainer = ({ className, ...props }: ComponentProps<'div'>): React.JSX.Element => (
    <div
        role="tree"
        aria-label={WORKSPACE_MESSAGES.treeAriaLabel}
        className={cn(
            'min-h-0 flex-1 overflow-auto px-1 py-1 focus-visible:outline-none',
            className
        )}
        {...props}
    />
)

/** Khung chứa các dòng đã cắt theo cửa sổ cuộn. */
const Rows = ({ className, ...props }: ComponentProps<'div'>): React.JSX.Element => (
    <div className={cn('flex flex-col', className)} {...props} />
)

/** Một dòng treeitem. */
const Row = ({
    selected,
    ignored,
    inaccessible,
    note,
    className,
    ...props
}: ComponentProps<'div'> & {
    selected: boolean
    ignored: boolean
    inaccessible: boolean
    note: boolean
}): React.JSX.Element => (
    <div
        className={cn(
            'group flex h-7 shrink-0 items-center gap-1.5 rounded-control pr-2 text-body-md transition-colors duration-100 ease-out focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
            !note && 'cursor-pointer hover:bg-accent',
            selected && 'bg-accent text-on-surface',
            ignored && 'opacity-60',
            inaccessible && !note && 'cursor-not-allowed',
            className
        )}
        {...props}
    />
)

/** Mũi tên mở rộng của thư mục. */
const Chevron = ({
    expanded,
    className,
    ...props
}: ComponentProps<'span'> & { expanded: boolean }): React.JSX.Element => (
    <span className={cn('flex size-4 shrink-0 items-center justify-center', className)} {...props}>
        {expanded ? (
            <ChevronDown className="size-4 text-on-surface-variant" aria-hidden />
        ) : (
            <ChevronRight className="size-4 text-on-surface-variant" aria-hidden />
        )}
    </span>
)

/** Icon của entry. */
const EntryIcon = ({
    children,
    className
}: {
    children: ReactNode
    className?: string
}): React.JSX.Element => (
    <span className={cn('flex size-4 shrink-0 items-center justify-center', className)}>
        {children}
    </span>
)

/** Tên entry dạng văn bản thuần, cắt bằng ellipsis. */
const EntryName = ({ className, ...props }: ComponentProps<'span'>): React.JSX.Element => (
    <span className={cn('min-w-0 flex-1 truncate', className)} {...props} />
)

/** Dòng chú thích trạng thái thư mục. */
const NoteText = ({ className, ...props }: ComponentProps<'span'>): React.JSX.Element => (
    <span className={cn('truncate text-label-sm text-on-surface-variant', className)} {...props} />
)

/** Nút thử lại cho lỗi thư mục. */
const RetryButton = (props: ComponentProps<'button'>): React.JSX.Element => (
    <button
        type="button"
        className="ml-auto inline-flex shrink-0 items-center gap-1 rounded-control px-1.5 py-0.5 text-label-sm text-secondary hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        {...props}
    >
        <RefreshCw className="size-3" aria-hidden />
        {WORKSPACE_MESSAGES.retry}
    </button>
)

// ─────────────────────────── Component ───────────────────────────

/**
 * FileTree
 *
 * Chức năng chính: cây tệp ARIA chỉ đọc với lazy loading, bàn phím đầy đủ và cửa sổ dòng cho cây
 * lớn.
 *
 * Tính năng:
 * - role tree/treeitem, aria-level/expanded/selected/posinset/setsize, roving tabindex.
 * - Phím: Up/Down, Right/Left, Home/End, Enter/Space.
 * - Icon theo loại, trạng thái tải/lỗi/rỗng/cắt bớt, liên kết ngoài bị khóa.
 * - Tên và nội dung chỉ render dạng văn bản thuần.
 *
 * Cách dùng:
 * @example
 * ```tsx
 * <FileTree />
 * ```
 */
export function FileTree({ className }: FileTreeProps): React.JSX.Element {
    const scrollRef = useRef<HTMLDivElement>(null)
    const { rows, tree, currentPath, selectedPath, activateRow, handleKeyDown, retryDirectory } =
        useFileTree(scrollRef)
    const attachmentActions = useAttachmentActions()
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

    const virtualized = rows.length > WORKSPACE_VIEW.treeVirtualizeAfterRows
    const start = virtualized
        ? Math.max(
              0,
              Math.floor(scrollTop / WORKSPACE_VIEW.treeRowHeight) - WORKSPACE_VIEW.treeOverscanRows
          )
        : 0
    const end = virtualized
        ? Math.min(
              rows.length,
              Math.ceil((scrollTop + viewportHeight) / WORKSPACE_VIEW.treeRowHeight) +
                  WORKSPACE_VIEW.treeOverscanRows
          )
        : rows.length

    const visibleRows = useMemo(() => rows.slice(start, end), [rows, start, end])

    return (
        <TreeContainer
            ref={scrollRef}
            className={className}
            onKeyDown={handleKeyDown}
            onScroll={(event) => {
                if (virtualized) setScrollTop(event.currentTarget.scrollTop)
            }}
        >
            <Rows
                style={{
                    paddingTop: virtualized ? start * WORKSPACE_VIEW.treeRowHeight : undefined,
                    paddingBottom: virtualized
                        ? (rows.length - end) * WORKSPACE_VIEW.treeRowHeight
                        : undefined
                }}
            >
                {visibleRows.map((row) => {
                    if (row.note) {
                        return (
                            <div
                                key={row.path}
                                role="none"
                                className="flex h-7 items-center gap-1.5 pl-2"
                                style={{ height: WORKSPACE_VIEW.treeRowHeight }}
                            >
                                {row.note === 'error' ? (
                                    <>
                                        <AlertTriangle
                                            className="size-3.5 shrink-0 text-error"
                                            aria-hidden
                                        />
                                        <NoteText>{WORKSPACE_MESSAGES.loadErrorTitle}</NoteText>
                                        <RetryButton
                                            onClick={() => retryDirectory(row.parentPath)}
                                            aria-label={`${WORKSPACE_MESSAGES.retry} ${WORKSPACE_MESSAGES.explorerTitle}`}
                                        >
                                            {WORKSPACE_MESSAGES.retry}
                                        </RetryButton>
                                    </>
                                ) : (
                                    <NoteText
                                        className="pl-5"
                                        aria-live={row.note === 'loading' ? 'polite' : undefined}
                                    >
                                        {row.note === 'loading'
                                            ? WORKSPACE_MESSAGES.loading
                                            : row.note === 'empty'
                                              ? WORKSPACE_MESSAGES.emptyDirectory
                                              : WORKSPACE_MESSAGES.truncated}
                                    </NoteText>
                                )}
                            </div>
                        )
                    }

                    const selected = row.path === selectedPath
                    const directoryState = row.isDirectory ? tree[row.path] : undefined
                    const isExpanded = row.expanded
                    const title = rowTitle(row)

                    return (
                        <Row
                            key={row.path}
                            data-tree-path={row.path}
                            role="treeitem"
                            tabIndex={row.path === currentPath ? 0 : -1}
                            aria-level={row.level}
                            aria-setsize={row.setSize}
                            aria-posinset={row.posInSet}
                            aria-selected={row.path === selectedPath}
                            aria-expanded={row.isDirectory ? isExpanded : undefined}
                            aria-disabled={!row.accessible}
                            title={title}
                            selected={selected}
                            ignored={row.ignored}
                            inaccessible={!row.accessible}
                            note={false}
                            style={{
                                paddingLeft: (row.level - 1) * 16 + 6,
                                height: WORKSPACE_VIEW.treeRowHeight
                            }}
                            onClick={() => activateRow(row)}
                        >
                            {row.isDirectory ? (
                                <Chevron expanded={isExpanded} />
                            ) : (
                                <span className="size-4 shrink-0" aria-hidden />
                            )}
                            {!row.accessible ? (
                                <EntryIcon>
                                    <Lock className="size-4 text-on-surface-variant" aria-hidden />
                                </EntryIcon>
                            ) : (
                                <EntryIcon>{entryIcon(row.kind, row.name, isExpanded)}</EntryIcon>
                            )}
                            <EntryName>{row.name}</EntryName>
                            {directoryState?.status === 'loading' ? (
                                <span
                                    className="size-3 shrink-0 animate-spin rounded-full border-2 border-outline-variant border-t-secondary motion-reduce:animate-none"
                                    aria-hidden
                                />
                            ) : null}
                            {!row.isDirectory && row.accessible ? (
                                <button
                                    type="button"
                                    aria-label={ATTACHMENT_MESSAGES.attachToChat(row.name)}
                                    title={
                                        attachmentActions.disabledReason ??
                                        ATTACHMENT_MESSAGES.attachToChat(row.name)
                                    }
                                    disabled={attachmentActions.disabledReason !== null}
                                    onClick={(event) => {
                                        event.stopPropagation()
                                        void attachmentActions.attach(row.path)
                                    }}
                                    onKeyDown={(event) => {
                                        if (event.key === 'Enter' || event.key === ' ') {
                                            event.stopPropagation()
                                        }
                                    }}
                                    className="shrink-0 rounded-control p-1 text-on-surface-variant opacity-0 transition-opacity duration-100 ease-out hover:bg-surface-container hover:text-on-surface group-hover:opacity-100 group-focus-within:opacity-100 focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-30 motion-reduce:transition-none"
                                >
                                    <Paperclip className="size-3.5" aria-hidden />
                                </button>
                            ) : null}
                        </Row>
                    )
                })}
            </Rows>
        </TreeContainer>
    )
}
