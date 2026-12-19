import type { ComponentProps } from 'react'
import { ChevronDown, FolderOpen, PanelLeftClose, RefreshCw, TriangleAlert } from 'lucide-react'
import { Button } from '@/components/ui'
import { cn } from '@/shared/utils/cn'
import { useWorkspaceExplorer } from '../hooks/useWorkspaceExplorer'
import { WORKSPACE_MESSAGES } from '../workspace.constants'
import { FileTree } from './FileTree'
import { RecentWorkspaceList } from './RecentWorkspaceList'

interface WorkspaceExplorerProps {
    /** Ẩn thanh bên (nếu layout cho phép). */
    onCollapse?: () => void
    /** Class bổ sung cho panel. */
    className?: string
}

// ─────────────────────────── Styled parts ───────────────────────────

/** Panel explorer chiếm phần còn lại của cột trái. */
const Panel = ({ className, ...props }: ComponentProps<'section'>): React.JSX.Element => (
    <section
        aria-label={WORKSPACE_MESSAGES.explorerTitle}
        className={cn(
            'relative flex min-h-0 flex-1 flex-col bg-surface-container-lowest',
            className
        )}
        {...props}
    />
)

/** Header của explorer. */
const Header = ({ className, ...props }: ComponentProps<'div'>): React.JSX.Element => (
    <div
        className={cn(
            'flex h-11 shrink-0 items-center justify-between gap-2 border-b border-outline-variant px-3',
            className
        )}
        {...props}
    />
)

/** Tiêu đề "Cấu trúc thư mục". */
const Title = ({ className, ...props }: ComponentProps<'h2'>): React.JSX.Element => (
    <h2 className={cn('truncate text-label-lg text-on-surface', className)} {...props} />
)

/** Nút menu tên workspace. */
const WorkspaceMenuButton = ({
    className,
    ...props
}: ComponentProps<'button'>): React.JSX.Element => (
    <button
        type="button"
        className={cn(
            'flex min-w-0 max-w-full items-center gap-1 rounded-control px-1.5 py-1 text-left text-label-lg text-on-surface transition-colors duration-100 ease-out hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none cursor-pointer',
            className
        )}
        {...props}
    />
)

/** Tên workspace trong nút menu. */
const WorkspaceName = ({ className, ...props }: ComponentProps<'span'>): React.JSX.Element => (
    <span className={cn('truncate', className)} {...props} />
)

/** Icon hành động nhỏ trong header. */
const IconButton = (props: ComponentProps<typeof Button>): React.JSX.Element => (
    <Button variant="ghost" size="icon-sm" {...props} />
)

/** Popup menu tùy chọn workspace. */
const MenuPanel = ({ className, ...props }: ComponentProps<'div'>): React.JSX.Element => (
    <div
        className={cn(
            'absolute top-11 right-2 z-30 flex max-h-96 w-72 flex-col gap-1 overflow-y-auto rounded-card border border-outline-variant bg-surface-container-lowest p-2 shadow-overlay',
            className
        )}
        {...props}
    />
)

/** Một action trong menu. */
const MenuItem = ({ className, ...props }: ComponentProps<'button'>): React.JSX.Element => (
    <button
        type="button"
        className={cn(
            'flex w-full items-center justify-between gap-2 rounded-control px-2 py-1.5 text-left text-body-md text-on-surface transition-colors duration-100 ease-out hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none cursor-pointer',
            className
        )}
        {...props}
    />
)

/** Nhóm gần đây trong menu. */
const MenuSectionTitle = (props: ComponentProps<'p'>): React.JSX.Element => (
    <p className="px-2 pt-1 text-label-sm text-on-surface-variant" {...props} />
)

/** Vạch ngăn trong menu. */
const Divider = (): React.JSX.Element => <div className="my-1 h-px bg-outline-variant" />

