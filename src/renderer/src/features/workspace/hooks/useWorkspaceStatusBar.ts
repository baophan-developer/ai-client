import { useWorkspaceStore } from '../store/workspace.store'
import type { WorkspaceTab } from '../types/workspace.types'

/**
 * useWorkspaceStatusBar
 *
 * Chức năng chính: lấy status workspace và tab đang mở cho thanh trạng thái.
 */
export function useWorkspaceStatusBar(): {
    status: ReturnType<typeof useWorkspaceStore.getState>['status']
    activeTab: WorkspaceTab | null
} {
    const status = useWorkspaceStore((state) => state.status)
    const tabs = useWorkspaceStore((state) => state.tabs)
    const activeTabPath = useWorkspaceStore((state) => state.activeTabPath)
    return {
        status,
        activeTab: tabs.find((tab) => tab.path === activeTabPath) ?? null
    }
}
