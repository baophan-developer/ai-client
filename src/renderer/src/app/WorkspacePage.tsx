import { ChatPanelFrame } from '@/components/layout/ChatPanelFrame'

/**
 * WorkspacePage
 *
 * Chức năng chính: trang Workspace ở route `/` — hiện là khung panel trò chuyện với các trạng
 * thái rỗng; logic session/chat thuộc F5/F6.
 *
 * Tính năng:
 * - Không tự dựng lại layout: layout (header + sidebar) do `AppLayout`/`WorkspaceLayout` lo.
 * - Trạng thái "chưa có API Key" có lối tắt sang Cài đặt, giữ hành vi của F1.
 *
 * Cách dùng:
 * @example
 * ```tsx
 * { index: true, element: <WorkspacePage /> }
 * ```
 */
export function WorkspacePage(): React.JSX.Element {
    return <ChatPanelFrame />
}
