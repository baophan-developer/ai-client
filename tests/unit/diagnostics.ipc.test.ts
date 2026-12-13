import type { IpcMainInvokeEvent } from 'electron'
import { ipcMain } from 'electron'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('electron', () => ({ ipcMain: { handle: vi.fn() } }))

import {
    createDiagnosticsRateLimiter,
    handleDiagnosticsReport,
    registerDiagnosticsIpc
} from '@main/ipc/diagnostics.ipc'
import { setLoggerSink, resetLoggerSinkForTests } from '@main/services/logger/logger.service'

/** Sự kiện IPC tối thiểu. */
function createEvent(options: { url?: string | null; senderId?: number } = {}): IpcMainInvokeEvent {
    return {
        senderFrame: options.url === null ? null : { url: options.url ?? 'file:///app/index.html' },
        sender: { id: options.senderId ?? 1 }
    } as unknown as IpcMainInvokeEvent
}

describe('diagnostics:report IPC (F8, A2)', () => {
    const lines: string[] = []

    beforeEach(() => {
        lines.length = 0
        vi.clearAllMocks()
        setLoggerSink((_level, line) => lines.push(line))
    })

    it('chấp nhận payload tối thiểu và chỉ log kind + errorId', async () => {
        const result = await handleDiagnosticsReport(createEvent(), {
            kind: 'RENDER_ERROR',
            errorId: 'err_1a2b3c4d'
        })

        expect(result).toEqual({ ok: true, data: { accepted: true } })
        expect(lines.join('\n')).toContain('kind=RENDER_ERROR')
        expect(lines.join('\n')).toContain('errorId=err_1a2b3c4d')
    })

    it('từ chối payload sai: kind lạ, errorId sai, field thừa, rỗng', async () => {
        const payloads: unknown[] = [
            undefined,
            null,
            {},
            { kind: 'UNKNOWN', errorId: 'err_1a2b3c4d' },
            { kind: 'RENDER_ERROR', errorId: 'sai' },
            { kind: 'RENDER_ERROR', errorId: 'err_1a2b3c4d', extra: 'x' },
            { kind: 'RENDER_ERROR', errorId: 'err_1a2b3c4d', message: 'nội dung tin nhắn' }
        ]

        for (const payload of payloads) {
            const result = await handleDiagnosticsReport(createEvent(), payload)
            expect(result, JSON.stringify(payload)).toMatchObject({ ok: false })
        }
    })

    it('từ chối sender không tin cậy', async () => {
        const result = await handleDiagnosticsReport(createEvent({ url: 'https://evil.example' }), {
            kind: 'RENDER_ERROR',
            errorId: 'err_1a2b3c4d'
        })

        expect(result).toMatchObject({ ok: false, error: { code: 'INVALID_INPUT' } })
    })

    it('giới hạn tần suất theo người gửi', async () => {
        let now = 0
        const limiter = createDiagnosticsRateLimiter({ limit: 2, windowMs: 1_000, now: () => now })
        const payload = { kind: 'UNHANDLED_REJECTION' as const, errorId: 'err_1a2b3c4d' }

        expect(await handleDiagnosticsReport(createEvent(), payload, limiter)).toEqual({
            ok: true,
            data: { accepted: true }
        })
        expect(await handleDiagnosticsReport(createEvent(), payload, limiter)).toEqual({
            ok: true,
            data: { accepted: true }
        })
        expect(await handleDiagnosticsReport(createEvent(), payload, limiter)).toEqual({
            ok: true,
            data: { accepted: false }
        })

        now = 2_000
        expect(await handleDiagnosticsReport(createEvent(), payload, limiter)).toEqual({
            ok: true,
            data: { accepted: true }
        })
    })

    it('đăng ký đúng một kênh', () => {
        registerDiagnosticsIpc()

        expect(ipcMain.handle).toHaveBeenCalledTimes(1)
        expect(vi.mocked(ipcMain.handle).mock.calls[0][0]).toBe('diagnostics:report')
    })
})

afterEach(() => resetLoggerSinkForTests())
