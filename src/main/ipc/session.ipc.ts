import { BrowserWindow, ipcMain, type IpcMainInvokeEvent } from 'electron'
import type { Result } from '../../renderer/src/shared/types/result'
import type {
    SessionDeleteData,
    SessionGetData,
    SessionMutationData,
    SessionsChangedEvent,
    SessionsListData
} from '../../renderer/src/shared/types/session'
import { fail, ok } from '../../renderer/src/shared/utils/result'
import {
    sessionIdRequestSchema,
    sessionRenameRequestSchema,
    sessionsChangedEventSchema
} from '../../renderer/src/shared/validators/sessionIpc.schema'
import {
    INVALID_INPUT_MESSAGE,
    INVALID_REQUEST_MESSAGE,
    UNEXPECTED_ERROR_MESSAGE
} from '../services/storage/storage.constants'
import { getStorageRuntime } from '../services/storage/storage.provider'
import { getSessionService } from '../services/storage/session.provider'
import { assertTrustedSender } from './assert-trusted-sender'
import { IPC, type IpcChannel } from './channels'

/**
 * IPC của miền session (F5).
 *
 * BẤT BIẾN:
 * - Mọi handler validate nguồn gửi và payload bằng Zod trước khi chạm business logic.
 * - Chỉ năm kênh request/response; `sessions:get` là ĐỌC, không có kênh ghi tin nhắn nào.
 * - Sự kiện `sessions:changed` chỉ chứa metadata index (id, tiêu đề, thời gian, số tin nhắn) —
 *   không có nội dung tin nhắn, không có đường dẫn file.
 * - Không log tiêu đề hay payload.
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

/** Map lỗi ngoài dự kiến thành `Result` lỗi; log chỉ ghi tên kênh. */
function mapUnexpectedFailure(channel: IpcChannel, error: unknown): Result<never> {
    const kind = error instanceof Error ? error.name : typeof error
    console.error(`[session.ipc] ${channel} failed: ${kind}`)
    return fail('UNKNOWN', UNEXPECTED_ERROR_MESSAGE)
}

/**
 * Gửi sự kiện tới mọi cửa sổ còn sống; bỏ qua cửa sổ đã hủy.
 *
 * Validate lại hình dạng trước khi phát (defense in depth): Preload có guard riêng, nhưng Main
 * không nên phát một payload sai do lỗi lập trình.
 */
function broadcast(event: SessionsChangedEvent): void {
    const parsed = sessionsChangedEventSchema.safeParse(event)
    if (!parsed.success) {
        console.error(`[session.ipc] ${IPC.SESSIONS_CHANGED} invalid payload`)
        return
    }

    for (const window of BrowserWindow.getAllWindows()) {
        if (window.isDestroyed()) continue

        try {
            window.webContents.send(IPC.SESSIONS_CHANGED, parsed.data)
        } catch {
            // Cửa sổ vừa đóng giữa vòng lặp: bỏ qua, không có gì để sửa.
        }
    }
}

/**
 * handleSessionsList
 *
 * Chức năng chính: trả danh sách session đã sắp xếp theo D1.
 *
 * @param event Sự kiện IPC để kiểm tra nguồn gửi.
 * @returns `Result<SessionsListData>`.
 */
export async function handleSessionsList(
    event: IpcMainInvokeEvent
): Promise<Result<SessionsListData>> {
    if (!isTrustedSender(event)) return fail('INVALID_INPUT', INVALID_REQUEST_MESSAGE)

    try {
        return ok({ sessions: getSessionService().list() })
    } catch (error: unknown) {
        return mapUnexpectedFailure(IPC.SESSIONS_LIST, error)
    }
}

/**
 * handleSessionsCreate
 *
 * Chức năng chính: tạo session mới. Không nhận payload: id và tiêu đề do Main quyết định.
 *
 * @param event Sự kiện IPC để kiểm tra nguồn gửi.
 * @returns `Result<SessionMutationData>`.
 */
export async function handleSessionsCreate(
    event: IpcMainInvokeEvent
): Promise<Result<SessionMutationData>> {
    if (!isTrustedSender(event)) return fail('INVALID_INPUT', INVALID_REQUEST_MESSAGE)

    try {
        return await getSessionService().create()
    } catch (error: unknown) {
        return mapUnexpectedFailure(IPC.SESSIONS_CREATE, error)
    }
}

