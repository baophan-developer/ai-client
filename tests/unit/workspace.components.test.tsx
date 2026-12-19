import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { act } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { WorkspaceLayout } from '@/components/layout/WorkspaceLayout'
import { CodePanel, FileTree, WorkspaceExplorer, WorkspaceStatusBar } from '@/features/workspace'
import {
    resetWorkspaceForTests,
    useWorkspaceStore
} from '@/features/workspace/store/workspace.store'
import type { WorkspaceTab, TreeDirectoryState } from '@/features/workspace/types/workspace.types'
import { WORKSPACE_MESSAGES, WORKSPACE_VIEW } from '@/features/workspace/workspace.constants'
import type { DirEntry, FileContent, WorkspaceInfo } from '@/shared/types/workspace'
import { WORKSPACE_LIMITS } from '@/shared/constants/workspace.constants'
import { ATTACHMENT_MESSAGES } from '@/shared/constants/attachments.constants'
import { installMockApi } from '../mocks/api'

const INFO: WorkspaceInfo = {
    id: '11111111-1111-4111-8111-111111111111',
    token: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    name: 'project',
    displayPath: '…/project'
}

function entry(name: string, kind: DirEntry['kind'] = 'file', accessible = true): DirEntry {
    return { name, kind, accessible, ignored: false }
}

function directory(
    entries: DirEntry[] = [],
    status: TreeDirectoryState['status'] = 'ready',
    truncated = false
): TreeDirectoryState {
    return { status, entries, truncated, error: null }
}

function textContent(text: string, path = 'a.ts'): Extract<FileContent, { kind: 'text' }> {
    return {
        kind: 'text',
        text,
        language: path.endsWith('.ts') ? 'typescript' : 'plaintext',
        encoding: 'utf-8',
        lineEnding: 'lf',
        lineCount: text.length === 0 ? 0 : text.split(/\r\n|\r|\n/).length,
        sizeBytes: Buffer.byteLength(text, 'utf8'),
        truncated: false,
        version: { mtimeMs: 1, size: Buffer.byteLength(text, 'utf8') }
    }
}

function makeTab(options: Partial<WorkspaceTab> & { path: string }): WorkspaceTab {
    return {
        name: options.path.split('/').pop() ?? options.path,
        content: textContent('const a = 1', options.path),
        status: 'ready',
        error: null,
        version: { mtimeMs: 1, size: 11 },
        stale: null,
        lastAccess: 1,
        ...options
    }
}

