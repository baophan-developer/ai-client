/**
 * Boundary theo route (F8, A2).
 *
 * Mỗi vùng (Workspace, Cài đặt) có error boundary riêng để một panel hỏng không làm mất shell; lỗi
 * được báo về hàm báo lỗi toàn app qua context.
 */
import { PanelErrorBoundary } from '@/components/common/PanelErrorBoundary'
import { WorkspacePage } from './WorkspacePage'
import { SettingsPage } from '@/features/settings'
import { useReportRendererError } from './errorReporting.context'

/** Workspace có boundary riêng: lỗi panel chat không làm hỏng Cài đặt. */
export function WorkspaceRoute(): React.JSX.Element {
    const report = useReportRendererError()

    return (
        <PanelErrorBoundary onError={(errorId) => report('BOUNDARY_CAUGHT', errorId)}>
            <WorkspacePage />
        </PanelErrorBoundary>
    )
}

/** Cài đặt có boundary riêng: lỗi form cài đặt không làm hỏng Workspace. */
export function SettingsRoute(): React.JSX.Element {
    const report = useReportRendererError()

    return (
        <PanelErrorBoundary onError={(errorId) => report('BOUNDARY_CAUGHT', errorId)}>
            <SettingsPage />
        </PanelErrorBoundary>
    )
}
