import { ipcMain, type IpcMainInvokeEvent, type WebContents } from 'electron'
import type { Result } from '../../renderer/src/shared/types/result'
import type {
    ChatAbortData,
    ChatGetActiveData,
    ChatRetryData,
    ChatStreamEvent,
    ChatSubmitData
} from '../../renderer/src/shared/types/chat'
import { fail } from '../../renderer/src/shared/utils/result'
import {
    chatSessionRequestSchema,
    chatSubmitRequestSchema
} from '../../renderer/src/shared/validators/chatIpc.schema'
import { INVALID_REQUEST_MESSAGE, UNEXPECTED_ERROR_MESSAGE } from '../services/ai/ai.constants'
import { getChatService } from '../services/chat/chat.provider'
import type { ChatTarget } from '../services/chat/chat.service'
import { createWebContentsTarget } from '../services/ai/stream.provider'
import { assertTrustedSender } from './assert-trusted-sender'
import { IPC, type IpcChannel } from './channels'

/**
 * IPC của chat (F6).
 *
 * BẤT BIẾN:
 * - Renderer chỉ gửi `{ sessionId, text }` (submit) hoặc `{ sessionId }` (abort/retry). Không lịch
 *   sử, role, settings, key, model hay URL.
 * - Sự kiện chỉ tới ĐÚNG `webContents` đã mở stream; không broadcast.
 * - Payload validate bằng Zod; nguồn gửi validate theo `security.md`; lỗi trả về là mã ổn định.
 */

/** Kiểm tra nguồn gửi mà không ném lỗi để handler trả `Result` lỗi. */
function isTrustedSender(event: IpcMainInvokeEvent): boolean {
    try {
        assertTrustedSender(event)
        return true
    } catch {
        return false
    }
}

/** Map lỗi ngoài dự kiến thành `Result` lỗi; log chỉ ghi kênh. */
function mapUnexpectedFailure(channel: IpcChannel, error: unknown): Result<never> {
    const kind = error instanceof Error ? error.name : typeof error
    console.error(`[chat.ipc] ${channel} failed: ${kind}`)
    return fail('UNKNOWN', UNEXPECTED_ERROR_MESSAGE)
}

/**
 * createChatTarget
 *
 * Chức năng chính: bọc `webContents` của cửa sổ khởi tạo thành `ChatTarget` cho orchestrator.
 *
 * @param webContents WebContents của cửa sổ gửi yêu cầu.
 * @returns Target chỉ gửi sự kiện tới cửa sổ này.
 */
function createChatTarget(webContents: WebContents): ChatTarget {
    const base = createWebContentsTarget(webContents)

    return {
        id: webContents.id,
        isDestroyed: () => webContents.isDestroyed(),
        send: (event: ChatStreamEvent) => {
            if (webContents.isDestroyed()) return
            try {
                webContents.send(IPC.CHAT_STREAM_EVENT, event)
            } catch {
                // Cửa sổ vừa đóng: bỏ qua, orchestrator sẽ nhận tín hiệu gone và ghi interrupted.
            }
        },
        onGone: (listener) => base.onGone(listener)
    }
}

/**
 * handleChatSubmit
 *
 * Chức năng chính: xử lý `chat:submit` — lưu tin nhắn và mở stream.
 *
 * @param event Sự kiện IPC (kiểm tra nguồn gửi + lấy `webContents` đích).
 * @param payload Payload thô `{ sessionId, text }`.
 * @returns `Result<ChatSubmitData>`.
 */
