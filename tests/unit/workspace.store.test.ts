import { beforeEach, describe, expect, it } from 'vitest'
import type {
    DirEntry,
    FileContent,
    ListDirectoryData,
    WorkspaceInfo
} from '@/shared/types/workspace'
import type { Result } from '@/shared/types/result'
import {
    resetWorkspaceForTests,
    useWorkspaceStore
} from '@/features/workspace/store/workspace.store'
import { WORKSPACE_LIMITS } from '@/shared/constants/workspace.constants'
import { installMockApi } from '../mocks/api'

const INFO_A: WorkspaceInfo = {
    id: '11111111-1111-4111-8111-111111111111',
    token: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    name: 'workspace-a',
    displayPath: '…/workspace-a'
}
const INFO_B: WorkspaceInfo = {
    id: '22222222-2222-4222-8222-222222222222',
    token: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
    name: 'workspace-b',
    displayPath: '…/workspace-b'
}

function entry(name: string, kind: DirEntry['kind'] = 'file'): DirEntry {
    return { name, kind, accessible: true, ignored: false }
}

function textContent(text: string, path: string): FileContent {
    return {
        kind: 'text',
        text,
        language: path.endsWith('.ts') ? 'typescript' : 'plaintext',
        encoding: 'utf-8',
        lineEnding: 'none',
        lineCount: text.length === 0 ? 0 : 1,
        sizeBytes: Buffer.byteLength(text, 'utf8'),
        truncated: false,
        version: { mtimeMs: 1, size: Buffer.byteLength(text, 'utf8') }
    }
}

function createDeferred<T>(): {
    promise: Promise<T>
    resolve: (value: T) => void
} {
    let resolve!: (value: T) => void
    const promise = new Promise<T>((res) => {
        resolve = res
    })
    return { promise, resolve }
}