describe('FileTree (ARIA + keyboard)', () => {
    let api: ReturnType<typeof installMockApi>

    beforeEach(() => {
        resetWorkspaceForTests()
        api = installMockApi()
    })

    function setTree(tree: Record<string, TreeDirectoryState>, expanded: string[] = []): void {
        useWorkspaceStore.setState({
            workspace: INFO,
            workspacePhase: 'ready',
            tree,
            expanded,
            selectedPath: null
        })
    }

    it('render tree/treeitem với ARIA và điều hướng bằng bàn phím', async () => {
        setTree({
            '': directory([
                entry('src', 'directory'),
                entry('a.ts'),
                entry('outside', 'link-file', false)
            ])
        })
        api.listDirectory.mockResolvedValue({
            ok: true,
            data: { entries: [entry('main.ts')], truncated: false }
        })

        render(<FileTree />)

        expect(
            screen.getByRole('tree', { name: WORKSPACE_MESSAGES.treeAriaLabel })
        ).toBeInTheDocument()
        const items = screen.getAllByRole('treeitem')
        expect(items).toHaveLength(3)
        expect(items[0]).toHaveAttribute('aria-level', '1')
        expect(items[0]).toHaveAttribute('aria-setsize', '3')
        expect(items[0]).toHaveAttribute('aria-posinset', '1')
        expect(items[0]).toHaveAttribute('aria-expanded', 'false')
        expect(items[2]).toHaveAttribute('aria-disabled', 'true')
        expect(items[2]).toHaveAttribute('title', WORKSPACE_MESSAGES.inaccessibleLink)

        fireEvent.keyDown(items[0] as HTMLElement, { key: 'ArrowDown' })
        expect(useWorkspaceStore.getState().selectedPath).toBe('a.ts')
        expect(document.activeElement?.textContent).toContain('a.ts')

        fireEvent.keyDown(document.activeElement as HTMLElement, { key: 'ArrowUp' })
        expect(useWorkspaceStore.getState().selectedPath).toBe('src')

        fireEvent.keyDown(document.activeElement as HTMLElement, { key: 'Enter' })
        await waitFor(() => {
            expect(screen.getByText('main.ts')).toBeInTheDocument()
        })
        expect(useWorkspaceStore.getState().expanded).toEqual(['src'])
        const expandedRow = screen.getByRole('treeitem', { name: /src/ })
        expect(expandedRow).toHaveAttribute('aria-expanded', 'true')

        fireEvent.keyDown(expandedRow, { key: 'ArrowRight' })
        expect(document.activeElement?.textContent).toContain('main.ts')
    })

    it('tên HTML-like hiện dạng văn bản, không tạo phần tử HTML', () => {
        const hostile = '<img src=x onerror=alert(1)>'
        setTree({ '': directory([entry(hostile)]) })
        const { container } = render(<FileTree />)

        expect(screen.getByText(hostile)).toBeInTheDocument()
        expect(container.querySelector('img')).toBeNull()
    })

    it('hiện lỗi thư mục kèm nút Thử lại', async () => {
        setTree({ '': { status: 'error', entries: [], truncated: false, error: null } })
        api.listDirectory.mockResolvedValue({
            ok: true,
            data: { entries: [entry('ok.ts')], truncated: false }
        })

        render(<FileTree />)
        expect(screen.getByText(WORKSPACE_MESSAGES.loadErrorTitle)).toBeInTheDocument()
        await userEvent.click(screen.getByRole('button', { name: /Thử lại/ }))
        await waitFor(() => expect(screen.getByText('ok.ts')).toBeInTheDocument())
    })
})

describe('WorkspaceExplorer', () => {
    let api: ReturnType<typeof installMockApi>

    beforeEach(() => {
        resetWorkspaceForTests()
        api = installMockApi()
    })

    it('empty state có nút chọn thư mục và recents (đánh dấu unavailable, xóa được)', async () => {
        useWorkspaceStore.setState({
            workspace: null,
            workspacePhase: 'ready',
            recentPhase: 'ready',
            recent: [
                {
                    id: '22222222-2222-4222-8222-222222222222',
                    name: 'old-project',
                    displayPath: '…/old-project',
                    lastOpenedAt: '2026-01-02T03:04:05.000Z',
                    available: false
                }
            ]
        })
        api.selectWorkspace.mockResolvedValue({ ok: true, data: { cancelled: true } })

        render(<WorkspaceExplorer />)

        expect(screen.getByText(WORKSPACE_MESSAGES.noWorkspaceTitle)).toBeInTheDocument()
        expect(
            screen.getByRole('button', { name: WORKSPACE_MESSAGES.selectFolder })
        ).toBeInTheDocument()
        expect(screen.getAllByText(/old-project/).length).toBeGreaterThan(0)
        expect(
            screen.getByText(new RegExp(WORKSPACE_MESSAGES.recentUnavailable))
        ).toBeInTheDocument()
        expect(
            screen.getByRole('button', { name: /old-project.*Không còn khả dụng/ })
        ).toBeDisabled()

        await userEvent.click(screen.getByRole('button', { name: /Chọn thư mục làm việc/ }))
        expect(api.selectWorkspace).toHaveBeenCalledTimes(1)

        await userEvent.click(
            screen.getByRole('button', { name: WORKSPACE_MESSAGES.removeRecent('old-project') })
        )
        expect(api.removeRecentWorkspace).toHaveBeenCalledTimes(1)
    })

    it('menu workspace có đổi thư mục, toggle ẩn, refresh, đóng', async () => {
        useWorkspaceStore.setState({
            workspace: INFO,
            workspacePhase: 'ready',
            tree: { '': directory([entry('a.ts')]) },
            recent: []
        })
        api.listDirectory.mockResolvedValue({ ok: true, data: { entries: [], truncated: false } })

        render(<WorkspaceExplorer />)
        await userEvent.click(screen.getByRole('button', { name: /Tùy chọn thư mục làm việc/ }))
        expect(
            screen.getByRole('dialog', { name: WORKSPACE_MESSAGES.workspaceMenu })
        ).toBeInTheDocument()
        expect(
            screen.getByRole('button', { name: WORKSPACE_MESSAGES.openAnother })
        ).toBeInTheDocument()
        expect(screen.getByRole('button', { name: WORKSPACE_MESSAGES.refresh })).toBeInTheDocument()
        expect(
            screen.getByRole('button', { name: WORKSPACE_MESSAGES.closeWorkspace })
        ).toBeInTheDocument()
        expect(
            screen.getByRole('menuitemcheckbox', { name: WORKSPACE_MESSAGES.showHidden })
        ).toHaveAttribute('aria-checked', 'false')

        await userEvent.click(
            screen.getByRole('menuitemcheckbox', { name: WORKSPACE_MESSAGES.showHidden })
        )
        await waitFor(() =>
            expect(api.listDirectory).toHaveBeenCalledWith(
                expect.objectContaining({ showHidden: true })
            )
        )
    })
})

