import { useCallback, useMemo, useState, type KeyboardEvent, type RefObject } from 'react'
import type { DirEntryKind } from '@/shared/types/workspace'
import { useWorkspaceStore } from '../store/workspace.store'
import type { TreeDirectoryState } from '../types/workspace.types'

/** Loại dòng chú thích (không phải treeitem). */
export type TreeNoteKind = 'loading' | 'error' | 'empty' | 'truncated'

/** Một dòng đang hiển thị trong cây (đã trải phẳng theo thứ tự DFS). */
export interface VisibleTreeRow {
    path: string
    name: string
    kind: DirEntryKind
    accessible: boolean
    ignored: boolean
    level: number
    parentPath: string
    expanded: boolean
    posInSet: number
    setSize: number
    isDirectory: boolean
    /** Có phải dòng chú thích trạng thái thư mục không (không focus/không tính ARIA). */
    note?: TreeNoteKind
}

/** Thu thập các dòng hiển thị từ tree state + expanded set. */
function collectRows(
    tree: Record<string, TreeDirectoryState>,
    expanded: readonly string[]
): VisibleTreeRow[] {
    const expandedSet = new Set(expanded)
    const rows: VisibleTreeRow[] = []

    function walk(directoryPath: string, level: number): void {
        const directory = tree[directoryPath]
        if (!directory) return
        const entries = directory.entries

        entries.forEach((entry, index) => {
            const path = directoryPath === '' ? entry.name : `${directoryPath}/${entry.name}`
            const isDirectory = entry.kind === 'directory' || entry.kind === 'link-directory'
            const isExpanded = isDirectory && entry.accessible && expandedSet.has(path)

            rows.push({
                path,
                name: entry.name,
                kind: entry.kind,
                accessible: entry.accessible,
                ignored: entry.ignored,
                level,
                parentPath: directoryPath,
                expanded: isExpanded,
                posInSet: index + 1,
                setSize: entries.length,
                isDirectory
            })

            if (isExpanded) walk(path, level + 1)
        })

        if (directory.status === 'loading' && entries.length === 0) {
            rows.push(noteRow(directoryPath, level, 'loading'))
        }
        if (directory.status === 'error') {
            rows.push(noteRow(directoryPath, level, 'error'))
        }
        if (directory.status === 'ready' && entries.length === 0) {
            rows.push(noteRow(directoryPath, level, 'empty'))
        }
        if (directory.status === 'ready' && directory.truncated) {
            rows.push(noteRow(directoryPath, level, 'truncated'))
        }
    }

    walk('', 1)
    return rows
}

/** Dòng chú thích trạng thái của một thư mục. */
function noteRow(directoryPath: string, level: number, note: TreeNoteKind): VisibleTreeRow {
    return {
        path: `${directoryPath || '::root'}::note-${note}`,
        name: '',
        kind: 'other',
        accessible: false,
        ignored: false,
        level,
        parentPath: directoryPath,
        expanded: false,
        posInSet: 0,
        setSize: 0,
        isDirectory: false,
        note
    }
}

/**
 * useFileTree
 *
 * Chức năng chính: dựng danh sách dòng hiển thị, roving focus và bàn phím ARIA tree.
 */
