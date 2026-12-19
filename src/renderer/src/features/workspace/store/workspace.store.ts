/**
 * Store workspace/explorer của Renderer (F9).
 *
 * BẤT BIẾN:
 * - Không lưu đường dẫn tuyệt đối; chỉ dùng đường dẫn tương đối + `WorkspaceInfo` đã làm sạch.
 * - Mọi response được kiểm tra token + số thứ tự request trước khi áp dụng (stale-response guard).
 * - Đổi/đóng workspace xóa cây, tab, cache, trạng thái; in-flight cũ bị bỏ qua.
 * - Mở file/expand thư mục dedupe request; token/tab/cache đều bounded.
 * - Lỗi được map qua `workspaceErrorMessage` (tiếng Việt), không lưu lỗi thô.
 */
import { create } from 'zustand'
import { toast } from 'sonner'
import { workspaceClient } from '@/infrastructure/workspace/workspace.client'
import { WORKSPACE_LIMITS, workspaceErrorMessage } from '@/shared/constants/workspace.constants'
import type { AppError } from '@/shared/types/result'
import type {
    DirEntry,
    FileContent,
    RecentWorkspace,
    WorkspaceInfo,
    WorkspaceStatus
} from '@/shared/types/workspace'
import type {
    TabStaleState,
    TreeDirectoryState,
    WorkspaceStoreError,
    WorkspaceTab
} from '../types/workspace.types'

/** Trạng thái tải chung. */
export type WorkspacePhase = 'idle' | 'loading' | 'ready' | 'error'

/** Dải dòng đang chọn trong một tab (1-based inclusive). */
export interface LineSelection {
    startLine: number
    endLine: number
}

/** State + action của store workspace. */
export interface WorkspaceState {
    workspace: WorkspaceInfo | null
    workspacePhase: WorkspacePhase
    workspaceError: WorkspaceStoreError | null
    recent: RecentWorkspace[]
    recentPhase: WorkspacePhase
    recentError: WorkspaceStoreError | null
    tree: Record<string, TreeDirectoryState>
    expanded: string[]
    selectedPath: string | null
    showHidden: boolean
    tabs: WorkspaceTab[]
    activeTabPath: string | null
    contentCache: Record<string, FileContent>
    status: WorkspaceStatus | null
    statusPhase: WorkspacePhase
    isSelecting: boolean
    isRefreshing: boolean
    isCheckingTabs: boolean
    /** Panel code đang bị ẩn thủ công; mở file từ FileTree sẽ bật lại. */
    codePanelCollapsed: boolean
    /** Dải dòng đang chọn theo đường dẫn tab (phục vụ đính kèm dòng đã chọn). */
    lineSelectionByPath: Record<string, LineSelection | null>
    init: () => Promise<void>
    resync: () => Promise<void>
    loadRecent: () => Promise<void>
    selectWorkspace: () => Promise<void>
    openRecent: (id: string) => Promise<void>
    removeRecent: (id: string) => Promise<void>
    closeWorkspace: () => Promise<void>
    applyWorkspaceChange: (workspace: WorkspaceInfo | null) => Promise<void>
    disposeSubscription: () => void
    toggleDir: (path: string) => Promise<void>
    retryDirectory: (path: string) => Promise<void>
    refresh: () => Promise<void>
    refreshOnFocus: () => Promise<void>
    openFile: (path: string) => Promise<void>
    closeTab: (path: string) => void
    activateTab: (path: string) => void
    reloadTab: (path: string) => Promise<void>
    checkOpenTabs: () => Promise<void>
    setShowHidden: (showHidden: boolean) => Promise<void>
    setSelectedPath: (path: string | null) => void
    setCodePanelCollapsed: (collapsed: boolean) => void
    collapseCodePanel: () => void
    showCodePanel: () => void
    /** Click gutter: chọn một dòng, Shift+click để mở rộng, click lại dòng đang chọn để bỏ. */
    selectGutterLine: (path: string, lineNumber: number, extend: boolean) => void
    /** Áp dụng dải dòng từ popover (đã validate ở UI). */
    setLineRange: (path: string, startLine: number, endLine: number) => void
    /** Bỏ chọn dòng của một tab. */
    clearLineSelection: (path: string) => void
}