describe('CodePanel / FileViewer / FileTabs', () => {
    let api: ReturnType<typeof installMockApi>

    beforeEach(() => {
        resetWorkspaceForTests()
        api = installMockApi()
        Object.defineProperty(navigator, 'clipboard', {
            configurable: true,
            value: { writeText: vi.fn().mockResolvedValue(undefined) }
        })
    })

    function setTabs(tabs: WorkspaceTab[], active = tabs[0]?.path ?? null): void {
        useWorkspaceStore.setState({
            workspace: INFO,
            workspacePhase: 'ready',
            tabs,
            activeTabPath: active,
            contentCache: {}
        })
    }

    it('hiển thị tab trùng tên kèm thư mục cha, ARIA tab và viewer text/gutter/copy', async () => {
        const first = makeTab({
            path: 'a/index.ts',
            content: textContent('const a = 1\nconst b = 2', 'a/index.ts')
        })
        const second = makeTab({
            path: 'b/index.ts',
            content: textContent('const c = 3', 'b/index.ts')
        })
        setTabs([first, second], first.path)

        render(<CodePanel />)
        expect(screen.getAllByRole('tab')).toHaveLength(2)
        expect(screen.getByRole('tab', { name: 'a/index.ts' })).toHaveAttribute(
            'aria-selected',
            'true'
        )
        expect(screen.getByRole('tab', { name: 'b/index.ts' })).toHaveAttribute(
            'aria-selected',
            'false'
        )
        expect(screen.getByText('const a = 1')).toBeInTheDocument()
        expect(screen.getByText('const b = 2')).toBeInTheDocument()
        expect(screen.getByLabelText(WORKSPACE_MESSAGES.viewerAriaLabel)).toHaveClass(
            'text-on-surface'
        )

        const gutter = screen.getByRole('button', { name: ATTACHMENT_MESSAGES.lineLabel(1) })
        expect(gutter).toHaveAttribute('aria-pressed', 'false')
        expect(gutter).toHaveClass('select-none')

        const writeText = vi.mocked(navigator.clipboard.writeText)
        await userEvent.click(screen.getByRole('button', { name: WORKSPACE_MESSAGES.copyContent }))
        expect(writeText).toHaveBeenCalledWith('const a = 1\nconst b = 2')

        fireEvent.keyDown(screen.getByRole('tab', { name: 'a/index.ts' }), { key: 'ArrowRight' })
        expect(useWorkspaceStore.getState().activeTabPath).toBe('b/index.ts')
    })

    it('banner partial/changed/deleted, reload và placeholder binary/unsupported', async () => {
        const partial = makeTab({
            path: 'big.ts',
            content: { ...textContent('x', 'big.ts'), truncated: true }
        })
        api.readWorkspaceFile.mockResolvedValue({
            ok: true,
            data: textContent('reloaded', 'big.ts')
        })
        setTabs([{ ...partial, stale: 'changed' }])
        const { rerender } = render(<CodePanel />)
        expect(screen.getByText(WORKSPACE_MESSAGES.partialBanner)).toBeInTheDocument()
        expect(screen.getByText(WORKSPACE_MESSAGES.changedBanner)).toBeInTheDocument()

        await userEvent.click(
            screen.getAllByRole('button', { name: WORKSPACE_MESSAGES.reload })[0] as HTMLElement
        )
        await waitFor(() => expect(api.readWorkspaceFile).toHaveBeenCalledTimes(1))

        setTabs([
            makeTab({
                path: 'binary.bin',
                content: { kind: 'binary', sizeBytes: 10, version: { mtimeMs: 1, size: 10 } }
            })
        ])
        rerender(<CodePanel />)
        expect(screen.getByText(WORKSPACE_MESSAGES.binaryTitle)).toBeInTheDocument()

        setTabs([
            makeTab({
                path: 'legacy.txt',
                content: {
                    kind: 'unsupported-encoding',
                    sizeBytes: 10,
                    version: { mtimeMs: 1, size: 10 }
                }
            })
        ])
        rerender(<CodePanel />)
        expect(screen.getByText(WORKSPACE_MESSAGES.unsupportedEncodingTitle)).toBeInTheDocument()
    })

    it('file lớn dùng cửa sổ dòng; dòng quá dài có marker', () => {
        const huge = Array.from(
            { length: WORKSPACE_LIMITS.virtualizeAfterLines + 50 },
            (_, i) => `line ${i}`
        ).join('\n')
        setTabs([
            makeTab({
                path: 'huge.txt',
                content: { ...textContent(huge, 'huge.txt'), language: 'plaintext' }
            })
        ])
        const { container, unmount } = render(<CodePanel />)
        const renderedRows = container.querySelectorAll('[data-line-row]').length
        expect(renderedRows).toBeLessThan(WORKSPACE_LIMITS.virtualizeAfterLines)
        expect(renderedRows).toBeGreaterThan(0)
        unmount()

        const longLine = 'x'.repeat(WORKSPACE_VIEW.maxDisplayedLineChars + 5)
        setTabs([
            makeTab({
                path: 'long.txt',
                content: { ...textContent(longLine, 'long.txt'), language: 'plaintext' }
            })
        ])
        render(<CodePanel />)
        expect(screen.getByText(WORKSPACE_MESSAGES.longLine)).toBeInTheDocument()
    })
})

