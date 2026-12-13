import type { ComponentProps } from 'react'
import { Outlet } from 'react-router-dom'
import { cn } from '@/shared/utils/cn'
import { SessionSidebar } from './SessionSidebar'

// ─────────────────────────── Styled parts ───────────────────────────

/** Hai cột: sidebar session cố định bên trái, vùng chat co giãn bên phải. */
const Container = ({ className, ...props }: ComponentProps<'div'>): React.JSX.Element => (
    <div className={cn('flex min-h-0 flex-1', className)} {...props} />
)

/** Vùng chat, không được tràn ngang vì nội dung con có thể rất rộng. */
const Main = ({ className, ...props }: ComponentProps<'main'>): React.JSX.Element => (
    <main className={cn('flex min-w-0 flex-1 flex-col', className)} {...props} />
)

// ─────────────────────────── Component ───────────────────────────

/**
 * WorkspaceLayout
 *
 * Chức năng chính: bố cục của Workspace theo design — sidebar "Sessions Chat" cố định và panel
 * trò chuyện co giãn.
 *
 * Tính năng:
 * - Sidebar rộng cố định, tự cuộn danh sách session.
 * - Vùng main nhận route con qua `<Outlet />`.
 * - Không chứa logic session/chat; các feature F5/F6 sẽ lấp đầy các slot bên trong.
 *
 * Cách dùng:
 * @example
 * ```tsx
 * // Là element cha của route '/'
 * { element: <WorkspaceLayout />, children: [{ index: true, element: <WorkspacePage /> }] }
 * ```
 */
export function WorkspaceLayout(): React.JSX.Element {
    return (
        <Container>
            <SessionSidebar />
            <Main aria-label="Khu vực trò chuyện">
                <Outlet />
            </Main>
        </Container>
    )
}