export function useFileTree(containerRef: RefObject<HTMLDivElement | null>): {
    rows: VisibleTreeRow[]
    tree: Record<string, TreeDirectoryState>
    expanded: readonly string[]
    selectedPath: string | null
    currentPath: string | null
    activateRow: (row: VisibleTreeRow) => void
    moveFocusTo: (row: VisibleTreeRow) => void
    handleKeyDown: (event: KeyboardEvent<HTMLDivElement>) => void
    retryDirectory: (path: string) => void
} {
    const tree = useWorkspaceStore((state) => state.tree)
    const expanded = useWorkspaceStore((state) => state.expanded)
    const selectedPath = useWorkspaceStore((state) => state.selectedPath)
    const toggleDir = useWorkspaceStore((state) => state.toggleDir)
    const openFile = useWorkspaceStore((state) => state.openFile)
    const setSelectedPath = useWorkspaceStore((state) => state.setSelectedPath)
    const retryDirectory = useWorkspaceStore((state) => state.retryDirectory)

    const [focusedPath, setFocusedPath] = useState<string | null>(null)
    const rows = useMemo(() => collectRows(tree, expanded), [tree, expanded])
    const navigableRows = useMemo(() => rows.filter((row) => !row.note), [rows])

    const currentPath = useMemo(() => {
        if (focusedPath !== null && navigableRows.some((row) => row.path === focusedPath)) {
            return focusedPath
        }
        if (selectedPath !== null && navigableRows.some((row) => row.path === selectedPath)) {
            return selectedPath
        }
        return navigableRows[0]?.path ?? null
    }, [focusedPath, navigableRows, selectedPath])

    const focusDomRow = useCallback(
        (path: string): void => {
            const container = containerRef.current
            if (!container) return
            const candidates = container.querySelectorAll<HTMLElement>('[data-tree-path]')
            for (const candidate of candidates) {
                if (candidate.dataset.treePath === path) {
                    candidate.focus()
                    return
                }
            }
        },
        [containerRef]
    )

    const moveFocusTo = useCallback(
        (row: VisibleTreeRow): void => {
            setFocusedPath(row.path)
            setSelectedPath(row.path)
            focusDomRow(row.path)
        },
        [focusDomRow, setSelectedPath]
    )

    const activateRow = useCallback(
        (row: VisibleTreeRow): void => {
            setFocusedPath(row.path)
            setSelectedPath(row.path)
            if (!row.accessible) return
            if (row.isDirectory) {
                void toggleDir(row.path)
            } else {
                void openFile(row.path)
            }
        },
        [openFile, setSelectedPath, toggleDir]
    )

    const handleKeyDown = useCallback(
        (event: KeyboardEvent<HTMLDivElement>): void => {
            if (navigableRows.length === 0) return
            const target = event.target as HTMLElement | null
            if (!target?.closest('[role="treeitem"]')) return

            const index = navigableRows.findIndex((row) => row.path === currentPath)
            const current = index >= 0 ? navigableRows[index] : undefined
            if (!current) return

            switch (event.key) {
                case 'ArrowDown': {
                    event.preventDefault()
                    const next = navigableRows[Math.min(navigableRows.length - 1, index + 1)]
                    if (next) moveFocusTo(next)
                    return
                }
                case 'ArrowUp': {
                    event.preventDefault()
                    const previous = navigableRows[Math.max(0, index - 1)]
                    if (previous) moveFocusTo(previous)
                    return
                }
                case 'Home': {
                    event.preventDefault()
                    const first = navigableRows[0]
                    if (first) moveFocusTo(first)
                    return
                }
                case 'End': {
                    event.preventDefault()
                    const last = navigableRows[navigableRows.length - 1]
                    if (last) moveFocusTo(last)
                    return
                }
                case 'ArrowRight': {
                    event.preventDefault()
                    if (!current.isDirectory || !current.accessible) return
                    if (!current.expanded) {
                        void toggleDir(current.path)
                        return
                    }
                    const currentRowIndex = rows.findIndex((row) => row.path === current.path)
                    const firstChild = rows
                        .slice(currentRowIndex + 1)
                        .find((row) => !row.note && row.parentPath === current.path)
                    if (firstChild) moveFocusTo(firstChild)
                    return
                }
                case 'ArrowLeft': {
                    event.preventDefault()
                    if (current.isDirectory && current.expanded && current.accessible) {
                        void toggleDir(current.path)
                        return
                    }
                    if (current.parentPath.length > 0) {
                        const parentRow = navigableRows.find(
                            (row) => row.path === current.parentPath
                        )
                        if (parentRow) moveFocusTo(parentRow)
                    }
                    return
                }
                case 'Enter':
                case ' ': {
                    event.preventDefault()
                    activateRow(current)
                    return
                }
                default:
                    return
            }
        },
        [activateRow, currentPath, moveFocusTo, navigableRows, rows, toggleDir]
    )

    return {
        rows,
        tree,
        expanded,
        selectedPath,
        currentPath,
        activateRow,
        moveFocusTo,
        handleKeyDown,
        retryDirectory: (path) => {
            void retryDirectory(path)
        }
    }
}
