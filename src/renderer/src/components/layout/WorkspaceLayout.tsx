import type { ComponentProps } from 'react'
import { Outlet } from 'react-router-dom'
import { PanelLeftOpen } from 'lucide-react'
import { Button } from '@/components/ui'
import {
    CodePanel,
    WORKSPACE_MESSAGES,
    WorkspaceExplorer,
    WorkspaceStatusBar,
    useWorkspaceFocusRefresh
} from '@/features/workspace'
import { useWorkspaceStore } from '@/features/workspace/store/workspace.store'
import { cn } from '@/shared/utils/cn'
import { SessionSidebar } from './SessionSidebar'
import { PanelSplitter } from './PanelSplitter'
import { useWorkspaceLayout } from './useWorkspaceLayout'
import { WORKSPACE_LAYOUT } from './workspace-layout.constants'

// ─────────────────────────── Styled parts ───────────────────────────

/** Khung Workspace: hàng các cột + thanh trạng thái. */
const Container = ({ className, ...props }: ComponentProps<'div'>): React.JSX.Element => (
    <div className={cn('flex min-h-0 flex-1 flex-col', className)} {...props} />
)

/** Hàng các cột; không cho nội dung tràn ngang. */
const Columns = ({ className, ...props }: ComponentProps<'div'>): React.JSX.Element => (
    <div className={cn('flex min-h-0 min-w-0 flex-1', className)} {...props} />
)

/** Cột Session bên trái. */
const LeftColumn = ({ className, style, ...props }: ComponentProps<'div'>): React.JSX.Element => (
    <div
        className={cn(
            'flex min-h-0 shrink-0 flex-col border-r border-outline-variant bg-surface-container-lowest',
            className
        )}
        style={style}
        {...props}
    />
)

/** Vùng chat ở giữa. */
const Main = ({ className, style, ...props }: ComponentProps<'main'>): React.JSX.Element => (
    <main
        className={cn('relative flex min-h-0 min-w-0 flex-1 flex-col', className)}
        style={style}
        {...props}
    />
)

/** Cột Explorer nằm ngay cạnh code panel. */
const ExplorerPane = ({ className, style, ...props }: ComponentProps<'div'>): React.JSX.Element => (
    <div
        className={cn(
            'flex min-h-0 shrink-0 flex-col border-l border-outline-variant bg-surface-container-lowest',
            className
        )}
        style={style}
        {...props}
    />
)

/** Cột code panel bên phải. */
const CodePane = ({ className, style, ...props }: ComponentProps<'div'>): React.JSX.Element => (
    <div className={cn('flex min-h-0 shrink-0 flex-col', className)} style={style} {...props} />
)

/** Code panel dạng overlay đè lên vùng chat khi cửa sổ hẹp. */
const OverlayPane = ({ className, style, ...props }: ComponentProps<'div'>): React.JSX.Element => (
    <div
        className={cn(
            'absolute inset-y-0 right-0 z-30 flex min-h-0 flex-col bg-surface-container-lowest shadow-overlay',
            className
        )}
        style={style}
        {...props}
    />
)

/** Thanh dọc mỏng khi cột trái bị ẩn. */
const CollapsedRail = ({ className, ...props }: ComponentProps<'div'>): React.JSX.Element => (
    <div
        className={cn(
            'flex w-9 shrink-0 flex-col items-center border-r border-outline-variant bg-surface-container-lowest py-2',
            className
        )}
        {...props}
    />
)

// ─────────────────────────── Component ───────────────────────────

/**
 * WorkspaceLayout
 *
 * Chức năng chính: bố cục Session | Chat | Explorer | Code panel; Explorer và code panel đứng cạnh
 * nhau ở phía phải. Thanh trạng thái nằm dưới cùng.
 *
 * Tính năng:
 * - Session, Explorer và code panel kéo đổi kích thước bằng chuột và bàn phím.
 * - Panel Session và code panel ẩn/hiện được; Explorer luôn hiển thị để mở tệp.
 * - Cửa sổ hẹp: code panel mở dạng overlay đè lên vùng chat thay vì chia cột.
 * - Chưa có workspace: Explorer hiện empty state; phần còn lại của app không đổi.
 *
 * Cách dùng:
 * @example
 * ```tsx
 * { element: <WorkspaceLayout />, children: [{ index: true, element: <WorkspacePage /> }] }
 * ```
 */
