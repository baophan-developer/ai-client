import { createHashRouter } from 'react-router-dom'
import { AppLayout } from '@/components/layout/AppLayout'
import { WorkspaceLayout } from '@/components/layout/WorkspaceLayout'
import { SettingsRoute, WorkspaceRoute } from './RouteBoundaries'

/**
 * Router của app.
 *
 * Dùng hash router vì bản đóng gói Electron nạp `file://`, nơi history API không dùng được.
 * Workspace có layout riêng (sidebar + chat); Cài đặt dùng toàn bộ bề rộng để giữ cột nội dung
 * căn giữa theo design.
 *
 * @example
 * ```tsx
 * <RouterProvider router={router} />
 * ```
 */
export const router = createHashRouter([
    {
        element: <AppLayout />,
        children: [
            {
                element: <WorkspaceLayout />,
                children: [{ index: true, element: <WorkspaceRoute /> }]
            },
            { path: '/settings', element: <SettingsRoute /> }
        ]
    }
])
