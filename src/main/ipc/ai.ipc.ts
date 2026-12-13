import { ipcMain, type IpcMainInvokeEvent } from 'electron'
import type { ChatSendResult, ConnectionCheckReport } from '../../renderer/src/shared/types/ai'
import type { Result } from '../../renderer/src/shared/types/result'
import { fail } from '../../renderer/src/shared/utils/result'
import { chatSendRequestSchema } from '../../renderer/src/shared/validators/chat.schema'
import {
    INVALID_INPUT_MESSAGE,
    INVALID_REQUEST_MESSAGE,
    UNEXPECTED_ERROR_MESSAGE
} from '../services/ai/ai.constants'
import { getChatProvider } from '../services/ai/ai.provider'
import { assertTrustedSender } from './assert-trusted-sender'
import { IPC, type IpcChannel } from './channels'

/**
 * Kiểm tra nguồn gửi mà không ném lỗi, để handler trả `Result` lỗi thay vì để exception thoát ra.
 */
function isTrustedSender(event: IpcMainInvokeEvent): boolean {
    try {
        assertTrustedSender(event)
        return true
    } catch {
        return false
    }
}

/**
 * Map lỗi ngoài dự kiến thành `Result` lỗi chung chung.
 *
 * Log CHỈ ghi tên kênh và loại lỗi. Không bao giờ ghi `error.message`, stack, payload hay nội dung
 * tin nhắn: chúng có thể chứa dữ liệu người dùng hoặc chi tiết nội bộ.
 */
function mapUnexpectedFailure(channel: IpcChannel, error: unknown): Result<never> {
    const kind = error instanceof Error ? error.name : typeof error
    console.error(`[ai.ipc] ${channel} failed: ${kind}`)
    return fail('UNKNOWN', UNEXPECTED_ERROR_MESSAGE)
}

/**
 * handleChatSend
 *
 * Chức năng chính: xử lý `chat:send` — validate nguồn gửi, validate payload bằng Zod, rồi nhờ
 * provider gọi NVIDIA (không streaming).
 *
 * Không kiểm tra API Key ở đây: provider tự lấy key qua credential service và trả lỗi
 * `NOT_CONFIGURED`/`SECURE_STORAGE_UNAVAILABLE` trước khi gọi mạng.
 *
 * @param event Sự kiện IPC để kiểm tra nguồn gửi.
 * @param payload Payload thô do Renderer gửi (kiểu `unknown`, phải validate).
 * @returns `Result<ChatSendResult>` đã chuẩn hóa.
 *
 * @example
 * ```ts
 * ipcMain.handle(IPC.CHAT_SEND, (event, payload) => handleChatSend(event, payload))
 * ```
 */
export async function handleChatSend(
    event: IpcMainInvokeEvent,
    payload: unknown
): Promise<Result<ChatSendResult>> {
    if (!isTrustedSender(event)) return fail('INVALID_INPUT', INVALID_REQUEST_MESSAGE)

    // Dùng message cố định thay vì message của Zod: issues có thể chứa nội dung tin nhắn.
    const parsed = chatSendRequestSchema.safeParse(payload)
    if (!parsed.success) return fail('INVALID_INPUT', INVALID_INPUT_MESSAGE)

    try {
        return await getChatProvider().send(parsed.data)
    } catch (error: unknown) {
        return mapUnexpectedFailure(IPC.CHAT_SEND, error)
    }
}

/**
 * handleConnectionCheck
 *
 * Chức năng chính: xử lý `connection:check` — kiểm tra key + kết nối + model bằng yêu cầu nhỏ
 * nhất có thể.
 *
 * Không nhận payload: Renderer không được ảnh hưởng tới nội dung, model hay tham số của lượt gọi.
 *
 * @param event Sự kiện IPC để kiểm tra nguồn gửi.
 * @returns `Result<ConnectionCheckReport>`.
 *
 * @example
 * ```ts
 * ipcMain.handle(IPC.CONNECTION_CHECK, (event) => handleConnectionCheck(event))
 * ```
 */
export async function handleConnectionCheck(
    event: IpcMainInvokeEvent
): Promise<Result<ConnectionCheckReport>> {
    if (!isTrustedSender(event)) return fail('INVALID_INPUT', INVALID_REQUEST_MESSAGE)

    try {
        return await getChatProvider().checkConnection()
    } catch (error: unknown) {
        return mapUnexpectedFailure(IPC.CONNECTION_CHECK, error)
    }
}

/**
 * registerAiIpc
 *
 * Chức năng chính: đăng ký hai handler AI vào `ipcMain`, được gọi một lần khi app `ready`.
 *
 * Chỉ hai kênh này tồn tại; không có kênh nào cho phép đọc key hay đổi model.
 *
 * @example
 * ```ts
 * app.whenReady().then(() => registerAiIpc())
 * ```
 */
export function registerAiIpc(): void {
    ipcMain.handle(IPC.CHAT_SEND, (event, payload: unknown) => handleChatSend(event, payload))
    ipcMain.handle(IPC.CONNECTION_CHECK, (event) => handleConnectionCheck(event))
}
