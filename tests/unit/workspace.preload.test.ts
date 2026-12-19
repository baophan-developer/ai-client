import { contextBridge, ipcRenderer } from 'electron'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { AppApi } from '../../src/preload/types'

vi.mock('electron', () => ({
    contextBridge: { exposeInMainWorld: vi.fn() },
    ipcRenderer: { invoke: vi.fn(), on: vi.fn(), removeListener: vi.fn() }
}))

const TOKEN = '11111111-1111-4111-8111-111111111111'
const WS_ID = '22222222-2222-4222-8222-222222222222'
const INFO = { id: WS_ID, token: TOKEN, name: 'project', displayPath: '~/project' }

async function importApi(): Promise<AppApi> {
    await import('../../src/preload/index')
    const exposed = vi.mocked(contextBridge.exposeInMainWorld).mock.calls[0]
    return exposed?.[1] as AppApi
}

describe('workspace preload bridge (F9)', () => {
    beforeEach(() => {
        vi.resetModules()
        vi.clearAllMocks()
    })

    it('mọi method gọi đúng kênh và payload tường minh', async () => {
        const api = await importApi()
        const invoke = vi.mocked(ipcRenderer.invoke)

        void api.workspace.getCurrent()
        void api.workspace.select()
        void api.workspace.openRecent({ id: WS_ID })
        void api.workspace.close()
        void api.workspace.listRecent()
        void api.workspace.removeRecent({ id: WS_ID })
        void api.workspace.listDirectory({ token: TOKEN, path: 'src', showHidden: true })
        void api.workspace.readFile({ token: TOKEN, path: 'src/a.ts' })
        void api.workspace.checkFiles({
            token: TOKEN,
            files: [{ path: 'a.txt', version: { mtimeMs: 1, size: 2 } }]
        })
        void api.workspace.getStatus({ token: TOKEN })

        expect(invoke.mock.calls).toEqual([
            ['workspace:getCurrent'],
            ['workspace:select'],
            ['workspace:openRecent', { id: WS_ID }],
            ['workspace:close'],
            ['workspace:listRecent'],
            ['workspace:removeRecent', { id: WS_ID }],
            ['workspace:listDirectory', { token: TOKEN, path: 'src', showHidden: true }],
            ['workspace:readFile', { token: TOKEN, path: 'src/a.ts' }],
            [
                'workspace:checkFiles',
                { token: TOKEN, files: [{ path: 'a.txt', version: { mtimeMs: 1, size: 2 } }] }
            ],
            ['workspace:getStatus', { token: TOKEN }]
        ])
    })

    it('onChanged chỉ giao payload đã validate, có unsubscribe và không tích lũy listener', async () => {
        const api = await importApi()
        const received: unknown[] = []
        const callback = (event: { workspace: unknown }): void => {
            received.push(event)
        }
        const unsubscribe = api.workspace.onChanged(callback)
        const listenerCall = vi
            .mocked(ipcRenderer.on)
            .mock.calls.find(([channel]) => channel === 'workspace:changed')
        expect(listenerCall).toBeTruthy()
        const listener = listenerCall?.[1] as (event: unknown, payload: unknown) => void

        listener({}, { workspace: INFO })
        listener({}, { workspace: null })
        listener({}, { workspace: INFO, extra: true })
        listener({}, { workspace: { ...INFO, token: 'bad' } })
        listener({}, null)

        expect(received).toEqual([{ workspace: INFO }, { workspace: null }])

        // Đăng ký cùng callback lần nữa không tạo listener mới.
        api.workspace.onChanged(callback)
        expect(
            vi
                .mocked(ipcRenderer.on)
                .mock.calls.filter(([channel]) => channel === 'workspace:changed')
        ).toHaveLength(1)

        unsubscribe()
        expect(ipcRenderer.removeListener).toHaveBeenCalledWith(
            'workspace:changed',
            expect.any(Function)
        )
    })
})