/**
 * handleSessionsRename
 *
 * Chức năng chính: đổi tên session sau khi validate payload.
 *
 * @param event Sự kiện IPC để kiểm tra nguồn gửi.
 * @param payload Payload thô `{ id, title }`.
 * @returns `Result<SessionMutationData>`.
 */
export async function handleSessionsRename(
    event: IpcMainInvokeEvent,
    payload: unknown
): Promise<Result<SessionMutationData>> {
    if (!isTrustedSender(event)) return fail('INVALID_INPUT', INVALID_REQUEST_MESSAGE)

    const parsed = sessionRenameRequestSchema.safeParse(payload)
    if (!parsed.success) return fail('INVALID_INPUT', INVALID_INPUT_MESSAGE)

    try {
        return await getSessionService().rename(parsed.data.id, parsed.data.title)
    } catch (error: unknown) {
        return mapUnexpectedFailure(IPC.SESSIONS_RENAME, error)
    }
}

/**
 * handleSessionsDelete
 *
 * Chức năng chính: xóa session (idempotent: id không tồn tại vẫn thành công).
 *
 * @param event Sự kiện IPC để kiểm tra nguồn gửi.
 * @param payload Payload thô `{ id }`.
 * @returns `Result<SessionDeleteData>`.
 */
export async function handleSessionsDelete(
    event: IpcMainInvokeEvent,
    payload: unknown
): Promise<Result<SessionDeleteData>> {
    if (!isTrustedSender(event)) return fail('INVALID_INPUT', INVALID_REQUEST_MESSAGE)

    const parsed = sessionIdRequestSchema.safeParse(payload)
    if (!parsed.success) return fail('INVALID_INPUT', INVALID_INPUT_MESSAGE)

    try {
        return await getSessionService().remove(parsed.data.id)
    } catch (error: unknown) {
        return mapUnexpectedFailure(IPC.SESSIONS_DELETE, error)
    }
}

/**
 * handleSessionsGet
 *
 * Chức năng chính: đọc một session đầy đủ (chỉ đọc; F6 dùng để hiển thị tin nhắn).
 *
 * @param event Sự kiện IPC để kiểm tra nguồn gửi.
 * @param payload Payload thô `{ id }`.
 * @returns `Result<SessionGetData>`.
 */
export async function handleSessionsGet(
    event: IpcMainInvokeEvent,
    payload: unknown
): Promise<Result<SessionGetData>> {
    if (!isTrustedSender(event)) return fail('INVALID_INPUT', INVALID_REQUEST_MESSAGE)

    const parsed = sessionIdRequestSchema.safeParse(payload)
    if (!parsed.success) return fail('INVALID_INPUT', INVALID_INPUT_MESSAGE)

    try {
        return await getSessionService().get(parsed.data.id)
    } catch (error: unknown) {
        return mapUnexpectedFailure(IPC.SESSIONS_GET, error)
    }
}

/**
 * registerSessionIpc
 *
 * Chức năng chính: đăng ký năm handler session và cầu nối sự kiện thay đổi tới các cửa sổ.
 *
 * Gọi một lần khi app ready. Nếu F4 đã dựng lại index lúc khởi động, phát thêm `reloaded` để các
 * cửa sổ (nếu có) tải lại danh sách.
 *
 * @example
 * ```ts
 * app.whenReady().then(() => registerSessionIpc())
 * ```
 */
export function registerSessionIpc(): void {
    ipcMain.handle(IPC.SESSIONS_LIST, (event) => handleSessionsList(event))
    ipcMain.handle(IPC.SESSIONS_CREATE, (event) => handleSessionsCreate(event))
    ipcMain.handle(IPC.SESSIONS_RENAME, (event, payload: unknown) =>
        handleSessionsRename(event, payload)
    )
    ipcMain.handle(IPC.SESSIONS_DELETE, (event, payload: unknown) =>
        handleSessionsDelete(event, payload)
    )
    ipcMain.handle(IPC.SESSIONS_GET, (event, payload: unknown) => handleSessionsGet(event, payload))

    getSessionService().onChange(broadcast)

    if (getStorageRuntime().wasIndexRebuiltAtStartup()) {
        getSessionService().notifyIndexReloaded()
    }
}
