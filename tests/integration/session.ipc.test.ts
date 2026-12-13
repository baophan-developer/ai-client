import type { IpcMainInvokeEvent } from 'electron'
import { BrowserWindow, ipcMain } from 'electron'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { DEFAULT_SESSION_TITLE } from '../../src/renderer/src/shared/constants/session.constants'
import type { SessionsChangedEvent } from '../../src/renderer/src/shared/types/session'

vi.mock('electron', () => ({
    ipcMain: { handle: vi.fn() },
    BrowserWindow: { getAllWindows: vi.fn(() => []) }
}))

const serviceMock = vi.hoisted(() => ({
    list: vi.fn(),
    create: vi.fn(),
    rename: vi.fn(),
    remove: vi.fn(),
    get: vi.fn(),
    maybeAutoTitle: vi.fn(),
    notifyIndexReloaded: vi.fn(),
    onChange: vi.fn()
}))

const runtimeMock = vi.hoisted(() => ({
    wasIndexRebuiltAtStartup: vi.fn(() => false)
}))

vi.mock('@main/services/storage/session.provider', () => ({
    getSessionService: () => serviceMock
}))

vi.mock('@main/services/storage/storage.provider', () => ({
    getStorageRuntime: () => runtimeMock
}))

import {
    handleSessionsCreate,
    handleSessionsDelete,
    handleSessionsGet,
    handleSessionsList,
    handleSessionsRename,
    registerSessionIpc
} from '@main/ipc/session.ipc'
import { IPC } from '@main/ipc/channels'

const SESSION_ID = '11111111-1111-4111-8111-111111111111'
const AT = '2026-01-02T03:04:05.000Z'

const ENTRY = {
    id: SESSION_ID,
    title: DEFAULT_SESSION_TITLE,
    createdAt: AT,
    updatedAt: AT,
    messageCount: 0
}

/** Tạo `IpcMainInvokeEvent` tối thiểu: handler chỉ cần `senderFrame.url`. */
function createEvent(url: string | null): IpcMainInvokeEvent {
    return { senderFrame: url === null ? null : { url } } as unknown as IpcMainInvokeEvent
}