describe('workspace store (F9)', () => {
    let api: ReturnType<typeof installMockApi>

    beforeEach(() => {
        resetWorkspaceForTests()
        api = installMockApi()
        api.listDirectory.mockResolvedValue({ ok: true, data: { entries: [], truncated: false } })
        api.getWorkspaceStatus.mockResolvedValue({
            ok: true,
            data: {
                branch: { name: 'main', detached: false },
                fileCount: { count: 2, complete: true }
            }
        })
    })

    async function setupWorkspace(info = INFO_A): Promise<void> {
        api.getCurrentWorkspace.mockResolvedValue({ ok: true, data: { workspace: info } })
        await useWorkspaceStore.getState().init()
    }

    it('init không workspace: ready, có recent, một subscription duy nhất', async () => {
        await useWorkspaceStore.getState().init()

        expect(useWorkspaceStore.getState().workspace).toBeNull()
        expect(useWorkspaceStore.getState().workspacePhase).toBe('ready')
        expect(useWorkspaceStore.getState().recentPhase).toBe('ready')
        expect(api.onWorkspaceChanged).toHaveBeenCalledTimes(1)
        expect(api.workspaceListenerCount()).toBe(1)

        await useWorkspaceStore.getState().init()
        expect(api.onWorkspaceChanged).toHaveBeenCalledTimes(1)
        expect(api.workspaceListenerCount()).toBe(1)

        useWorkspaceStore.getState().disposeSubscription()
        expect(api.workspaceListenerCount()).toBe(0)
    })

    it('init có workspace tải root + status; chọn workspace mới xóa state cũ', async () => {
        api.listDirectory.mockResolvedValueOnce({
            ok: true,
            data: { entries: [entry('src', 'directory'), entry('a.ts')], truncated: false }
        })
        await setupWorkspace(INFO_A)

        const state = useWorkspaceStore.getState()
        expect(state.workspace).toEqual(INFO_A)
        expect(state.tree['']).toMatchObject({
            status: 'ready',
            entries: [entry('src', 'directory'), entry('a.ts')]
        })
        expect(state.status?.branch?.name).toBe('main')
        expect(api.listDirectory).toHaveBeenCalledWith({
            token: INFO_A.token,
            path: '',
            showHidden: false
        })

        await useWorkspaceStore.getState().applyWorkspaceChange(INFO_B)
        expect(useWorkspaceStore.getState().workspace).toEqual(INFO_B)
        expect(useWorkspaceStore.getState().tabs).toEqual([])
        expect(useWorkspaceStore.getState().expanded).toEqual([])
    })

    it('select/openRecent/close gọi đúng API và cập nhật store', async () => {
        api.selectWorkspace.mockResolvedValue({
            ok: true,
            data: { workspace: INFO_A }
        })
        await useWorkspaceStore.getState().selectWorkspace()
        expect(api.selectWorkspace).toHaveBeenCalledTimes(1)
        expect(useWorkspaceStore.getState().workspace).toEqual(INFO_A)
        expect(useWorkspaceStore.getState().isSelecting).toBe(false)

        api.selectWorkspace.mockResolvedValue({ ok: true, data: { cancelled: true } })
        await useWorkspaceStore.getState().selectWorkspace()
        expect(useWorkspaceStore.getState().workspace).toEqual(INFO_A)

        api.openRecentWorkspace.mockResolvedValue({
            ok: true,
            data: { workspace: INFO_B }
        })
        await useWorkspaceStore.getState().openRecent(INFO_B.id)
        expect(useWorkspaceStore.getState().workspace).toEqual(INFO_B)

        await useWorkspaceStore.getState().closeWorkspace()
        expect(useWorkspaceStore.getState().workspace).toBeNull()
        expect(useWorkspaceStore.getState().tabs).toEqual([])
    })

    it('response của workspace cũ bị bỏ qua (stale token)', async () => {
        const oldDeferred = createDeferred<Result<ListDirectoryData>>()
        const newDeferred = createDeferred<Result<ListDirectoryData>>()
        api.listDirectory
            .mockReturnValueOnce(oldDeferred.promise)
            .mockReturnValueOnce(newDeferred.promise)

        const oldChange = useWorkspaceStore.getState().applyWorkspaceChange(INFO_A)
        const newChange = useWorkspaceStore.getState().applyWorkspaceChange(INFO_B)

        oldDeferred.resolve({
            ok: true,
            data: { entries: [entry('old.txt')], truncated: false }
        })
        newDeferred.resolve({
            ok: true,
            data: { entries: [entry('new.txt')], truncated: false }
        })
        await Promise.all([oldChange, newChange])

        expect(useWorkspaceStore.getState().workspace).toEqual(INFO_B)
        expect(useWorkspaceStore.getState().tree[''].entries.map((item) => item.name)).toEqual([
            'new.txt'
        ])
    })

    it('toggleDir tải lazy và đổi showHidden liệt kê lại root/expanded', async () => {
        api.listDirectory.mockImplementation(async ({ path, showHidden }) => ({
            ok: true,
            data: {
                entries:
                    path === ''
                        ? [entry('src', 'directory')]
                        : showHidden
                          ? [entry('.env'), entry('main.ts')]
                          : [entry('main.ts')],
                truncated: false
            }
        }))
        await setupWorkspace()

        await useWorkspaceStore.getState().toggleDir('src')
        expect(useWorkspaceStore.getState().expanded).toEqual(['src'])
        expect(useWorkspaceStore.getState().tree.src).toMatchObject({
            status: 'ready',
            entries: [entry('main.ts')]
        })
        expect(api.listDirectory).toHaveBeenCalledWith({
            token: INFO_A.token,
            path: 'src',
            showHidden: false
        })

        await useWorkspaceStore.getState().setShowHidden(true)
        expect(api.listDirectory).toHaveBeenCalledWith({
            token: INFO_A.token,
            path: 'src',
            showHidden: true
        })
        expect(useWorkspaceStore.getState().tree.src.entries.map((item) => item.name)).toContain(
            '.env'
        )

        await useWorkspaceStore.getState().toggleDir('src')
        expect(useWorkspaceStore.getState().expanded).toEqual([])
    })

    it('openFile dedupe, cache bounded, tabs/LRU và đóng tab chọn neighbor', async () => {
        const pending = createDeferred<Result<FileContent>>()
        api.readWorkspaceFile.mockReturnValueOnce(pending.promise)
        await setupWorkspace()
        useWorkspaceStore.setState({ codePanelCollapsed: true })

        const first = useWorkspaceStore.getState().openFile('a.ts')
        const second = useWorkspaceStore.getState().openFile('a.ts')
        expect(api.readWorkspaceFile).toHaveBeenCalledTimes(1)
        pending.resolve({ ok: true, data: textContent('const a = 1', 'a.ts') })
        await Promise.all([first, second])

        expect(useWorkspaceStore.getState().tabs).toHaveLength(1)
        expect(useWorkspaceStore.getState().codePanelCollapsed).toBe(false)
        expect(useWorkspaceStore.getState().activeTabPath).toBe('a.ts')
        expect(useWorkspaceStore.getState().tabs[0]?.content).toMatchObject({
            kind: 'text',
            text: 'const a = 1'
        })

        api.readWorkspaceFile.mockImplementation(async ({ path }) => ({
            ok: true,
            data: textContent(`content ${path}`, path)
        }))

        for (let index = 1; index <= WORKSPACE_LIMITS.maxTabs; index += 1) {
            await useWorkspaceStore.getState().openFile(`file-${index}.ts`)
        }
        expect(useWorkspaceStore.getState().tabs).toHaveLength(WORKSPACE_LIMITS.maxTabs)

        // Cập nhật truy cập f2..f8 để f1 thành tab ít được dùng nhất; mở f9 → f1 bị đóng.
        for (let index = 2; index <= WORKSPACE_LIMITS.maxTabs; index += 1) {
            await useWorkspaceStore.getState().openFile(`file-${index}.ts`)
        }
        await useWorkspaceStore.getState().openFile('file-9.ts')
        const paths = useWorkspaceStore.getState().tabs.map((tab) => tab.path)
        expect(paths).not.toContain('file-1.ts')
        expect(paths).toContain('file-2.ts')
        expect(paths).toContain('file-9.ts')

        // Đóng tab active chọn tab bên phải (tab kế tiếp trong thứ tự mở).
        await useWorkspaceStore.getState().openFile('file-4.ts')
        const activeBefore = useWorkspaceStore.getState().activeTabPath
        const activeIndex = useWorkspaceStore
            .getState()
            .tabs.findIndex((tab) => tab.path === activeBefore)
        const rightNeighbor = useWorkspaceStore.getState().tabs[activeIndex + 1]?.path
        expect(rightNeighbor).toBeTruthy()
        if (activeBefore) useWorkspaceStore.getState().closeTab(activeBefore)
        expect(useWorkspaceStore.getState().activeTabPath).toBe(rightNeighbor)

        const before = useWorkspaceStore.getState().tabs
        for (const tab of [...before]) useWorkspaceStore.getState().closeTab(tab.path)
        expect(useWorkspaceStore.getState().tabs).toEqual([])
        expect(useWorkspaceStore.getState().activeTabPath).toBeNull()
    })

    it('checkOpenTabs đánh dấu changed/deleted và reloadTab gọi lại', async () => {
        api.readWorkspaceFile.mockImplementation(async ({ path }) => ({
            ok: true,
            data: textContent('x', path)
        }))
        await setupWorkspace()
        await useWorkspaceStore.getState().openFile('a.ts')
        await useWorkspaceStore.getState().openFile('b.ts')

        api.checkWorkspaceFiles.mockResolvedValue({
            ok: true,
            data: {
                results: [
                    { path: 'a.ts', state: 'changed' },
                    { path: 'b.ts', state: 'deleted' }
                ]
            }
        })
        await useWorkspaceStore.getState().checkOpenTabs()
        expect(useWorkspaceStore.getState().tabs.find((tab) => tab.path === 'a.ts')?.stale).toBe(
            'changed'
        )
        expect(useWorkspaceStore.getState().tabs.find((tab) => tab.path === 'b.ts')?.stale).toBe(
            'deleted'
        )

        const before = api.readWorkspaceFile.mock.calls.length
        await useWorkspaceStore.getState().reloadTab('a.ts')
        expect(api.readWorkspaceFile.mock.calls.length).toBe(before + 1)
        expect(useWorkspaceStore.getState().tabs.find((tab) => tab.path === 'a.ts')?.stale).toBe(
            null
        )
    })

    it('contentCache được giới hạn số lượng', async () => {
        api.readWorkspaceFile.mockImplementation(async ({ path }) => ({
            ok: true,
            data: textContent(path, path)
        }))
        await setupWorkspace()
        for (let index = 0; index < WORKSPACE_LIMITS.maxCachedFileContents + 4; index += 1) {
            const filePath = `f-${index}.ts`
            await useWorkspaceStore.getState().openFile(filePath)
            useWorkspaceStore.getState().closeTab(filePath)
        }
        expect(Object.keys(useWorkspaceStore.getState().contentCache).length).toBeLessThanOrEqual(
            WORKSPACE_LIMITS.maxCachedFileContents
        )
    })
})
