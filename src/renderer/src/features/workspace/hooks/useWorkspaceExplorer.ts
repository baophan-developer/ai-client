import { useCallback, useState } from 'react'
import { useWorkspaceStore } from '../store/workspace.store'

/**
 * useWorkspaceExplorer
 *
 * Chức năng chính: lấy state/action của explorer và quản lý menu thư mục làm việc.
 */
export function useWorkspaceExplorer(): {
    workspace: ReturnType<typeof useWorkspaceStore.getState>['workspace']
    workspacePhase: ReturnType<typeof useWorkspaceStore.getState>['workspacePhase']
    workspaceError: ReturnType<typeof useWorkspaceStore.getState>['workspaceError']
    recent: ReturnType<typeof useWorkspaceStore.getState>['recent']
    recentPhase: ReturnType<typeof useWorkspaceStore.getState>['recentPhase']
    recentError: ReturnType<typeof useWorkspaceStore.getState>['recentError']
    showHidden: boolean
    isSelecting: boolean
    isRefreshing: boolean
    menuOpen: boolean
    toggleMenu: () => void
    closeMenu: () => void
    selectWorkspace: () => void
    openRecent: (id: string) => void
    removeRecent: (id: string) => void
    refresh: () => void
    setShowHidden: (showHidden: boolean) => void
    closeWorkspace: () => void
} {
    const workspace = useWorkspaceStore((state) => state.workspace)
    const workspacePhase = useWorkspaceStore((state) => state.workspacePhase)
    const workspaceError = useWorkspaceStore((state) => state.workspaceError)
    const recent = useWorkspaceStore((state) => state.recent)
    const recentPhase = useWorkspaceStore((state) => state.recentPhase)
    const recentError = useWorkspaceStore((state) => state.recentError)
    const showHidden = useWorkspaceStore((state) => state.showHidden)
    const isSelecting = useWorkspaceStore((state) => state.isSelecting)
    const isRefreshing = useWorkspaceStore((state) => state.isRefreshing)
    const selectWorkspaceAction = useWorkspaceStore((state) => state.selectWorkspace)
    const openRecentAction = useWorkspaceStore((state) => state.openRecent)
    const removeRecentAction = useWorkspaceStore((state) => state.removeRecent)
    const refreshAction = useWorkspaceStore((state) => state.refresh)
    const setShowHiddenAction = useWorkspaceStore((state) => state.setShowHidden)
    const closeWorkspaceAction = useWorkspaceStore((state) => state.closeWorkspace)
    const [menuOpen, setMenuOpen] = useState(false)

    const toggleMenu = useCallback((): void => setMenuOpen((open) => !open), [])
    const closeMenu = useCallback((): void => setMenuOpen(false), [])

    return {
        workspace,
        workspacePhase,
        workspaceError,
        recent,
        recentPhase,
        recentError,
        showHidden,
        isSelecting,
        isRefreshing,
        menuOpen,
        toggleMenu,
        closeMenu,
        selectWorkspace: () => {
            setMenuOpen(false)
            void selectWorkspaceAction()
        },
        openRecent: (id) => {
            setMenuOpen(false)
            void openRecentAction(id)
        },
        removeRecent: (id) => {
            void removeRecentAction(id)
        },
        refresh: () => {
            setMenuOpen(false)
            void refreshAction()
        },
        setShowHidden: (show) => {
            void setShowHiddenAction(show)
        },
        closeWorkspace: () => {
            setMenuOpen(false)
            void closeWorkspaceAction()
        }
    }
}
