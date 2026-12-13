import { ipcMain, type IpcMainInvokeEvent } from 'electron'
import type { Result } from '../../renderer/src/shared/types/result'
import type { StorageStatus } from '../../renderer/src/shared/types/storage'
import { fail, ok } from '../../renderer/src/shared/utils/result'
import { storageDismissRequestSchema } from '../../renderer/src/shared/validators/storage.schema'
import {
    INVALID_INPUT_MESSAGE,
    INVALID_REQUEST_MESSAGE,
    UNEXPECTED_ERROR_MESSAGE
} from '../services/storage/storage.constants'
import { getStorageRuntime } from '../services/storage/storage.provider'
import { assertTrustedSender } from './assert-trusted-sender'
import { IPC, type IpcChannel } from './channels'

/**
 * IPC trạng thái lưu trữ (F4).
 *
 * BẤT BIẾN: response chỉ có `{ readOnly, writeHealthy, notices }`. Không đường dẫn file, không nội
 * dung file, không văn bản lỗi thô của hệ điều hành — banner ở Renderer chỉ cần loại thông báo.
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
    console.error(`[storage.ipc] ${channel} failed: ${kind}`)
    return fail('UNKNOWN', UNEXPECTED_ERROR_MESSAGE)
}

/**
 * handleStorageStatus
 *
 * Chức năng chính: trả ảnh chụp trạng thái lưu trữ không nhạy cảm.
 *
 * @param event Sự kiện IPC để kiểm tra nguồn gửi.
 * @returns `Result<StorageStatus>`.
 */
export async function handleStorageStatus(
    event: IpcMainInvokeEvent
): Promise<Result<StorageStatus>> {
    if (!isTrustedSender(event)) return fail('INVALID_INPUT', INVALID_REQUEST_MESSAGE)

    try {
        return ok(getStorageRuntime().status.snapshot())
    } catch (error: unknown) {
        return mapUnexpectedFailure(IPC.STORAGE_STATUS, error)
    }
}

/**
 * handleStorageDismissNotice
 *
 * Chức năng chính: bỏ các thông báo lưu trữ theo id (idempotent; id lạ bị bỏ qua).
 *
 * @param event Sự kiện IPC để kiểm tra nguồn gửi.
 * @param payload Payload thô `{ notices: string[] }`.
 * @returns `Result<void>`.
 */
export async function handleStorageDismissNotice(
    event: IpcMainInvokeEvent,
    payload: unknown
): Promise<Result<void>> {
    if (!isTrustedSender(event)) return fail('INVALID_INPUT', INVALID_REQUEST_MESSAGE)

    const parsed = storageDismissRequestSchema.safeParse(payload)
    if (!parsed.success) return fail('INVALID_INPUT', INVALID_INPUT_MESSAGE)

    try {
        getStorageRuntime().status.dismiss(parsed.data.notices)
        return ok(undefined)
    } catch (error: unknown) {
        return mapUnexpectedFailure(IPC.STORAGE_DISMISS_NOTICE, error)
    }
}

/**
 * registerStorageIpc
 *
 * Chức năng chính: đăng ký hai handler trạng thái lưu trữ vào `ipcMain`.
 *
 * @example
 * ```ts
 * app.whenReady().then(() => registerStorageIpc())
 * ```
 */
export function registerStorageIpc(): void {
    ipcMain.handle(IPC.STORAGE_STATUS, (event) => handleStorageStatus(event))
    ipcMain.handle(IPC.STORAGE_DISMISS_NOTICE, (event, payload: unknown) =>
        handleStorageDismissNotice(event, payload)
    )
}
