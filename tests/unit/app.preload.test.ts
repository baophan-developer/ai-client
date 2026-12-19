import { contextBridge, ipcRenderer } from 'electron'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { AppApi } from '../../src/preload/types'

vi.mock('electron', () => ({
    contextBridge: { exposeInMainWorld: vi.fn() },
    ipcRenderer: { invoke: vi.fn(), on: vi.fn(), removeListener: vi.fn() }
}))

/** Import Preload index và trả `api` đã expose. */
async function importApi(): Promise<AppApi> {
    await import('../../src/preload/index')
    const exposed = vi.mocked(contextBridge.exposeInMainWorld).mock.calls[0]
    return exposed?.[1] as AppApi
}

/** Listener thật mà Preload đã gắn cho một kênh. */
function channelListener(channel: string): (event: unknown, payload: unknown) => void {
    const call = vi.mocked(ipcRenderer.on).mock.calls.find(([registered]) => registered === channel)
    if (!call) throw new Error(`no listener for ${channel}`)
    return call[1] as (event: unknown, payload: unknown) => void
}

describe('preload API surface (F8)', () => {
    beforeEach(() => {
        vi.resetModules()
        vi.clearAllMocks()
    })

    it('expose đúng các namespace đã review, không còn `stream`', async () => {
        const api = await importApi()

        expect(Object.keys(api).sort()).toEqual([
            'attachments',
            'chat',
            'commands',
            'connection',
            'credentials',
            'diagnostics',
            'external',
            'preferences',
            'sessions',
            'storage',
            'workspace'
        ])
        expect('stream' in api).toBe(false)
    })

    it('mỗi namespace chỉ có đúng các method đã review', async () => {
        const api = await importApi()

        expect(Object.keys(api.commands).sort()).toEqual(['onCommand'])
        expect(Object.keys(api.attachments).sort()).toEqual([
            'discard',
            'getConsentStatus',
            'getPreview',
            'prepare',
            'resetConsent'
        ])
        expect(Object.keys(api.diagnostics).sort()).toEqual(['report'])
        expect(Object.keys(api.external).sort()).toEqual(['open'])
        expect(Object.keys(api.chat).sort()).toEqual([
            'abort',
            'getActive',
            'onEvent',
            'retry',
            'send',
            'submit'
        ])
        expect(Object.keys(api.sessions).sort()).toEqual([
            'create',
            'delete',
            'get',
            'list',
            'onChanged',
            'rename'
        ])
        expect(Object.keys(api.workspace).sort()).toEqual([
            'checkFiles',
            'close',
            'getCurrent',
            'getStatus',
            'listDirectory',
            'listRecent',
            'onChanged',
            'openRecent',
            'readFile',
            'removeRecent',
            'select'
        ])
    })

    it('commands chỉ giao đúng `{ id }` đã validate, có unsubscribe', async () => {
        const api = await importApi()
        const received: unknown[] = []
        const unsubscribe = api.commands.onCommand((event) => received.push(event))
        const listener = channelListener('app:command')

        listener({ sender: 'main' }, { id: 'settings.open' })
        listener({ sender: 'main' }, { id: 'settings.open', extra: 'không được chuyển' })
        listener({ sender: 'main' }, { id: 'không-có-thật' })
        listener({ sender: 'main' }, null)

        expect(received).toEqual([{ id: 'settings.open' }, { id: 'settings.open' }])

        unsubscribe()
        expect(ipcRenderer.removeListener).toHaveBeenCalledWith('app:command', expect.any(Function))
    })

    it('diagnostics.report gọi đúng kênh với payload tối thiểu', async () => {
        const api = await importApi()
        const request = { kind: 'RENDER_ERROR' as const, errorId: 'err_1a2b3c4d' }

        void api.diagnostics.report(request)

        expect(ipcRenderer.invoke).toHaveBeenCalledWith('diagnostics:report', request)
    })

    it('attachments gọi đúng năm kênh và chuyển nguyên payload đã giới hạn', async () => {
        const api = await importApi()
        const request = {
            token: '11111111-1111-4111-8111-111111111111',
            path: 'src/a.ts',
            range: null
        }
        void api.attachments.prepare(request)
        void api.attachments.getPreview({ id: '22222222-2222-4222-8222-222222222222' })
        void api.attachments.discard({ id: '22222222-2222-4222-8222-222222222222' })
        void api.attachments.getConsentStatus()
        void api.attachments.resetConsent()

        expect(vi.mocked(ipcRenderer.invoke).mock.calls).toEqual([
            ['attachments:prepare', request],
            ['attachments:getPreview', { id: '22222222-2222-4222-8222-222222222222' }],
            ['attachments:discard', { id: '22222222-2222-4222-8222-222222222222' }],
            ['attachments:getConsentStatus'],
            ['attachments:resetConsent']
        ])
    })

    it('không expose `ipcRenderer` hay kênh tùy ý', async () => {
        const api = await importApi()

        expect('invoke' in api).toBe(false)
        expect('channel' in api).toBe(false)
        expect(typeof (api as unknown as { external: unknown }).external).toBe('object')
    })
})
