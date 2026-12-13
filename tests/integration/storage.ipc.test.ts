import type { IpcMainInvokeEvent } from 'electron'
import { ipcMain } from 'electron'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { StorageStatus } from '../../src/renderer/src/shared/types/storage'

vi.mock('electron', () => ({ ipcMain: { handle: vi.fn() } }))

const runtimeMock = vi.hoisted(() => ({
    status: {
        snapshot: vi.fn(),
        dismiss: vi.fn()
    }
}))

vi.mock('@main/services/storage/storage.provider', () => ({
    getStorageRuntime: () => runtimeMock
}))

import {
    handleStorageDismissNotice,
    handleStorageStatus,
    registerStorageIpc
} from '@main/ipc/storage.ipc'
import { IPC } from '@main/ipc/channels'

const NOTICE_ID = '55555555-5555-4555-8555-555555555555'
const AT = '2026-01-02T03:04:05.000Z'

const STATUS: StorageStatus = {
    readOnly: false,
    writeHealthy: true,
    notices: [{ id: NOTICE_ID, kind: 'INDEX_REBUILT', at: AT }]
}

/** Tạo `IpcMainInvokeEvent` tối thiểu: handler chỉ cần `senderFrame.url`. */
function createEvent(url: string | null): IpcMainInvokeEvent {
    return { senderFrame: url === null ? null : { url } } as unknown as IpcMainInvokeEvent
}

describe('storage IPC', () => {
    const trustedEvent = createEvent('file:///D:/app/out/renderer/index.html')

    beforeEach(() => {
        vi.clearAllMocks()
        runtimeMock.status.snapshot.mockReturnValue(STATUS)
    })

    it('trả trạng thái lưu trữ đã khử nhạy cảm cho storage:status', async () => {
        const result = await handleStorageStatus(trustedEvent)

        expect(result).toEqual({ ok: true, data: STATUS })
    })

    it('từ chối storage:status từ frame không tin cậy', async () => {
        for (const url of ['https://evil.example/', null]) {
            const result = await handleStorageStatus(createEvent(url))
            expect(result).toMatchObject({ ok: false, error: { code: 'INVALID_INPUT' } })
        }

        expect(runtimeMock.status.snapshot).not.toHaveBeenCalled()
    })

    it('bỏ thông báo theo id hợp lệ', async () => {
        const result = await handleStorageDismissNotice(trustedEvent, { notices: [NOTICE_ID] })

        expect(result).toEqual({ ok: true, data: undefined })
        expect(runtimeMock.status.dismiss).toHaveBeenCalledWith([NOTICE_ID])
    })

    it('từ chối payload dismiss sai và không gọi service', async () => {
        const invalidPayloads: unknown[] = [
            undefined,
            null,
            {},
            { notices: 'id' },
            { notices: ['not-a-uuid'] },
            { notices: [NOTICE_ID], extra: 1 },
            { notices: Array.from({ length: 21 }, () => NOTICE_ID) }
        ]

        for (const payload of invalidPayloads) {
            const result = await handleStorageDismissNotice(trustedEvent, payload)
            expect(result).toMatchObject({ ok: false, error: { code: 'INVALID_INPUT' } })
        }

        expect(runtimeMock.status.dismiss).not.toHaveBeenCalled()
    })

    it('từ chối dismiss từ frame không tin cậy', async () => {
        const result = await handleStorageDismissNotice(createEvent('https://evil.example/'), {
            notices: [NOTICE_ID]
        })

        expect(result).toMatchObject({ ok: false, error: { code: 'INVALID_INPUT' } })
        expect(runtimeMock.status.dismiss).not.toHaveBeenCalled()
    })

    it('map exception ngoài dự kiến thành UNKNOWN', async () => {
        const logSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined)
        runtimeMock.status.snapshot.mockImplementation(() => {
            throw new Error('hỏng')
        })

        const result = await handleStorageStatus(trustedEvent)

        expect(result).toMatchObject({ ok: false, error: { code: 'UNKNOWN' } })
        logSpy.mockRestore()
    })

    it('status trả ra không chứa đường dẫn file hay văn bản lỗi thô', async () => {
        const serialized = JSON.stringify(await handleStorageStatus(trustedEvent))

        expect(serialized).not.toContain('data/')
        expect(serialized).not.toContain('.json')
        expect(serialized).not.toContain('C:\\')
        expect(serialized).not.toMatch(/Error:/)
    })

    it('chỉ đăng ký đúng hai kênh lưu trữ', () => {
        registerStorageIpc()

        const channels = vi.mocked(ipcMain.handle).mock.calls.map(([channel]) => channel)

        expect(channels).toEqual(['storage:status', 'storage:dismissNotice'])
        expect(channels).toContain(IPC.STORAGE_STATUS)
        expect(channels).toContain(IPC.STORAGE_DISMISS_NOTICE)
    })
})
