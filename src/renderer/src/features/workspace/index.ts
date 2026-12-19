/** Public exports của feature workspace/explorer (F9). */
export { CodePanel } from './components/CodePanel'
export { FileTabs } from './components/FileTabs'
export { FileTree } from './components/FileTree'
export { FileViewer } from './components/FileViewer'
export { RecentWorkspaceList } from './components/RecentWorkspaceList'
export { WorkspaceExplorer } from './components/WorkspaceExplorer'
export { WorkspaceStatusBar } from './components/WorkspaceStatusBar'
export { useWorkspaceBootstrap } from './hooks/useWorkspaceBootstrap'
export { useWorkspaceFocusRefresh } from './hooks/useWorkspaceFocusRefresh'
export {
    resetWorkspaceForTests,
    selectActiveTab,
    selectWorkspaceTabs,
    useWorkspaceStore
} from './store/workspace.store'
export { WORKSPACE_MESSAGES, WORKSPACE_VIEW } from './workspace.constants'
export type { WorkspaceState } from './store/workspace.store'
export type { WorkspaceTab, TreeDirectoryState } from './types/workspace.types'
