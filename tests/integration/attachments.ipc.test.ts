import type { IpcMainInvokeEvent } from 'electron'
import { ipcMain } from 'electron'
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('electron', () => ({
    ipcMain: { handle: vi.fn() }
}))

const serviceMock = vi.hoisted(() => ({
    prepare: vi.fn(),
    getPreview: vi.fn(),
    discard: vi.fn(),
    getConsentStatus: vi.fn(),
    resetConsent: vi.fn()
}))

vi.mock('@main/services/attachments/attachment.provider', () => ({
    getAttachmentService: () => serviceMock
}))

import {
    handleAttachmentsDiscard,
    handleAttachmentsGetConsentStatus,
    handleAttachmentsGetPreview,
    handleAttachmentsPrepare,
    handleAttachmentsResetConsent,
    registerAttachmentsIpc
} from '@main/ipc/attachments.ipc'
import { IPC } from '@main/ipc/channels'

const TOKEN = '11111111-1111-4111-8111-111111111111'
const ID = '22222222-2222-4222-8222-222222222222'
const WINDOW_ID = 7

function createEvent(url: string | null, senderId = WINDOW_ID): IpcMainInvokeEvent {
    return {
        senderFrame: url === null ? null : { url },
        sender: { id: senderId }
    } as unknown as IpcMainInvokeEvent
}

const trusted = createEvent('file:///D:/app/out/renderer/index.html')

const META = {
    id: ID,
    workspaceId: '33333333-3333-4333-8333-333333333333',
    path: 'src/app.ts',
    name: 'app.ts',
    language: 'typescript',
    range: null,
    totalLines: 1,
    sentLines: 1,
    sizeBytes: 3,
    tokenEstimate: 1,
    redactions: { count: 0, types: [] as string[] },
    contentSha256: 'a'.repeat(64)
}

