import type { ComponentProps } from 'react'
import { useLocation, Outlet } from 'react-router-dom'
import { useAppCommands } from '@/app/hooks/useAppCommands'
import { FirstRunApiKeyDialog } from '@/features/settings'
import { useChatBootstrap } from '@/features/chat'
import { useWorkspaceBootstrap } from '@/features/workspace'
import { RecoveryNoticeBanner } from '@/features/storage'
import { cn } from '@/shared/utils/cn'
import { AppHeader } from './AppHeader'

// ─────────────────────────── Styled parts ───────────────────────────

/** Khung app cao đúng cửa sổ; chỉ các pane bên trong được cuộn. */
const Shell = ({ className, ...props }: ComponentProps<'div'>): React.JSX.Element => (
    <div
        className={cn(
            'flex h-screen flex-col overflow-hidden bg-background text-on-background',
            className
        )}
        {...props}
    />
)

/** Vùng dưới header: mỗi route tự quyết định bố cục (sidebar + chat, hoặc trang Cài đặt). */
const Content = ({ className, ...props }: ComponentProps<'div'>): React.JSX.Element => (
    <div className={cn('flex min-h-0 flex-1 flex-col', className)} {...props} />
)

/** Slot thông báo khôi phục dữ liệu (F4); tự ẩn khi banner không render gì. */
const RecoveryNoticeSlot = ({ className, ...props }: ComponentProps<'div'>): React.JSX.Element => (
    <div
        id="recovery-notice-slot"
        data-slot="recovery-notice"
        aria-live="polite"
        className={cn('shrink-0 empty:hidden', className)}
        {...props}
    />
)

// ─────────────────────────── Component ───────────────────────────

/**
 * AppLayout
 *
 * Chức năng chính: khung chung của app — header navy cố định và vùng nội dung của route hiện tại.
 *
 * Tính năng:
 * - Header dùng chung cho Workspace và Cài đặt (`AppHeader`).
 * - Chỉ render hộp thoại "nhập API Key lần đầu" ở Workspace, để không che trang Cài đặt.
 * - Vùng nội dung tự quản việc cuộn; cửa sổ không bao giờ cuộn.
 *
 * Điểm mở rộng:
 * - Banner khôi phục dữ liệu (F4) render trong `RecoveryNoticeSlot`, ngay dưới header và phía trên
 *   `Content`; slot tự ẩn khi không có thông báo lưu trữ nào.
 *
 * Cách dùng:
 * @example
 * ```tsx
 * { element: <AppLayout />, children: [{ path: '/', element: <WorkspacePage /> }] }
 * ```
 */
export function AppLayout(): React.JSX.Element {
    const { pathname } = useLocation()

    // F6: giữ subscription chat suốt vòng đời app, kể cả khi đang ở trang Cài đặt.
    useChatBootstrap()
    // F9: subscription workspace dùng chung suốt vòng đời app.
    useWorkspaceBootstrap()
    // F8: nhận lệnh menu/shortcut từ Main và map sang action F5/F6.
    useAppCommands()
    const isSettings = pathname.startsWith('/settings')

    return (
        <Shell>
            <AppHeader />
            <RecoveryNoticeSlot>
                <RecoveryNoticeBanner />
            </RecoveryNoticeSlot>
            <Content>
                <Outlet />
            </Content>
            {/*
             * Hộp thoại first-run dùng chung store/form của feature Settings. Luôn mount để giữ
             * trạng thái "đã bỏ qua" khi chuyển route; chỉ tắt hiển thị ở trang Cài đặt.
             */}
            <FirstRunApiKeyDialog enabled={!isSettings} />
        </Shell>
    )
}