export async function handleChatSubmit(
    event: IpcMainInvokeEvent,
    payload: unknown
): Promise<Result<ChatSubmitData>> {
    if (!isTrustedSender(event)) return fail('INVALID_INPUT', INVALID_REQUEST_MESSAGE)

    const parsed = chatSubmitRequestSchema.safeParse(payload)
    if (!parsed.success) return fail('INVALID_INPUT', INVALID_REQUEST_MESSAGE)

    try {
        return await getChatService().submit({
            sessionId: parsed.data.sessionId,
            text: parsed.data.text,
            ...(parsed.data.attachmentIds ? { attachmentIds: parsed.data.attachmentIds } : {}),
            target: createChatTarget(event.sender)
        })
    } catch (error: unknown) {
        return mapUnexpectedFailure(IPC.CHAT_SUBMIT, error)
    }
}

/**
 * handleChatAbort
 *
 * Chức năng chính: xử lý `chat:abort` — dừng câu trả lời của session (idempotent).
 *
 * @param event Sự kiện IPC.
 * @param payload Payload thô `{ sessionId }`.
 * @returns `Result<ChatAbortData>`.
 */
export async function handleChatAbort(
    event: IpcMainInvokeEvent,
    payload: unknown
): Promise<Result<ChatAbortData>> {
    if (!isTrustedSender(event)) return fail('INVALID_INPUT', INVALID_REQUEST_MESSAGE)

    const parsed = chatSessionRequestSchema.safeParse(payload)
    if (!parsed.success) return fail('INVALID_INPUT', INVALID_REQUEST_MESSAGE)

    try {
        return await getChatService().abort(parsed.data.sessionId)
    } catch (error: unknown) {
        return mapUnexpectedFailure(IPC.CHAT_ABORT, error)
    }
}

/**
 * handleChatRetry
 *
 * Chức năng chính: xử lý `chat:retry` — thử lại câu trả lời lỗi/đã dừng cuối cùng.
 *
 * @param event Sự kiện IPC.
 * @param payload Payload thô `{ sessionId }`.
 * @returns `Result<ChatRetryData>`.
 */
export async function handleChatRetry(
    event: IpcMainInvokeEvent,
    payload: unknown
): Promise<Result<ChatRetryData>> {
    if (!isTrustedSender(event)) return fail('INVALID_INPUT', INVALID_REQUEST_MESSAGE)

    const parsed = chatSessionRequestSchema.safeParse(payload)
    if (!parsed.success) return fail('INVALID_INPUT', INVALID_REQUEST_MESSAGE)

    try {
        return await getChatService().retry({
            sessionId: parsed.data.sessionId,
            target: createChatTarget(event.sender)
        })
    } catch (error: unknown) {
        return mapUnexpectedFailure(IPC.CHAT_RETRY, error)
    }
}

/**
 * handleChatGetActive
 *
 * Chức năng chính: trả ảnh chụp các luồng đang chạy cho Renderer vừa tải lại.
 *
 * @param event Sự kiện IPC.
 * @returns `Result<ChatGetActiveData>`.
 */
export async function handleChatGetActive(
    event: IpcMainInvokeEvent
): Promise<Result<ChatGetActiveData>> {
    if (!isTrustedSender(event)) return fail('INVALID_INPUT', INVALID_REQUEST_MESSAGE)

    try {
        return { ok: true, data: getChatService().getActive() }
    } catch (error: unknown) {
        return mapUnexpectedFailure(IPC.CHAT_GET_ACTIVE, error)
    }
}

/**
 * registerChatIpc
 *
 * Chức năng chính: đăng ký bốn handler chat vào `ipcMain` (gọi một lần khi app ready).
 *
 * @example
 * ```ts
 * app.whenReady().then(() => registerChatIpc())
 * ```
 */
export function registerChatIpc(): void {
    ipcMain.handle(IPC.CHAT_SUBMIT, (event, payload: unknown) => handleChatSubmit(event, payload))
    ipcMain.handle(IPC.CHAT_ABORT, (event, payload: unknown) => handleChatAbort(event, payload))
    ipcMain.handle(IPC.CHAT_RETRY, (event, payload: unknown) => handleChatRetry(event, payload))
    ipcMain.handle(IPC.CHAT_GET_ACTIVE, (event) => handleChatGetActive(event))
}
