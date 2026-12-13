import { ipcMain, type IpcMainInvokeEvent } from 'electron'
import { z } from 'zod'
import type { Result } from '../../renderer/src/shared/types/result'
import type { StreamStartRequest } from '../../renderer/src/shared/types/stream'
import { fail, ok } from '../../renderer/src/shared/utils/result'
import { chatSendRequestSchema } from '../../renderer/src/shared/validators/chat.schema'
import {
    INVALID_INPUT_MESSAGE,
    INVALID_REQUEST_MESSAGE,
    UNEXPECTED_ERROR_MESSAGE
} from '../services/ai/ai.constants'
import {
    NOT_CONFIGURED_MESSAGE,
    SECURE_STORAGE_UNAVAILABLE_MESSAGE
} from '../services/security/credential.constants'
import { getCredentialService } from '../services/security/credential.provider'
import { createWebContentsTarget, getStreamManager } from '../services/ai/stream.provider'
import { assertTrustedSender } from './assert-trusted-sender'
import { IPC, type IpcChannel } from './channels'

/** Payload `ai:stream:abort`: bắt buộc là UUID do Main sinh ra. */
const streamAbortPayloadSchema = z.strictObject({
    requestId: z.string().uuid()
})

/** Kiểm tra nguồn gửi mà không ném lỗi, để handler trả `Result` lỗi. */
function isTrustedSender(event: IpcMainInvokeEvent): boolean {
    try {
        assertTrustedSender(event)
        return true
    } catch {
        return false
    }
}

/** Map lỗi ngoài dự kiến; log CHỈ ghi tên kênh và loại lỗi. */
function mapUnexpectedFailure(channel: IpcChannel, error: unknown): Result<never> {
    const kind = error instanceof Error ? error.name : typeof error
    console.error(`[stream.ipc] ${channel} failed: ${kind}`)
    return fail('UNKNOWN', UNEXPECTED_ERROR_MESSAGE)
}

/**
 * handleStreamStart
 *
 * Chức năng chính: xử lý `ai:stream:start` — validate nguồn gửi + payload bằng Zod, kiểm tra điều
 * kiện tiên quyết (API Key đã cấu hình, kho mã hóa khả dụng, giới hạn luồng) TRƯỚC khi gọi mạng,
 * rồi đăng ký luồng và trả `requestId` ngay lập tức.
 *
 * Mọi lỗi xảy ra SAU khi handler trả về (HTTP, timeout, dữ liệu hỏng) đi tới Renderer dưới dạng
 * sự kiện `error`, không phải giá trị trả về.
 *
 * @param event Sự kiện IPC để kiểm tra nguồn gửi và lấy `event.sender`.
 * @param payload Payload thô do Renderer gửi (kiểu `unknown`, phải validate).
 * @returns `Result<{ requestId }>`.
 *
 * @example
 * ```ts
 * ipcMain.handle(IPC.AI_STREAM_START, (event, payload) => handleStreamStart(event, payload))
 * ```
 */
export async function handleStreamStart(
    event: IpcMainInvokeEvent,
    payload: unknown
): Promise<Result<{ requestId: string }>> {
    if (!isTrustedSender(event)) return fail('INVALID_INPUT', INVALID_REQUEST_MESSAGE)

    // Dùng message cố định thay vì message của Zod: issues có thể chứa nội dung tin nhắn.
    const parsed = chatSendRequestSchema.safeParse(payload)
    if (!parsed.success) return fail('INVALID_INPUT', INVALID_INPUT_MESSAGE)

    const request: StreamStartRequest = parsed.data

    try {
        // Điều kiện tiên quyết của credential: kiểm tra TRƯỚC khi đăng ký stream nên không có lời
        // gọi mạng nào khi chưa có key. getStatus không trả key, chỉ metadata an toàn.
        const status = await getCredentialService().getStatus()
        if (!status.secureStorageAvailable) {
            return fail('SECURE_STORAGE_UNAVAILABLE', SECURE_STORAGE_UNAVAILABLE_MESSAGE)
        }
        if (!status.configured) {
            return fail('NOT_CONFIGURED', NOT_CONFIGURED_MESSAGE)
        }

        return getStreamManager().start({
            request,
            target: createWebContentsTarget(event.sender)
        })
    } catch (error: unknown) {
        return mapUnexpectedFailure(IPC.AI_STREAM_START, error)
    }
}

/**
 * handleStreamAbort
 *
 * Chức năng chính: xử lý `ai:stream:abort` — validate nguồn gửi + payload, rồi hủy luồng nếu
 * cửa sổ gửi chính là cửa sổ đã bắt đầu luồng đó.
 *
 * Idempotent: id không tồn tại, đã kết thúc hoặc đã hủy đều trả thành công. Id của cửa sổ khác cũng
 * không phải lỗi và không hủy được luồng (không rò rỉ thông tin về stream của cửa sổ khác).
 *
 * @param event Sự kiện IPC để kiểm tra nguồn gửi.
 * @param payload Payload thô `{ requestId }`.
 * @returns `Result<void>`.
 *
 * @example
 * ```ts
 * ipcMain.handle(IPC.AI_STREAM_ABORT, (event, payload) => handleStreamAbort(event, payload))
 * ```
 */
export function handleStreamAbort(event: IpcMainInvokeEvent, payload: unknown): Result<void> {
    if (!isTrustedSender(event)) return fail('INVALID_INPUT', INVALID_REQUEST_MESSAGE)

    const parsed = streamAbortPayloadSchema.safeParse(payload)
    if (!parsed.success) return fail('INVALID_INPUT', INVALID_REQUEST_MESSAGE)

    try {
        getStreamManager().abort({
            requestId: parsed.data.requestId,
            requesterId: event.sender.id
        })
        return ok(undefined)
    } catch (error: unknown) {
        return mapUnexpectedFailure(IPC.AI_STREAM_ABORT, error)
    }
}

/**
 * registerStreamIpc
 *
 * Chức năng chính: đăng ký hai handler streaming vào `ipcMain`, gọi một lần khi app `ready`.
 *
 * Sự kiện streaming KHÔNG có handler `invoke`: Main chỉ đẩy qua `webContents.send` tới đúng cửa
 * sổ đã bắt đầu luồng.
 *
 * @example
 * ```ts
 * app.whenReady().then(() => registerStreamIpc())
 * ```
 */
export function registerStreamIpc(): void {
    ipcMain.handle(IPC.AI_STREAM_START, (event, payload: unknown) =>
        handleStreamStart(event, payload)
    )
    ipcMain.handle(IPC.AI_STREAM_ABORT, (event, payload: unknown) =>
        handleStreamAbort(event, payload)
    )
}