export function WorkspaceLayout(): React.JSX.Element {
    const layout = useWorkspaceLayout()
    const tabsCount = useWorkspaceStore((state) => state.tabs.length)
    const codePanelCollapsed = useWorkspaceStore((state) => state.codePanelCollapsed)
    const collapseCodePanel = useWorkspaceStore((state) => state.collapseCodePanel)
    const showCodePanel = useWorkspaceStore((state) => state.showCodePanel)

    useWorkspaceFocusRefresh()

    const codePanelVisible = tabsCount > 0 && !codePanelCollapsed
    const showCodePanelButton = tabsCount > 0 && !codePanelVisible

    return (
        <Container>
            <Columns>
                {layout.leftCollapsed ? (
                    <CollapsedRail>
                        <Button
                            variant="ghost"
                            size="icon"
                            aria-label={WORKSPACE_MESSAGES.showLeft}
                            title={WORKSPACE_MESSAGES.showLeft}
                            onClick={layout.showLeft}
                        >
                            <PanelLeftOpen className="size-4" aria-hidden />
                        </Button>
                    </CollapsedRail>
                ) : (
                    <>
                        <LeftColumn style={{ width: layout.leftWidth }}>
                            <SessionSidebar
                                className="w-full min-h-0 flex-1 shrink border-0 bg-transparent"
                                onCollapse={layout.collapseLeft}
                            />
                        </LeftColumn>
                        <PanelSplitter
                            orientation="vertical"
                            value={layout.leftWidth}
                            min={WORKSPACE_LAYOUT.leftMinWidth}
                            max={WORKSPACE_LAYOUT.leftMaxWidth}
                            label={WORKSPACE_MESSAGES.resizeLeft}
                            onChange={layout.setLeftWidth}
                        />
                    </>
                )}

                <Main style={{ minWidth: WORKSPACE_LAYOUT.centerMinWidth }}>
                    <Outlet />
                    {layout.isOverlay && codePanelVisible ? (
                        <OverlayPane style={{ width: layout.rightWidth }}>
                            <CodePanel className="w-full" onCollapse={collapseCodePanel} />
                        </OverlayPane>
                    ) : null}
                </Main>

                <PanelSplitter
                    orientation="vertical"
                    value={layout.explorerWidth}
                    min={WORKSPACE_LAYOUT.explorerMinWidth}
                    max={WORKSPACE_LAYOUT.explorerMaxWidth}
                    label={WORKSPACE_MESSAGES.resizeExplorer}
                    onChange={layout.setExplorerWidth}
                    invert
                />
                <ExplorerPane style={{ width: layout.explorerWidth }}>
                    <WorkspaceExplorer />
                </ExplorerPane>

                {!layout.isOverlay && codePanelVisible ? (
                    <>
                        <PanelSplitter
                            orientation="vertical"
                            invert
                            value={layout.rightWidth}
                            min={WORKSPACE_LAYOUT.rightMinWidth}
                            max={WORKSPACE_LAYOUT.rightMaxWidth}
                            label={WORKSPACE_MESSAGES.resizeRight}
                            onChange={layout.setRightWidth}
                        />
                        <CodePane style={{ width: layout.rightWidth }}>
                            <CodePanel className="w-full" onCollapse={collapseCodePanel} />
                        </CodePane>
                    </>
                ) : null}
            </Columns>
            <WorkspaceStatusBar
                showCodePanelButton={showCodePanelButton}
                onShowCodePanel={showCodePanel}
            />
        </Container>
    )
}