/** Tạo lỗi store từ lỗi IPC. */
function toStoreError(error: AppError): WorkspaceStoreError {
    return { code: error.code, message: workspaceErrorMessage(error.code) }
}

/** Thư mục rỗng mặc định. */
const EMPTY_DIRECTORY: TreeDirectoryState = {
    status: 'idle',
    entries: [],
    truncated: false,
    error: null
}

/** Bộ đếm truy cập cho tab/LRU. */
let accessClock = 0
function nextAccess(): number {
    accessClock += 1
    return accessClock
}

/** Bộ đếm request để loại response cũ. */
const requestSerials = new Map<string, number>()
function nextSerial(key: string): number {
    const next = (requestSerials.get(key) ?? 0) + 1
    requestSerials.set(key, next)
    return next
}
function isLatestSerial(key: string, serial: number): boolean {
    return requestSerials.get(key) === serial
}

/** Dedepe in-flight cho thư mục/file. */
const directoryInFlight = new Map<string, Promise<void>>()
const fileInFlight = new Map<string, Promise<void>>()
let recentPromise: Promise<void> | null = null
let statusSerial = 0
let unsubscribeWorkspace: (() => void) | null = null

/** Tên file từ đường dẫn tương đối. */
function fileNameFromPath(path: string): string {
    const parts = path.split('/')
    return parts[parts.length - 1] ?? path
}

/** Giới hạn contentCache, giữ nội dung của mọi tab đang mở. */
function trimContentCache(
    cache: Record<string, FileContent>,
    openPaths: ReadonlySet<string>
): Record<string, FileContent> {
    const keys = Object.keys(cache)
    if (keys.length <= WORKSPACE_LIMITS.maxCachedFileContents) return cache

    const next = { ...cache }
    for (const key of keys) {
        if (Object.keys(next).length <= WORKSPACE_LIMITS.maxCachedFileContents) break
        if (!openPaths.has(key)) delete next[key]
    }
    return next
}

/** Xóa state khi chưa có workspace. */
const EMPTY_WORKSPACE_STATE = {
    workspace: null,
    workspacePhase: 'idle' as WorkspacePhase,
    workspaceError: null,
    tree: {},
    expanded: [],
    selectedPath: null,
    tabs: [],
    activeTabPath: null,
    contentCache: {},
    status: null,
    statusPhase: 'idle' as WorkspacePhase,
    isSelecting: false,
    isRefreshing: false,
    isCheckingTabs: false,
    codePanelCollapsed: false,
    lineSelectionByPath: {}
}

/** Xác định tab kế tiếp khi đóng tab (D13): ưu tiên bên phải, rồi bên trái. */
function nextActiveAfterClose(
    tabsBefore: readonly WorkspaceTab[],
    removedPath: string,
    activePath: string | null
): string | null {
    if (activePath !== removedPath) return activePath
    const removedIndex = tabsBefore.findIndex((tab) => tab.path === removedPath)
    if (removedIndex < 0) return activePath

    const remaining = tabsBefore.filter((tab) => tab.path !== removedPath)
    const right = remaining[removedIndex]
    if (right) return right.path
    const left = remaining[removedIndex - 1]
    return left?.path ?? null
}

/** Chọn tab ít được dùng nhất (D13). */
function leastRecentlyUsedPath(tabs: readonly WorkspaceTab[]): string {
    return tabs.reduce(
        (oldest, tab) => (tab.lastAccess < oldest.lastAccess ? tab : oldest),
        tabs[0] as WorkspaceTab
    ).path
}

/** Kết nối subscription workspace một lần duy nhất cho vòng đời app. */
function ensureWorkspaceSubscription(): void {
    if (unsubscribeWorkspace) return
    unsubscribeWorkspace = workspaceClient.onChanged((event) => {
        void useWorkspaceStore.getState().applyWorkspaceChange(event.workspace)
    })
}