/** Khung empty state khi chưa có workspace. */
const EmptyState = ({ className, ...props }: ComponentProps<'div'>): React.JSX.Element => (
    <div
        className={cn(
            'flex min-h-0 flex-1 flex-col items-center justify-center gap-3 overflow-y-auto p-4 text-center',
            className
        )}
        {...props}
    />
)

/** Icon minh họa empty state. */
const EmptyIcon = (props: ComponentProps<typeof FolderOpen>): React.JSX.Element => (
    <FolderOpen className="size-8 text-on-surface-variant" aria-hidden {...props} />
)

/** Tiêu đề empty state. */
const EmptyTitle = (props: ComponentProps<'p'>): React.JSX.Element => (
    <p className="text-title-md text-on-surface" {...props} />
)

/** Mô tả empty state. */
const EmptyDescription = (props: ComponentProps<'p'>): React.JSX.Element => (
    <p className="max-w-60 text-body-md text-on-surface-variant" {...props} />
)

/** Khu vực danh sách gần đây trong empty state/menu. */
const RecentBlock = ({ className, ...props }: ComponentProps<'div'>): React.JSX.Element => (
    <div className={cn('flex w-full flex-col gap-1 text-left', className)} {...props} />
)

/** Nhãn tiêu đề danh sách gần đây. */
const SectionLabel = (props: ComponentProps<'p'>): React.JSX.Element => (
    <p className="px-1 text-label-sm text-on-surface-variant" {...props} />
)

/** Ghi chú nhỏ (đang tải/lỗi). */
const Note = ({
    tone,
    className,
    ...props
}: ComponentProps<'p'> & { tone: 'error' | 'muted' }): React.JSX.Element => (
    <p
        className={cn(
            'px-2 py-1 text-label-sm',
            tone === 'error' ? 'text-error' : 'text-on-surface-variant',
            className
        )}
        {...props}
    />
)

// ─────────────────────────── Component ───────────────────────────

/**
 * WorkspaceExplorer
 *
 * Chức năng chính: explorer chỉ đọc — chọn/đổi/đóng workspace, danh sách gần đây, toggle file ẩn
 * và cây tệp.
 *
 * Cách dùng:
 * @example
 * ```tsx
 * <WorkspaceExplorer onCollapse={collapse} />
 * ```
 */
