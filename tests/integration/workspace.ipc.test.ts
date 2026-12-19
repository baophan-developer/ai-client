import type { IpcMainInvokeEvent } from 'electron'
import { BrowserWindow, ipcMain } from 'electron'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type {
    WorkspaceChangedEvent,
    WorkspaceInfo
} from '../../src/renderer/src/shared/types/workspace'

vi.mock('electron', () => ({
    ipcMain: { handle: vi.fn() },
    BrowserWindow: {
        getAllWindows: vi.fn(() => []),
        fromWebContents: vi.fn(() => null)
    }
}))

const serviceMock = vi.hoisted(() => ({
    getCurrent: vi.fn(),
    openPath: vi.fn(),
    openRecent: vi.fn(),
    close: vi.fn(),
    listRecent: vi.fn(),
    removeRecent: vi.fn(),
    listDirectory: vi.fn(),
    readFile: vi.fn(),
    checkFiles: vi.fn(),
    getStatus: vi.fn(),
    onChange: vi.fn()
}))

const dialogMock = vi.hoisted(() => ({
    showWorkspaceFolderDialog: vi.fn()
}))

vi.mock('@main/services/workspace/workspace.provider', () => ({
    getWorkspaceService: () => serviceMock,
    showWorkspaceFolderDialog: dialogMock.showWorkspaceFolderDialog
}))

import {
    handleWorkspaceCheckFiles,
    handleWorkspaceClose,
    handleWorkspaceGetCurrent,
    handleWorkspaceGetStatus,
    handleWorkspaceListDirectory,
    handleWorkspaceListRecent,
    handleWorkspaceOpenRecent,
    handleWorkspaceReadFile,
    handleWorkspaceRemoveRecent,
    handleWorkspaceSelect,
    registerWorkspaceIpc
} from '@main/ipc/workspace.ipc'
import { IPC } from '@main/ipc/channels'

const TOKEN = '11111111-1111-4111-8111-111111111111'
const WS_ID = '22222222-2222-4222-8222-222222222222'

const WORKSPACE: WorkspaceInfo = {
    id: WS_ID,
    token: TOKEN,
    name: 'project',
    displayPath: '~/project'
}

function createEvent(url: string | null): IpcMainInvokeEvent {
    return { senderFrame: url === null ? null : { url } } as unknown as IpcMainInvokeEvent
}

const trustedEvent = createEvent('file:///D:/app/out/renderer/index.html')