/**
 * useWorkspaceStore
 *
 * Chức năng chính: giữ workspace hiện tại, cây thư mục, tab, nội dung cache và status.
 */
export const useWorkspaceStore = create<WorkspaceState>((set, get) => {
    /** Tải một thư mục; force bỏ qua dedupe và loại response cũ bằng serial. */
    async function loadDirectory(path: string, force: boolean): Promise<void> {
        const state = get()
        const workspace = state.workspace
        if (!workspace) return

        const token = workspace.token
        const showHidden = state.showHidden
        const dedupeKey = `${token}:${path}:${showHidden ? 1 : 0}`
        if (!force) {
            const existing = directoryInFlight.get(dedupeKey)
            if (existing) return existing
        }

        const serialKey = `dir:${path}`
        const serial = nextSerial(serialKey)
        set((current) => ({
            tree: {
                ...current.tree,
                [path]: {
                    ...(current.tree[path] ?? EMPTY_DIRECTORY),
                    status: 'loading',
                    error: null
                }
            }
        }))

        const request = (async () => {
            const result = await workspaceClient.listDirectory({ token, path, showHidden })
            if (get().workspace?.token !== token || !isLatestSerial(serialKey, serial)) return

            if (!result.ok) {
                const error = toStoreError(result.error)
                set((current) => ({
                    tree: {
                        ...current.tree,
                        [path]: {
                            ...(current.tree[path] ?? EMPTY_DIRECTORY),
                            status: 'error',
                            error
                        }
                    }
                }))
                if (result.error.code === 'WORKSPACE_CHANGED') void get().resync()
                return
            }

            set((current) => ({
                tree: {
                    ...current.tree,
                    [path]: {
                        status: 'ready',
                        entries: result.data.entries,
                        truncated: result.data.truncated,
                        error: null
                    }
                }
            }))
        })().finally(() => {
            if (directoryInFlight.get(dedupeKey) === request) directoryInFlight.delete(dedupeKey)
        })

        directoryInFlight.set(dedupeKey, request)
        return request
    }

    /** Tải trạng thái branch/file count; response cũ bị bỏ. */
    async function loadStatus(): Promise<void> {
        const workspace = get().workspace
        if (!workspace) return
        const token = workspace.token
        statusSerial += 1
        const serial = statusSerial

        set({ statusPhase: 'loading' })
        const result = await workspaceClient.getStatus({ token })
        if (get().workspace?.token !== token || statusSerial !== serial) return

        if (!result.ok) {
            set({ statusPhase: 'error', status: null })
            if (result.error.code === 'WORKSPACE_CHANGED') void get().resync()
            return
        }
        set({ statusPhase: 'ready', status: result.data })
    }

    /** Tải file cho tab đã tồn tại; force dùng cho reload. */
    async function loadFile(path: string, force: boolean): Promise<void> {
        const state = get()
        const workspace = state.workspace
        if (!workspace) return
        const token = workspace.token
        const inFlightKey = `${token}:${path}`
        if (!force) {
            const existing = fileInFlight.get(inFlightKey)
            if (existing) return existing
        }

        const serialKey = `file:${path}`
        const serial = nextSerial(serialKey)
        set((current) => ({
            tabs: current.tabs.map((tab) =>
                tab.path === path ? { ...tab, status: 'loading', error: null } : tab
            )
        }))

        const request = (async () => {
            const result = await workspaceClient.readFile({ token, path })
            if (get().workspace?.token !== token || !isLatestSerial(serialKey, serial)) return
            if (!get().tabs.some((tab) => tab.path === path)) return

            if (!result.ok) {
                const error = toStoreError(result.error)
                set((current) => ({
                    tabs: current.tabs.map((tab) =>
                        tab.path === path ? { ...tab, status: 'error', error } : tab
                    )
                }))
                if (result.error.code === 'WORKSPACE_CHANGED') void get().resync()
                return
            }

            const content = result.data
            set((current) => {
                const tabs = current.tabs.map((tab) =>
                    tab.path === path
                        ? {
                              ...tab,
                              content,
                              status: 'ready' as const,
                              error: null,
                              version: content.version,
                              stale: null
                          }
                        : tab
                )
                const openPaths = new Set(tabs.map((tab) => tab.path))
                return {
                    tabs,
                    contentCache: trimContentCache(
                        { ...current.contentCache, [path]: content },
                        openPaths
                    )
                }
            })
        })().finally(() => {
            if (fileInFlight.get(inFlightKey) === request) fileInFlight.delete(inFlightKey)
        })

        fileInFlight.set(inFlightKey, request)
        return request
    }

    return {
        workspace: null,
        workspacePhase: 'idle',
        workspaceError: null,
        recent: [],
        recentPhase: 'idle',
        recentError: null,
        tree: {},
        expanded: [],
        selectedPath: null,
        showHidden: false,
        tabs: [],
        activeTabPath: null,
        contentCache: {},
        status: null,
        statusPhase: 'idle',
        isSelecting: false,
        isRefreshing: false,
        isCheckingTabs: false,
        codePanelCollapsed: false,
        lineSelectionByPath: {},

        async init() {
            ensureWorkspaceSubscription()
            if (get().workspacePhase === 'loading' || get().workspacePhase === 'ready') return

            set({ workspacePhase: 'loading', workspaceError: null })
            const [current, recent] = await Promise.all([
                workspaceClient.getCurrent(),
                workspaceClient.listRecent()
            ])

            if (recent.ok) {
                set({ recent: recent.data.recent, recentPhase: 'ready', recentError: null })
            } else {
                set({
                    recent: [],
                    recentPhase: 'error',
                    recentError: toStoreError(recent.error)
                })
            }

            if (!current.ok) {
                set({
                    workspacePhase: 'error',
                    workspaceError: toStoreError(current.error)
                })
                return
            }

            await get().applyWorkspaceChange(current.data.workspace)
        },

        async resync() {
            const current = await workspaceClient.getCurrent()
            if (!current.ok) return
            await get().applyWorkspaceChange(current.data.workspace)
        },

        async loadRecent() {
            if (recentPromise) return recentPromise
            recentPromise = (async () => {
                set({ recentPhase: 'loading' })
                const result = await workspaceClient.listRecent()
                if (!result.ok) {
                    set({
                        recentPhase: 'error',
                        recentError: toStoreError(result.error)
                    })
                    return
                }
                set({ recent: result.data.recent, recentPhase: 'ready', recentError: null })
            })().finally(() => {
                recentPromise = null
            })
            return recentPromise
        },

        async selectWorkspace() {
            if (get().isSelecting) return
            set({ isSelecting: true })
            try {
                const result = await workspaceClient.select()
                if (!result.ok) {
                    toast.error(workspaceErrorMessage(result.error.code))
                    return
                }
                if ('cancelled' in result.data) return
                await get().applyWorkspaceChange(result.data.workspace)
                await get().loadRecent()
            } finally {
                set({ isSelecting: false })
            }
        },

        async openRecent(id) {
            const result = await workspaceClient.openRecent(id)
            if (!result.ok) {
                toast.error(workspaceErrorMessage(result.error.code))
                await get().loadRecent()
                return
            }
            await get().applyWorkspaceChange(result.data.workspace)
            await get().loadRecent()
        },

        async removeRecent(id) {
            const result = await workspaceClient.removeRecent(id)
            if (!result.ok) {
                toast.error(workspaceErrorMessage(result.error.code))
                return
            }
            set((current) => ({ recent: current.recent.filter((item) => item.id !== id) }))
        },

        async closeWorkspace() {
            const result = await workspaceClient.close()
            if (!result.ok) {
                toast.error(workspaceErrorMessage(result.error.code))
                return
            }
            await get().applyWorkspaceChange(null)
            await get().loadRecent()
        },

        async applyWorkspaceChange(workspace) {
            const previous = get().workspace
            if (previous && workspace && previous.token === workspace.token) {
                set({ workspace })
                return
            }

            requestSerials.clear()
            directoryInFlight.clear()
            fileInFlight.clear()
            statusSerial += 1

            set({
                ...EMPTY_WORKSPACE_STATE,
                workspace,
                workspacePhase: workspace ? 'ready' : 'ready',
                workspaceError: null
            })

            if (!workspace) return
            await Promise.all([loadDirectory('', true), loadStatus()])
        },

        disposeSubscription() {
            unsubscribeWorkspace?.()
            unsubscribeWorkspace = null
        },

        async toggleDir(path) {
            if (!get().workspace || path.length === 0) return
            const isExpanded = get().expanded.includes(path)
            if (isExpanded) {
                set((state) => ({
                    expanded: state.expanded.filter((item) => item !== path)
                }))
                return
            }

            set((state) => ({ expanded: [...state.expanded, path] }))
            const directory = get().tree[path]
            if (!directory || directory.status === 'idle' || directory.status === 'error') {
                await loadDirectory(path, false)
            }
        },

        async retryDirectory(path) {
            if (!get().workspace) return
            await loadDirectory(path, true)
        },

        async refresh() {
            if (!get().workspace || get().isRefreshing) return
            set({ isRefreshing: true })
            try {
                const paths = ['', ...get().expanded]
                await Promise.all([
                    ...paths.map((path) => loadDirectory(path, true)),
                    get().checkOpenTabs(),
                    loadStatus()
                ])
                await get().loadRecent()
            } finally {
                set({ isRefreshing: false })
            }
        },

        async refreshOnFocus() {
            if (!get().workspace) return
            const paths = ['', ...get().expanded]
            await Promise.all([
                ...paths.map((path) => loadDirectory(path, true)),
                get().checkOpenTabs()
            ])
        },

        async openFile(path) {
            if (!get().workspace || path.length === 0) return
            // Click file từ FileTree luôn mở lại code panel kể cả khi người dùng đã ẩn thủ công.
            set({ codePanelCollapsed: false })
            const state = get()
            const existing = state.tabs.find((tab) => tab.path === path)
            if (existing) {
                set((current) => ({
                    activeTabPath: path,
                    selectedPath: path,
                    tabs: current.tabs.map((tab) =>
                        tab.path === path ? { ...tab, lastAccess: nextAccess() } : tab
                    )
                }))
                if (!existing.content && existing.status !== 'loading') await loadFile(path, false)
                return
            }

            let tabs = state.tabs
            if (tabs.length >= WORKSPACE_LIMITS.maxTabs) {
                const lruPath = leastRecentlyUsedPath(tabs)
                tabs = tabs.filter((tab) => tab.path !== lruPath)
            }

            const tab: WorkspaceTab = {
                path,
                name: fileNameFromPath(path),
                content: null,
                status: 'loading',
                error: null,
                version: null,
                stale: null,
                lastAccess: nextAccess()
            }

            set({
                tabs: [...tabs, tab],
                activeTabPath: path,
                selectedPath: path
            })
            await loadFile(path, false)
        },

        closeTab(path) {
            const state = get()
            if (!state.tabs.some((tab) => tab.path === path)) return
            const tabs = state.tabs.filter((tab) => tab.path !== path)
            const activeTabPath = nextActiveAfterClose(state.tabs, path, state.activeTabPath)
            set((state) => {
                const lineSelectionByPath = { ...state.lineSelectionByPath }
                delete lineSelectionByPath[path]
                return {
                    tabs,
                    activeTabPath,
                    selectedPath: activeTabPath,
                    lineSelectionByPath
                }
            })
        },

        activateTab(path) {
            if (!get().tabs.some((tab) => tab.path === path)) return
            set((state) => ({
                activeTabPath: path,
                selectedPath: path,
                tabs: state.tabs.map((tab) =>
                    tab.path === path ? { ...tab, lastAccess: nextAccess() } : tab
                )
            }))
        },

        async reloadTab(path) {
            if (!get().tabs.some((tab) => tab.path === path)) return
            await loadFile(path, true)
        },

        async checkOpenTabs() {
            const state = get()
            if (!state.workspace || state.isCheckingTabs || state.tabs.length === 0) return
            const token = state.workspace.token
            const files = state.tabs
                .filter((tab) => tab.version !== null)
                .map((tab) => ({
                    path: tab.path,
                    version: tab.version as NonNullable<WorkspaceTab['version']>
                }))
            if (files.length === 0) return

            set({ isCheckingTabs: true })
            try {
                const result = await workspaceClient.checkFiles({ token, files })
                if (get().workspace?.token !== token) return
                if (!result.ok) {
                    if (result.error.code === 'WORKSPACE_CHANGED') void get().resync()
                    return
                }

                const states = new Map(
                    result.data.results.map((item) => [item.path, item.state] as const)
                )
                set((current) => ({
                    tabs: current.tabs.map((tab) => {
                        const nextState = states.get(tab.path)
                        if (!nextState || nextState === 'unchanged') {
                            return tab.stale === null ? tab : { ...tab, stale: null }
                        }
                        const stale: TabStaleState = nextState === 'deleted' ? 'deleted' : 'changed'
                        return tab.stale === stale ? tab : { ...tab, stale }
                    })
                }))
            } finally {
                set({ isCheckingTabs: false })
            }
        },

        async setShowHidden(showHidden) {
            if (get().showHidden === showHidden) return
            set({ showHidden })
            const paths = ['', ...get().expanded]
            await Promise.all(paths.map((path) => loadDirectory(path, true)))
        },

        setSelectedPath(path) {
            set({ selectedPath: path })
        },

        setCodePanelCollapsed(collapsed) {
            set({ codePanelCollapsed: collapsed })
        },

        collapseCodePanel() {
            set({ codePanelCollapsed: true })
        },

        showCodePanel() {
            set({ codePanelCollapsed: false })
        },

        selectGutterLine(path, lineNumber, extend) {
            if (!Number.isInteger(lineNumber) || lineNumber < 1) return
            set((state) => {
                const current = state.lineSelectionByPath[path] ?? null
                let next: LineSelection | null
                if (current && current.startLine === lineNumber && current.endLine === lineNumber) {
                    next = null
                } else if (extend && current) {
                    next = {
                        startLine: Math.min(current.startLine, lineNumber),
                        endLine: Math.max(current.endLine, lineNumber)
                    }
                } else {
                    next = { startLine: lineNumber, endLine: lineNumber }
                }
                return {
                    lineSelectionByPath: { ...state.lineSelectionByPath, [path]: next }
                }
            })
        },

        setLineRange(path, startLine, endLine) {
            if (!Number.isInteger(startLine) || !Number.isInteger(endLine)) return
            if (startLine < 1 || endLine < startLine) return
            set((state) => ({
                lineSelectionByPath: {
                    ...state.lineSelectionByPath,
                    [path]: { startLine, endLine }
                }
            }))
        },

        clearLineSelection(path) {
            set((state) => ({
                lineSelectionByPath: { ...state.lineSelectionByPath, [path]: null }
            }))
        }
    }
})

/** Chọn tab đang mở. */
export const selectActiveTab = (state: WorkspaceState): WorkspaceTab | null =>
    state.tabs.find((tab) => tab.path === state.activeTabPath) ?? null

/** Chọn các tab theo thứ tự mở. */
export const selectWorkspaceTabs = (state: WorkspaceState): WorkspaceTab[] => state.tabs

/**
 * resetWorkspaceForTests
 *
 * Chức năng chính: đưa store và các bộ đếm/subscription về trạng thái ban đầu.
 */
export function resetWorkspaceForTests(): void {
    unsubscribeWorkspace?.()
    unsubscribeWorkspace = null
    requestSerials.clear()
    directoryInFlight.clear()
    fileInFlight.clear()
    recentPromise = null
    statusSerial = 0
    accessClock = 0
    useWorkspaceStore.setState({
        ...EMPTY_WORKSPACE_STATE,
        workspacePhase: 'idle',
        recent: [],
        recentPhase: 'idle',
        recentError: null,
        showHidden: false
    })
}

export type { DirEntry }