describe('attachments IPC (F10)', () => {
    beforeEach(() => {
        vi.clearAllMocks()
        serviceMock.prepare.mockResolvedValue({ ok: true, data: { attachment: META } })
        serviceMock.getPreview.mockReturnValue({
            ok: true,
            data: { text: 'abc', meta: META, truncated: false }
        })
        serviceMock.discard.mockReturnValue({ ok: true, data: {} })
        serviceMock.getConsentStatus.mockReturnValue({ consented: false, textVersion: 1 })
        serviceMock.resetConsent.mockResolvedValue({ ok: true, data: {} })
    })

    it('prepare: validate payload rồi gọi service với đúng sender id; range mặc định null', async () => {
        const result = await handleAttachmentsPrepare(trusted, { token: TOKEN, path: 'src/app.ts' })
        expect(result).toEqual({ ok: true, data: { attachment: META } })
        expect(serviceMock.prepare).toHaveBeenCalledWith(WINDOW_ID, {
            token: TOKEN,
            path: 'src/app.ts',
            range: null
        })

        await handleAttachmentsPrepare(trusted, {
            token: TOKEN,
            path: 'src/app.ts',
            range: { startLine: 1, endLine: 2 }
        })
        expect(serviceMock.prepare).toHaveBeenLastCalledWith(WINDOW_ID, {
            token: TOKEN,
            path: 'src/app.ts',
            range: { startLine: 1, endLine: 2 }
        })
    })

    it('prepare: từ chối payload sai/field lạ/token hỏng trước khi chạm service', async () => {
        const invalid: unknown[] = [
            undefined,
            null,
            {},
            { token: 'bad', path: 'a.ts' },
            { token: TOKEN },
            { token: TOKEN, path: 'a.ts', extra: true },
            { token: TOKEN, path: 'a.ts', range: 'x' },
            { token: TOKEN, path: 'a.ts', range: { startLine: '1', endLine: 2 } },
            { token: TOKEN, path: 'a.ts', range: { startLine: 1, endLine: 2, extra: true } },
            { token: TOKEN, path: 42 },
            { token: TOKEN, path: 'x'.repeat(1025) }
        ]
        for (const payload of invalid) {
            const result = await handleAttachmentsPrepare(trusted, payload)
            expect(result, JSON.stringify(payload)).toMatchObject({
                ok: false,
                error: { code: 'INVALID_INPUT' }
            })
        }
        expect(serviceMock.prepare).not.toHaveBeenCalled()
    })

    it('nguồn gửi không tin cậy bị từ chối ở mọi handler', async () => {
        const untrusted = createEvent('https://evil.example/page')
        expect(
            await handleAttachmentsPrepare(untrusted, { token: TOKEN, path: 'a.ts' })
        ).toMatchObject({
            ok: false,
            error: { code: 'INVALID_INPUT' }
        })
        expect(await handleAttachmentsGetPreview(untrusted, { id: ID })).toMatchObject({
            ok: false,
            error: { code: 'INVALID_INPUT' }
        })
        expect(await handleAttachmentsDiscard(untrusted, { id: ID })).toMatchObject({
            ok: false,
            error: { code: 'INVALID_INPUT' }
        })
        expect(await handleAttachmentsGetConsentStatus(untrusted)).toMatchObject({
            ok: false,
            error: { code: 'INVALID_INPUT' }
        })
        expect(await handleAttachmentsResetConsent(untrusted)).toMatchObject({
            ok: false,
            error: { code: 'INVALID_INPUT' }
        })
        expect(serviceMock.prepare).not.toHaveBeenCalled()
        expect(serviceMock.getPreview).not.toHaveBeenCalled()
        expect(serviceMock.discard).not.toHaveBeenCalled()
        expect(serviceMock.getConsentStatus).not.toHaveBeenCalled()
        expect(serviceMock.resetConsent).not.toHaveBeenCalled()
    })

    it('getPreview/discard: id phải UUID, gọi service với sender id', async () => {
        expect(await handleAttachmentsGetPreview(trusted, { id: ID })).toEqual({
            ok: true,
            data: { text: 'abc', meta: META, truncated: false }
        })
        expect(serviceMock.getPreview).toHaveBeenCalledWith(WINDOW_ID, ID)

        expect(await handleAttachmentsDiscard(trusted, { id: ID })).toEqual({ ok: true, data: {} })
        expect(serviceMock.discard).toHaveBeenCalledWith(WINDOW_ID, ID)

        for (const payload of [{ id: 'bad' }, {}, { id: ID, extra: 1 }, null]) {
            expect(await handleAttachmentsGetPreview(trusted, payload)).toMatchObject({
                ok: false,
                error: { code: 'INVALID_INPUT' }
            })
            expect(await handleAttachmentsDiscard(trusted, payload)).toMatchObject({
                ok: false,
                error: { code: 'INVALID_INPUT' }
            })
        }
        expect(serviceMock.getPreview).toHaveBeenCalledTimes(1)
        expect(serviceMock.discard).toHaveBeenCalledTimes(1)
    })

    it('getConsentStatus/resetConsent không nhận payload và không có kênh cấp consent', async () => {
        expect(await handleAttachmentsGetConsentStatus(trusted)).toEqual({
            ok: true,
            data: { consented: false, textVersion: 1 }
        })
        expect(await handleAttachmentsResetConsent(trusted)).toEqual({ ok: true, data: {} })
        expect(serviceMock.getConsentStatus).toHaveBeenCalledTimes(1)
        expect(serviceMock.resetConsent).toHaveBeenCalledTimes(1)
        // Đúng năm kênh; không có kênh nào để Renderer cấp consent.
        expect(
            Object.values(IPC)
                .filter((channel) => channel.startsWith('attachments:'))
                .sort()
        ).toEqual([
            'attachments:discard',
            'attachments:getConsentStatus',
            'attachments:getPreview',
            'attachments:prepare',
            'attachments:resetConsent'
        ])
    })

    it('lỗi ngoài dự kiến của service → UNKNOWN an toàn, không lộ message thô', async () => {
        serviceMock.prepare.mockRejectedValueOnce(
            new Error('absolute /secret/path nội dung bí mật')
        )
        const result = await handleAttachmentsPrepare(trusted, { token: TOKEN, path: 'a.ts' })
        expect(result).toMatchObject({ ok: false, error: { code: 'UNKNOWN' } })
        expect(JSON.stringify(result)).not.toContain('/secret/path')
    })

    it('registerAttachmentsIpc đăng ký đúng năm kênh', () => {
        registerAttachmentsIpc()
        const channels = vi
            .mocked(ipcMain.handle)
            .mock.calls.map(([channel]) => channel)
            .sort()
        expect(channels).toEqual([
            IPC.ATTACHMENTS_DISCARD,
            IPC.ATTACHMENTS_GET_CONSENT_STATUS,
            IPC.ATTACHMENTS_GET_PREVIEW,
            IPC.ATTACHMENTS_PREPARE,
            IPC.ATTACHMENTS_RESET_CONSENT
        ])
    })
})