describe('session IPC', () => {
    const trustedEvent = createEvent('file:///D:/app/out/renderer/index.html')

    beforeEach(() => {
        vi.clearAllMocks()
        serviceMock.list.mockReturnValue([ENTRY])
        serviceMock.create.mockResolvedValue({ ok: true, data: { session: ENTRY } })
        serviceMock.rename.mockResolvedValue({ ok: true, data: { session: ENTRY } })
        serviceMock.remove.mockResolvedValue({ ok: true, data: { id: SESSION_ID } })
        serviceMock.get.mockResolvedValue({
            ok: true,
            data: {
                session: {
                    schemaVersion: 1,
                    id: SESSION_ID,
                    title: DEFAULT_SESSION_TITLE,
                    createdAt: AT,
                    updatedAt: AT,
                    messages: []
                }
            }
        })
        serviceMock.onChange.mockReturnValue(() => undefined)
        runtimeMock.wasIndexRebuiltAtStartup.mockReturnValue(false)
    })

    it('trả danh sách session cho sessions:list', async () => {
        const result = await handleSessionsList(trustedEvent)

        expect(result).toEqual({ ok: true, data: { sessions: [ENTRY] } })
        expect(serviceMock.list).toHaveBeenCalledTimes(1)
    })

    it('tạo session không cần payload', async () => {
        const result = await handleSessionsCreate(trustedEvent)

        expect(result).toEqual({ ok: true, data: { session: ENTRY } })
        expect(serviceMock.create).toHaveBeenCalledTimes(1)
    })

    it('chuyển id và tiêu đề thô cho service rename', async () => {
        await handleSessionsRename(trustedEvent, { id: SESSION_ID, title: '  Tên mới  ' })

        expect(serviceMock.rename).toHaveBeenCalledWith(SESSION_ID, '  Tên mới  ')
    })

    it('gọi service xóa và đọc với id hợp lệ', async () => {
        await handleSessionsDelete(trustedEvent, { id: SESSION_ID })
        await handleSessionsGet(trustedEvent, { id: SESSION_ID })

        expect(serviceMock.remove).toHaveBeenCalledWith(SESSION_ID)
        expect(serviceMock.get).toHaveBeenCalledWith(SESSION_ID)
    })

    it('từ chối payload sai trước khi chạm service', async () => {
        const invalidIdPayloads: unknown[] = [
            undefined,
            null,
            {},
            { id: 'not-a-uuid' },
            { id: '../traversal' },
            { id: `${SESSION_ID}\0` },
            { id: SESSION_ID, extra: true }
        ]

        for (const payload of invalidIdPayloads) {
            expect(await handleSessionsGet(trustedEvent, payload)).toMatchObject({
                ok: false,
                error: { code: 'INVALID_INPUT' }
            })
            expect(await handleSessionsDelete(trustedEvent, payload)).toMatchObject({
                ok: false,
                error: { code: 'INVALID_INPUT' }
            })
        }

        const invalidRenamePayloads: unknown[] = [
            undefined,
            { id: SESSION_ID },
            { id: SESSION_ID, title: 'x'.repeat(1_001) },
            { id: SESSION_ID, title: 42 },
            { id: 'bad', title: 'ok' },
            { id: SESSION_ID, title: 'ok', extra: true }
        ]

        for (const payload of invalidRenamePayloads) {
            expect(await handleSessionsRename(trustedEvent, payload)).toMatchObject({
                ok: false,
                error: { code: 'INVALID_INPUT' }
            })
        }

        expect(serviceMock.get).not.toHaveBeenCalled()
        expect(serviceMock.remove).not.toHaveBeenCalled()
        expect(serviceMock.rename).not.toHaveBeenCalled()
    })

    it('từ chối mọi handler khi frame không tin cậy', async () => {
        const untrusted = createEvent('https://evil.example/')

        expect(await handleSessionsList(untrusted)).toMatchObject({ ok: false })
        expect(await handleSessionsCreate(untrusted)).toMatchObject({ ok: false })
        expect(await handleSessionsRename(untrusted, { id: SESSION_ID, title: 'x' })).toMatchObject(
            { ok: false }
        )
        expect(await handleSessionsDelete(untrusted, { id: SESSION_ID })).toMatchObject({
            ok: false
        })
        expect(await handleSessionsGet(untrusted, { id: SESSION_ID })).toMatchObject({ ok: false })

        expect(serviceMock.list).not.toHaveBeenCalled()
        expect(serviceMock.create).not.toHaveBeenCalled()
        expect(serviceMock.rename).not.toHaveBeenCalled()
        expect(serviceMock.remove).not.toHaveBeenCalled()
        expect(serviceMock.get).not.toHaveBeenCalled()
    })

    it('giữ nguyên mã lỗi của service', async () => {
        serviceMock.rename.mockResolvedValue({
            ok: false,
            error: { code: 'SESSION_LIMIT_REACHED', message: 'đầy' }
        })

        const result = await handleSessionsRename(trustedEvent, { id: SESSION_ID, title: 'x' })

        expect(result).toMatchObject({ ok: false, error: { code: 'SESSION_LIMIT_REACHED' } })
    })

    it('map exception ngoài dự kiến thành UNKNOWN và không log tiêu đề', async () => {
        const logSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined)
        serviceMock.rename.mockRejectedValue(new Error('hỏng với tiêu đề bí mật'))

        const result = await handleSessionsRename(trustedEvent, {
            id: SESSION_ID,
            title: 'Tiêu đề bí mật'
        })

        expect(result).toMatchObject({ ok: false, error: { code: 'UNKNOWN' } })
        expect(JSON.stringify(logSpy.mock.calls)).not.toContain('Tiêu đề bí mật')
        logSpy.mockRestore()
    })

    it('đăng ký đúng năm kênh request/response', () => {
        registerSessionIpc()

        const channels = vi.mocked(ipcMain.handle).mock.calls.map(([channel]) => channel)

        expect(channels).toEqual([
            'sessions:list',
            'sessions:create',
            'sessions:rename',
            'sessions:delete',
            'sessions:get'
        ])
        expect(channels).toContain(IPC.SESSIONS_LIST)
        expect(channels).not.toContain('sessions:get-messages')
    })

    it('phát thay đổi tới mọi cửa sổ còn sống, bỏ qua cửa sổ đã hủy', async () => {
        const aliveSend = vi.fn()
        const deadSend = vi.fn()
        vi.mocked(BrowserWindow.getAllWindows).mockReturnValue([
            { isDestroyed: () => false, webContents: { send: aliveSend } },
            { isDestroyed: () => true, webContents: { send: deadSend } }
        ] as unknown as BrowserWindow[])

        registerSessionIpc()

        const listener = serviceMock.onChange.mock.calls[0][0] as (
            event: SessionsChangedEvent
        ) => void
        listener({ type: 'removed', id: SESSION_ID })

        expect(aliveSend).toHaveBeenCalledWith(IPC.SESSIONS_CHANGED, {
            type: 'removed',
            id: SESSION_ID
        })
        expect(deadSend).not.toHaveBeenCalled()
    })

    it('phát reloaded khi F4 báo index đã được dựng lại lúc khởi động', () => {
        runtimeMock.wasIndexRebuiltAtStartup.mockReturnValue(true)

        registerSessionIpc()

        expect(serviceMock.notifyIndexReloaded).toHaveBeenCalledTimes(1)
    })

    it('response không chứa đường dẫn file hay lỗi thô', async () => {
        const serialized = JSON.stringify(await handleSessionsList(trustedEvent))

        expect(serialized).not.toContain('data/')
        expect(serialized).not.toContain('.json')
        expect(serialized).not.toContain('C:\\')
        expect(serialized).not.toMatch(/Error:/)
    })
})