describe('workspace IPC (F9)', () => {
    beforeEach(() => {
        vi.clearAllMocks()
        serviceMock.getCurrent.mockReturnValue({ ok: true, data: { workspace: null } })
        serviceMock.openPath.mockResolvedValue({ ok: true, data: { workspace: WORKSPACE } })
        serviceMock.openRecent.mockResolvedValue({ ok: true, data: { workspace: WORKSPACE } })
        serviceMock.close.mockResolvedValue({ ok: true, data: {} })
        serviceMock.listRecent.mockResolvedValue({ ok: true, data: { recent: [] } })
        serviceMock.removeRecent.mockResolvedValue({ ok: true, data: {} })
        serviceMock.listDirectory.mockResolvedValue({
            ok: true,
            data: { entries: [], truncated: false }
        })
        serviceMock.readFile.mockResolvedValue({
            ok: true,
            data: {
                kind: 'text',
                text: 'hello',
                language: 'plaintext',
                encoding: 'utf-8',
                lineEnding: 'none',
                lineCount: 1,
                sizeBytes: 5,
                truncated: false,
                version: { mtimeMs: 1, size: 5 }
            }
        })
        serviceMock.checkFiles.mockResolvedValue({ ok: true, data: { results: [] } })
        serviceMock.getStatus.mockResolvedValue({ ok: true, data: {} })
        dialogMock.showWorkspaceFolderDialog.mockResolvedValue({
            ok: true,
            data: { path: 'C:\\secret\\project' }
        })
    })

    it('getCurrent, listRecent, close, openRecent, removeRecent trả kết quả service', async () => {
        expect(await handleWorkspaceGetCurrent(trustedEvent)).toEqual({
            ok: true,
            data: { workspace: null }
        })
        expect(await handleWorkspaceListRecent(trustedEvent)).toEqual({
            ok: true,
            data: { recent: [] }
        })
        expect(await handleWorkspaceClose(trustedEvent)).toEqual({ ok: true, data: {} })
        expect(await handleWorkspaceOpenRecent(trustedEvent, { id: WS_ID })).toEqual({
            ok: true,
            data: { workspace: WORKSPACE }
        })
        expect(await handleWorkspaceRemoveRecent(trustedEvent, { id: WS_ID })).toEqual({
            ok: true,
            data: {}
        })
        expect(serviceMock.openRecent).toHaveBeenCalledWith(WS_ID)
        expect(serviceMock.removeRecent).toHaveBeenCalledWith(WS_ID)
    })

    it('select mở dialog native ở Main; hủy dialog trả cancelled; thành công không lộ đường dẫn', async () => {
        const selected = await handleWorkspaceSelect(trustedEvent)
        expect(selected).toEqual({ ok: true, data: { workspace: WORKSPACE } })
        expect(serviceMock.openPath).toHaveBeenCalledWith('C:\\secret\\project')
        expect(JSON.stringify(selected)).not.toContain('C:\\\\secret')

        dialogMock.showWorkspaceFolderDialog.mockResolvedValue({
            ok: true,
            data: { path: null }
        })
        expect(await handleWorkspaceSelect(trustedEvent)).toEqual({
            ok: true,
            data: { cancelled: true }
        })
        expect(serviceMock.openPath).toHaveBeenCalledTimes(1)
    })

    it('validate token/path/field thừa/array quá lớn trước khi chạm service', async () => {
        const invalidPayloads: unknown[] = [
            undefined,
            null,
            {},
            { token: 'not-uuid', path: '', showHidden: false },
            { token: TOKEN, path: '', showHidden: 'yes' },
            { token: TOKEN, path: '', showHidden: false, extra: true }
        ]

        for (const payload of invalidPayloads) {
            expect(await handleWorkspaceListDirectory(trustedEvent, payload)).toMatchObject({
                ok: false,
                error: { code: 'INVALID_INPUT' }
            })
        }
        expect(
            await handleWorkspaceReadFile(trustedEvent, {
                token: TOKEN,
                path: 'x'.repeat(1_025)
            })
        ).toMatchObject({ ok: false })
        expect(
            await handleWorkspaceListDirectory(trustedEvent, {
                token: TOKEN,
                path: '../secret',
                showHidden: false
            })
        ).toMatchObject({ ok: false, error: { code: 'PATH_INVALID' } })
        expect(
            await handleWorkspaceCheckFiles(trustedEvent, {
                token: TOKEN,
                files: Array.from({ length: 51 }, () => ({
                    path: 'a',
                    version: { mtimeMs: 1, size: 1 }
                }))
            })
        ).toMatchObject({ ok: false, error: { code: 'INVALID_INPUT' } })
        expect(serviceMock.listDirectory).not.toHaveBeenCalled()
        expect(serviceMock.readFile).not.toHaveBeenCalled()
        expect(serviceMock.checkFiles).not.toHaveBeenCalled()
    })

    it('từ chối sender không tin cậy trên mọi handler', async () => {
        const untrusted = createEvent('https://evil.example/')
        expect(await handleWorkspaceGetCurrent(untrusted)).toMatchObject({ ok: false })
        expect(await handleWorkspaceSelect(untrusted)).toMatchObject({ ok: false })
        expect(await handleWorkspaceOpenRecent(untrusted, { id: WS_ID })).toMatchObject({
            ok: false
        })
        expect(await handleWorkspaceClose(untrusted)).toMatchObject({ ok: false })
        expect(await handleWorkspaceListRecent(untrusted)).toMatchObject({ ok: false })
        expect(await handleWorkspaceRemoveRecent(untrusted, { id: WS_ID })).toMatchObject({
            ok: false
        })
        expect(
            await handleWorkspaceListDirectory(untrusted, {
                token: TOKEN,
                path: '',
                showHidden: false
            })
        ).toMatchObject({ ok: false })
        expect(await handleWorkspaceReadFile(untrusted, { token: TOKEN, path: 'a' })).toMatchObject(
            { ok: false }
        )
        expect(
            await handleWorkspaceCheckFiles(untrusted, { token: TOKEN, files: [] })
        ).toMatchObject({ ok: false })
        expect(await handleWorkspaceGetStatus(untrusted, { token: TOKEN })).toMatchObject({
            ok: false
        })
        expect(serviceMock.getCurrent).not.toHaveBeenCalled()
        expect(dialogMock.showWorkspaceFolderDialog).not.toHaveBeenCalled()
    })

    it('giữ mã lỗi service và map exception thành UNKNOWN', async () => {
        serviceMock.readFile.mockResolvedValue({
            ok: false,
            error: { code: 'PATH_OUTSIDE_WORKSPACE', message: 'x' }
        })
        expect(
            await handleWorkspaceReadFile(trustedEvent, { token: TOKEN, path: 'a' })
        ).toMatchObject({ ok: false, error: { code: 'PATH_OUTSIDE_WORKSPACE' } })

        serviceMock.listDirectory.mockRejectedValue(new Error('secret path'))
        const logSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined)
        const result = await handleWorkspaceListDirectory(trustedEvent, {
            token: TOKEN,
            path: '',
            showHidden: false
        })
        expect(result).toMatchObject({ ok: false, error: { code: 'UNKNOWN' } })
        expect(JSON.stringify(logSpy.mock.calls)).not.toContain('secret path')
        logSpy.mockRestore()
    })

    it('đăng ký đúng 10 kênh request/response và phát workspace:changed an toàn', async () => {
        registerWorkspaceIpc()
        const channels = vi.mocked(ipcMain.handle).mock.calls.map(([channel]) => channel)
        expect(channels).toEqual([
            'workspace:getCurrent',
            'workspace:select',
            'workspace:openRecent',
            'workspace:close',
            'workspace:listRecent',
            'workspace:removeRecent',
            'workspace:listDirectory',
            'workspace:readFile',
            'workspace:checkFiles',
            'workspace:getStatus'
        ])
        expect(serviceMock.onChange).toHaveBeenCalledTimes(1)

        const aliveSend = vi.fn()
        const deadSend = vi.fn()
        vi.mocked(BrowserWindow.getAllWindows).mockReturnValue([
            { isDestroyed: () => false, webContents: { send: aliveSend } },
            { isDestroyed: () => true, webContents: { send: deadSend } }
        ] as unknown as BrowserWindow[])

        const listener = serviceMock.onChange.mock.calls[0]?.[0] as (
            event: WorkspaceChangedEvent
        ) => void
        listener({ workspace: WORKSPACE })
        listener({ workspace: null })
        listener({ workspace: { ...WORKSPACE, extra: 'x' } } as unknown as WorkspaceChangedEvent)

        expect(aliveSend).toHaveBeenCalledWith(IPC.WORKSPACE_CHANGED, {
            workspace: WORKSPACE
        })
        expect(aliveSend).toHaveBeenCalledWith(IPC.WORKSPACE_CHANGED, { workspace: null })
        expect(aliveSend).toHaveBeenCalledTimes(2)
        expect(deadSend).not.toHaveBeenCalled()
    })
})