export function WorkspaceExplorer({
    onCollapse,
    className
}: WorkspaceExplorerProps): React.JSX.Element {
    const explorer = useWorkspaceExplorer()
    const {
        workspace,
        workspacePhase,
        workspaceError,
        recent,
        recentPhase,
        showHidden,
        isSelecting,
        isRefreshing,
        menuOpen
    } = explorer

    return (
        <Panel className={className}>
            <Header>
                <Title>{WORKSPACE_MESSAGES.explorerTitle}</Title>
                <div className="flex min-w-0 items-center gap-1">
                    {workspace ? (
                        <WorkspaceMenuButton
                            aria-label={`${WORKSPACE_MESSAGES.workspaceMenu}: ${workspace.name}`}
                            aria-haspopup="dialog"
                            aria-expanded={menuOpen}
                            title={workspace.displayPath}
                            onClick={explorer.toggleMenu}
                        >
                            <WorkspaceName>{workspace.name}</WorkspaceName>
                            <ChevronDown
                                className="size-4 shrink-0 text-on-surface-variant"
                                aria-hidden
                            />
                        </WorkspaceMenuButton>
                    ) : null}
                    {onCollapse ? (
                        <IconButton
                            aria-label={WORKSPACE_MESSAGES.collapseLeft}
                            title={WORKSPACE_MESSAGES.collapseLeft}
                            onClick={onCollapse}
                        >
                            <PanelLeftClose className="size-4" aria-hidden />
                        </IconButton>
                    ) : null}
                </div>
            </Header>

            {workspace && menuOpen ? (
                <MenuPanel
                    role="dialog"
                    aria-label={WORKSPACE_MESSAGES.workspaceMenu}
                    onKeyDown={(event) => {
                        if (event.key === 'Escape') {
                            event.stopPropagation()
                            explorer.closeMenu()
                        }
                    }}
                >
                    <div className="px-2 py-1">
                        <p className="truncate text-label-lg text-on-surface">{workspace.name}</p>
                        <p className="truncate font-mono text-mono-sm text-on-surface-variant">
                            {workspace.displayPath}
                        </p>
                    </div>
                    <MenuItem onClick={explorer.selectWorkspace} disabled={isSelecting}>
                        {WORKSPACE_MESSAGES.openAnother}
                    </MenuItem>
                    <MenuItem
                        role="menuitemcheckbox"
                        aria-checked={showHidden}
                        onClick={() => explorer.setShowHidden(!showHidden)}
                    >
                        <span>{WORKSPACE_MESSAGES.showHidden}</span>
                        <span aria-hidden>{showHidden ? '✓' : ''}</span>
                    </MenuItem>
                    <MenuItem onClick={explorer.refresh} disabled={isRefreshing}>
                        <span>{WORKSPACE_MESSAGES.refresh}</span>
                        <RefreshCw
                            className={cn(
                                'size-4',
                                isRefreshing && 'animate-spin motion-reduce:animate-none'
                            )}
                            aria-hidden
                        />
                    </MenuItem>
                    <Divider />
                    <MenuSectionTitle>{WORKSPACE_MESSAGES.recentTitle}</MenuSectionTitle>
                    {recent.length > 0 ? (
                        <RecentWorkspaceList
                            recent={recent}
                            onOpen={explorer.openRecent}
                            onRemove={explorer.removeRecent}
                            disabled={isSelecting}
                        />
                    ) : (
                        <Note tone="muted">{WORKSPACE_MESSAGES.recentEmpty}</Note>
                    )}
                    <Divider />
                    <MenuItem onClick={explorer.closeWorkspace} disabled={isSelecting}>
                        {WORKSPACE_MESSAGES.closeWorkspace}
                    </MenuItem>
                </MenuPanel>
            ) : null}

            {!workspace ? (
                <EmptyState>
                    {workspacePhase === 'loading' ? (
                        <Note tone="muted" aria-live="polite">
                            {WORKSPACE_MESSAGES.loading}
                        </Note>
                    ) : (
                        <>
                            <EmptyIcon />
                            <EmptyTitle>{WORKSPACE_MESSAGES.noWorkspaceTitle}</EmptyTitle>
                            <EmptyDescription>
                                {workspaceError?.message ??
                                    WORKSPACE_MESSAGES.noWorkspaceDescription}
                            </EmptyDescription>
                            <Button
                                onClick={explorer.selectWorkspace}
                                disabled={isSelecting}
                                aria-busy={isSelecting}
                            >
                                <FolderOpen className="size-4" aria-hidden />
                                {WORKSPACE_MESSAGES.selectFolder}
                            </Button>
                            {recent.length > 0 ? (
                                <RecentBlock>
                                    <SectionLabel>{WORKSPACE_MESSAGES.recentTitle}</SectionLabel>
                                    <RecentWorkspaceList
                                        recent={recent}
                                        onOpen={explorer.openRecent}
                                        onRemove={explorer.removeRecent}
                                        disabled={isSelecting}
                                    />
                                </RecentBlock>
                            ) : recentPhase === 'ready' ? (
                                <Note tone="muted">{WORKSPACE_MESSAGES.recentEmpty}</Note>
                            ) : null}
                            {workspaceError?.code === 'UNKNOWN' ? (
                                <Note tone="error" role="alert">
                                    <TriangleAlert className="mr-1 inline size-3" aria-hidden />
                                    {workspaceError.message}
                                </Note>
                            ) : null}
                        </>
                    )}
                </EmptyState>
            ) : (
                <FileTree />
            )}
        </Panel>
    )
}
