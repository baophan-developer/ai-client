import type { ComponentProps } from 'react'
import { useLocation, Outlet } from 'react-router-dom'
import { FirstRunApiKeyDialog } from '@/features/settings'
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

/** Slot thông báo khôi phục dữ liệu (F4); hiện rỗng, không chiếm chiều cao. */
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
 * - Banner khôi phục dữ liệu (F4) sẽ render ngay dưới header, phía trên `Content`.
 *
 * Cách dùng:
 * @example
 * ```tsx
 * { element: <AppLayout />, children: [{ path: '/', element: <WorkspacePage /> }] }
 * ```
 */
export function AppLayout(): React.JSX.Element {
    const { pathname } = useLocation()
    const isSettings = pathname.startsWith('/settings')

    return (
        <Shell>
            <AppHeader />
            <RecoveryNoticeSlot />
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
