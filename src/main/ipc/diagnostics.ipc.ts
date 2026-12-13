/**
 * IPC nhận báo lỗi Renderer (F8, A2).
 *
 * BẤT BIẾN:
 * - Payload đúng hai field: `kind` (enum) và `errorId` (mã ngắn); không free text, không stack.
 * - Validate sender + Zod; giới hạn tần suất để một vòng lặp lỗi không làm ngập log/đĩa.
 * - Chỉ ghi log `kind` + `errorId`; không ghi message, URL hay nội dung tin nhắn.
 */
import { ipcMain, type IpcMainInvokeEvent } from 'electron'
import { z } from 'zod'
import {
    DIAGNOSTICS_ERROR_KINDS,
    type DiagnosticsReportData
} from '../../renderer/src/shared/types/diagnostics'
import type { Result } from '../../renderer/src/shared/types/result'
import { fail, ok } from '../../renderer/src/shared/utils/result'
import { DIAGNOSTICS_RATE_LIMIT, DIAGNOSTICS_RATE_WINDOW_MS } from '../app/app.constants'
import { logger } from '../services/logger/logger.service'
import { assertTrustedSender } from './assert-trusted-sender'
import { IPC } from './channels'

/** Yêu cầu sai (payload hoặc nguồn gửi). */
export const INVALID_REQUEST_MESSAGE = 'Yêu cầu không hợp lệ.'

/** Schema payload báo lỗi Renderer. */
export const diagnosticsReportSchema = z.strictObject({
    kind: z.enum(DIAGNOSTICS_ERROR_KINDS),
    errorId: z.string().regex(/^err_[A-Za-z0-9]{4,32}$/)
})

/** Bộ giới hạn tần suất theo id người gửi. */
export interface DiagnosticsRateLimiter {
    /** Trả `true` khi báo cáo được chấp nhận. */
    allow(senderId: number): boolean
}

/**
 * createDiagnosticsRateLimiter
 *
 * Chức năng chính: giới hạn số báo cáo trong một cửa sổ thời gian cho mỗi Renderer.
 *
 * @param options Giới hạn, cửa sổ thời gian và đồng hồ.
 * @returns Bộ giới hạn.
 *
 * @example
 * ```ts
 * const limiter = createDiagnosticsRateLimiter({})
 * limiter.allow(1) // true cho tới khi vượt 20 báo cáo/phút
 * ```
 */
export function createDiagnosticsRateLimiter(
    options: { limit?: number; windowMs?: number; now?: () => number } = {}
): DiagnosticsRateLimiter {
    const {
        limit = DIAGNOSTICS_RATE_LIMIT,
        windowMs = DIAGNOSTICS_RATE_WINDOW_MS,
        now = Date.now
    } = options
    const events = new Map<number, number[]>()

    return {
        allow: (senderId: number): boolean => {
            const current = now()
            const list = events.get(senderId) ?? []

            while (list.length > 0 && current - list[0] > windowMs) list.shift()

            if (list.length >= limit) {
                events.set(senderId, list)
                return false
            }

            list.push(current)
            events.set(senderId, list)
            return true
        }
    }
}

/** Bộ giới hạn dùng chung của app. */
const sharedLimiter = createDiagnosticsRateLimiter()

/** Kiểm tra nguồn gửi mà không ném lỗi. */
function isTrustedSender(event: IpcMainInvokeEvent): boolean {
    try {
        assertTrustedSender(event)
        return true
    } catch {
        return false
    }
}

/**
 * handleDiagnosticsReport
 *
 * Chức năng chính: xử lý `diagnostics:report`.
 *
 * @param event Sự kiện IPC.
 * @param payload Payload thô.
 * @param limiter Bộ giới hạn (mặc định dùng chung).
 * @returns `Result<DiagnosticsReportData>`.
 */
export async function handleDiagnosticsReport(
    event: IpcMainInvokeEvent,
    payload: unknown,
    limiter: DiagnosticsRateLimiter = sharedLimiter
): Promise<Result<DiagnosticsReportData>> {
    if (!isTrustedSender(event)) return fail('INVALID_INPUT', INVALID_REQUEST_MESSAGE)

    const parsed = diagnosticsReportSchema.safeParse(payload)
    if (!parsed.success) return fail('INVALID_INPUT', INVALID_REQUEST_MESSAGE)

    const senderId = typeof event.sender?.id === 'number' ? event.sender.id : -1
    if (!limiter.allow(senderId)) {
        logger.warn('diagnostics', 'report_rate_limited', { kind: parsed.data.kind })
        return ok({ accepted: false })
    }

    logger.warn('diagnostics', 'renderer_error', {
        kind: parsed.data.kind,
        errorId: parsed.data.errorId
    })
    return ok({ accepted: true })
}

/**
 * registerDiagnosticsIpc
 *
 * Chức năng chính: đăng ký kênh `diagnostics:report`.
 *
 * @example
 * ```ts
 * app.whenReady().then(() => registerDiagnosticsIpc())
 * ```
 */
export function registerDiagnosticsIpc(): void {
    ipcMain.handle(IPC.DIAGNOSTICS_REPORT, (event, payload: unknown) =>
        handleDiagnosticsReport(event, payload)
    )
}
