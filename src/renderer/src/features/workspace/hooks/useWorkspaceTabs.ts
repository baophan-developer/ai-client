import { useMemo } from 'react'
import { useWorkspaceStore } from '../store/workspace.store'
import type { WorkspaceTab } from '../types/workspace.types'

/** Nhãn tab, thêm đoạn thư mục cha khi nhiều tab trùng tên (D13). */
function buildTabLabels(tabs: readonly WorkspaceTab[]): Record<string, string> {
    const counts = new Map<string, number>()
    for (const tab of tabs) counts.set(tab.name, (counts.get(tab.name) ?? 0) + 1)

    const labels: Record<string, string> = {}
    for (const tab of tabs) {
        if ((counts.get(tab.name) ?? 0) <= 1) {
            labels[tab.path] = tab.name
            continue
        }
        const parts = tab.path.split('/')
        const parent = parts[parts.length - 2]
        labels[tab.path] = parent ? `${parent}/${tab.name}` : tab.name
    }
    return labels
}

/**
 * useWorkspaceTabs
 *
 * Chức năng chính: lấy tabs, nhãn phân biệt trùng tên và action đóng/kích hoạt tab.
 */
export function useWorkspaceTabs(): {
    tabs: WorkspaceTab[]
    activeTabPath: string | null
    labels: Record<string, string>
    activateTab: (path: string) => void
    closeTab: (path: string) => void
} {
    const tabs = useWorkspaceStore((state) => state.tabs)
    const activeTabPath = useWorkspaceStore((state) => state.activeTabPath)
    const activateTab = useWorkspaceStore((state) => state.activateTab)
    const closeTab = useWorkspaceStore((state) => state.closeTab)
    const labels = useMemo(() => buildTabLabels(tabs), [tabs])

    return { tabs, activeTabPath, labels, activateTab, closeTab }
}
