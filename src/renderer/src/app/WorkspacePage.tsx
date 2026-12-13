import { ChatPanel } from '@/features/chat'

/**
 * WorkspacePage
 *
 * Chức năng chính: trang Workspace ở route `/` — panel trò chuyện thật của F6.
 *
 * Tính năng:
 * - Không tự dựng lại layout: header + sidebar do `AppLayout`/`WorkspaceLayout` lo.
 * - Panel chat đọc session đang mở từ store Sessions (F5) và tự xử lý trạng thái thiếu key/khóa.
 *
 * Cách dùng:
 * @example
 * ```tsx
 * { index: true, element: <WorkspacePage /> }
 * ```
 */
export function WorkspacePage(): React.JSX.Element {
    return <ChatPanel />
}