describe('WorkspaceLayout + status bar', () => {
    let api: ReturnType<typeof installMockApi>

    beforeEach(() => {
        resetWorkspaceForTests()
        api = installMockApi()
        Object.defineProperty(window, 'innerWidth', {
            configurable: true,
            writable: true,
            value: 1280
        })
    })

    function renderLayout(): void {
        useWorkspaceStore.setState({
            workspace: INFO,
            workspacePhase: 'ready',
            tree: { '': directory([entry('a.ts')]) },
            status: {
                branch: { name: 'main', detached: false },
                fileCount: { count: 3, complete: true }
            },
            statusPhase: 'ready'
        })
        render(
            <MemoryRouter initialEntries={['/']}>
                <Routes>
                    <Route element={<WorkspaceLayout />}>
                        <Route index element={<div>chat content</div>} />
                    </Route>
                </Routes>
            </MemoryRouter>
        )
    }

    it('splitter đổi width bằng bàn phím; collapse/show thanh bên', async () => {
        renderLayout()
        const splitter = screen.getByRole('separator', {
            name: WORKSPACE_MESSAGES.resizeLeft
        })
        expect(splitter).toHaveAttribute('aria-orientation', 'vertical')
        expect(splitter).toHaveAttribute('aria-valuemin', '240')
        expect(splitter).toHaveAttribute('aria-valuenow', '256')

        fireEvent.keyDown(splitter, { key: 'ArrowRight' })
        expect(splitter).toHaveAttribute('aria-valuenow', '272')
        fireEvent.keyDown(splitter, { key: 'Home' })
        expect(splitter).toHaveAttribute('aria-valuenow', '240')
        fireEvent.keyDown(splitter, { key: 'End' })
        expect(splitter).toHaveAttribute('aria-valuenow', '420')

        await userEvent.click(screen.getByRole('button', { name: WORKSPACE_MESSAGES.collapseLeft }))
        expect(
            screen.getByRole('button', { name: WORKSPACE_MESSAGES.showLeft })
        ).toBeInTheDocument()
        await userEvent.click(screen.getByRole('button', { name: WORKSPACE_MESSAGES.showLeft }))
        expect(
            screen.getByRole('button', { name: WORKSPACE_MESSAGES.collapseLeft })
        ).toBeInTheDocument()
    })

    it('explorer nằm cạnh code panel và có splitter riêng', () => {
        renderLayout()
        const explorerSplitter = screen.getByRole('separator', {
            name: WORKSPACE_MESSAGES.resizeExplorer
        })
        expect(explorerSplitter).toHaveAttribute('aria-valuemin', '200')
        expect(explorerSplitter).toHaveAttribute('aria-valuenow', '232')
        fireEvent.keyDown(explorerSplitter, { key: 'ArrowLeft' })
        expect(explorerSplitter).toHaveAttribute('aria-valuenow', '248')

        act(() => {
            useWorkspaceStore.setState({
                tabs: [makeTab({ path: 'a.ts' })],
                activeTabPath: 'a.ts'
            })
        })
        const explorer = screen.getByRole('region', { name: WORKSPACE_MESSAGES.explorerTitle })
        const codePanel = screen.getByRole('region', { name: WORKSPACE_MESSAGES.codePanelTitle })
        expect(
            explorer.compareDocumentPosition(codePanel) & Node.DOCUMENT_POSITION_FOLLOWING
        ).toBeTruthy()
    })

    it('code panel ẩn khi chưa có tab, hiện khi có tab, overlay khi cửa sổ hẹp', () => {
        renderLayout()
        expect(
            screen.queryByRole('region', { name: WORKSPACE_MESSAGES.codePanelTitle })
        ).not.toBeInTheDocument()

        act(() => {
            useWorkspaceStore.setState({
                tabs: [makeTab({ path: 'a.ts' })],
                activeTabPath: 'a.ts'
            })
        })
        expect(
            screen.getByRole('region', { name: WORKSPACE_MESSAGES.codePanelTitle })
        ).toBeInTheDocument()
        expect(
            screen.getByRole('separator', { name: WORKSPACE_MESSAGES.resizeRight })
        ).toBeInTheDocument()

        const splitter = screen.getByRole('separator', {
            name: WORKSPACE_MESSAGES.resizeRight
        })
        expect(splitter).toHaveAttribute('aria-valuenow', '340')
        // Vạch nằm bên trái code panel: kéo/phím sang trái làm panel rộng ra.
        fireEvent.keyDown(splitter, { key: 'ArrowLeft' })
        expect(splitter).toHaveAttribute('aria-valuenow', '356')
        fireEvent.keyDown(splitter, { key: 'ArrowRight' })
        expect(splitter).toHaveAttribute('aria-valuenow', '340')

        fireEvent.pointerDown(splitter, { pointerId: 1, clientX: 900 })
        fireEvent.pointerMove(splitter, { pointerId: 1, clientX: 880 })
        fireEvent.pointerUp(splitter, { pointerId: 1, clientX: 880 })
        expect(splitter).toHaveAttribute('aria-valuenow', '360')
        fireEvent.pointerDown(splitter, { pointerId: 1, clientX: 880 })
        fireEvent.pointerMove(splitter, { pointerId: 1, clientX: 900 })
        fireEvent.pointerUp(splitter, { pointerId: 1, clientX: 900 })
        expect(splitter).toHaveAttribute('aria-valuenow', '340')

        act(() => {
            window.innerWidth = 1000
            window.dispatchEvent(new Event('resize'))
        })
        expect(
            screen.getByRole('region', { name: WORKSPACE_MESSAGES.codePanelTitle })
        ).toBeInTheDocument()
        expect(
            screen.queryByRole('separator', { name: WORKSPACE_MESSAGES.resizeRight })
        ).not.toBeInTheDocument()
    })

    it('click file trong FileTree sẽ mở lại code panel nếu đang bị ẩn', async () => {
        api.readWorkspaceFile.mockResolvedValue({
            ok: true,
            data: textContent('const a = 1', 'a.ts')
        })
        renderLayout()

        await userEvent.click(await screen.findByRole('treeitem', { name: /a\.ts/ }))
        expect(
            await screen.findByRole('region', { name: WORKSPACE_MESSAGES.codePanelTitle })
        ).toBeInTheDocument()

        await userEvent.click(
            screen.getByRole('button', { name: WORKSPACE_MESSAGES.hideCodePanel })
        )
        expect(
            screen.queryByRole('region', { name: WORKSPACE_MESSAGES.codePanelTitle })
        ).not.toBeInTheDocument()

        await userEvent.click(screen.getByRole('treeitem', { name: /a\.ts/ }))
        expect(
            await screen.findByRole('region', { name: WORKSPACE_MESSAGES.codePanelTitle })
        ).toBeInTheDocument()
        expect(useWorkspaceStore.getState().codePanelCollapsed).toBe(false)
    })

    it('thanh trạng thái hiển thị branch, số tệp, ngôn ngữ/encoding/line count', () => {
        useWorkspaceStore.setState({
            workspace: INFO,
            tabs: [makeTab({ path: 'a.ts', content: textContent('a\nb') })],
            activeTabPath: 'a.ts',
            status: {
                branch: { name: 'feat/x', detached: false },
                fileCount: { count: 12, complete: true }
            }
        })
        render(<WorkspaceStatusBar />)

        expect(screen.getByText('feat/x')).toBeInTheDocument()
        expect(screen.getByText('12 tệp')).toBeInTheDocument()
        expect(screen.getByText(/TypeScript/)).toBeInTheDocument()
        expect(screen.getByText(/UTF-8/)).toBeInTheDocument()
        expect(screen.getByText(/2 dòng/)).toBeInTheDocument()
        expect(document.body.textContent).not.toContain('C:\\')
    })

    it('đóng workspace rồi mở lại và click file vẫn mở tab/code panel', async () => {
        api.selectWorkspace.mockResolvedValue({ ok: true, data: { workspace: INFO } })
        api.listDirectory.mockResolvedValue({
            ok: true,
            data: { entries: [entry('a.ts')], truncated: false }
        })
        api.readWorkspaceFile.mockResolvedValue({
            ok: true,
            data: textContent('const reopened = 1', 'a.ts')
        })
        renderLayout()

        await userEvent.click(screen.getByRole('button', { name: /Tùy chọn thư mục làm việc/ }))
        await userEvent.click(
            screen.getByRole('button', { name: WORKSPACE_MESSAGES.closeWorkspace })
        )
        expect(await screen.findByText(WORKSPACE_MESSAGES.noWorkspaceTitle)).toBeInTheDocument()
        expect(screen.queryByRole('treeitem')).not.toBeInTheDocument()

        await userEvent.click(screen.getByRole('button', { name: WORKSPACE_MESSAGES.selectFolder }))
        const fileItem = await screen.findByRole('treeitem', { name: /a\.ts/ })
        await userEvent.click(fileItem)
        await waitFor(() => expect(api.readWorkspaceFile).toHaveBeenCalledTimes(1))
        expect(
            await screen.findByRole('region', { name: WORKSPACE_MESSAGES.codePanelTitle })
        ).toBeInTheDocument()
    })
})
