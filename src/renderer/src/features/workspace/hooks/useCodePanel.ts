import { useWorkspaceStore } from '../store/workspace.store'
import type { WorkspaceTab } from '../types/workspace.types'

/**
 * useCodePanel
 *
 * Chức năng chính: lấy tab đang mở và action reload cho code panel.
 */
export function useCodePanel(): {
    tabs: WorkspaceTab[]
    activeTab: WorkspaceTab | null
    reloadTab: (path: string) => void
} {
    const tabs = useWorkspaceStore((state) => state.tabs)
    const activeTabPath = useWorkspaceStore((state) => state.activeTabPath)
    const reloadTabAction = useWorkspaceStore((state) => state.reloadTab)
    const activeTab = tabs.find((tab) => tab.path === activeTabPath) ?? null

    return {
        tabs,
        activeTab,
        reloadTab: (path) => {
            void reloadTabAction(path)
        }
    }
}
