import { ipcMain, type IpcMainInvokeEvent } from 'electron'
import type { Result } from '../../renderer/src/shared/types/result'
import { fail, ok } from '../../renderer/src/shared/utils/result'
import {
    preferencesPatchSchema,
    type PreferencesData
} from '../../renderer/src/shared/validators/preferences.schema'
import {
    INVALID_INPUT_MESSAGE,
    INVALID_REQUEST_MESSAGE,
    UNEXPECTED_ERROR_MESSAGE
} from '../services/storage/storage.constants'
import { getStorageRuntime } from '../services/storage/storage.provider'
import { assertTrustedSender } from './assert-trusted-sender'
import { IPC, type IpcChannel } from './channels'

/**
 * IPC của preferences (F4).
 *
 * BẤT BIẾN: chỉ hai thao tác, payload được validate lại 100% ở Main bằng đúng schema của F2, và
 * response chỉ chứa `{ generationSettings, theme }` — không có đường dẫn file, không có
 * `schemaVersion`, không có bất kỳ dữ liệu chat nào.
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
    console.error(`[settings.ipc] ${channel} failed: ${kind}`)
    return fail('UNKNOWN', UNEXPECTED_ERROR_MESSAGE)
}

/**
 * handlePreferencesGet
 *
 * Chức năng chính: trả preferences hiện tại (đã đọc lúc khởi động và validate).
 *
 * @param event Sự kiện IPC để kiểm tra nguồn gửi.
 * @returns `Result<PreferencesData>`.
 */
export async function handlePreferencesGet(
    event: IpcMainInvokeEvent
): Promise<Result<PreferencesData>> {
    if (!isTrustedSender(event)) return fail('INVALID_INPUT', INVALID_REQUEST_MESSAGE)

    try {
        return ok(getStorageRuntime().preferences.get())
    } catch (error: unknown) {
        return mapUnexpectedFailure(IPC.PREFERENCES_GET, error)
    }
}

/**
 * handlePreferencesSet
 *
 * Chức năng chính: cập nhật một phần preferences sau khi validate payload.
 *
 * Payload sai bị từ chối với `INVALID_INPUT` và KHÔNG chạm đĩa. Service trả về bộ preferences đầy
 * đủ sau khi hợp lệ (kể cả khi ghi đĩa thất bại — khi đó trả `STORAGE_WRITE_FAILED`).
 *
 * @param event Sự kiện IPC để kiểm tra nguồn gửi.
 * @param payload Payload thô do Renderer gửi (kiểu `unknown`).
 * @returns `Result<PreferencesData>`.
 */
export async function handlePreferencesSet(
    event: IpcMainInvokeEvent,
    payload: unknown
): Promise<Result<PreferencesData>> {
    if (!isTrustedSender(event)) return fail('INVALID_INPUT', INVALID_REQUEST_MESSAGE)

    // Dùng message cố định thay vì message của Zod: issues có thể chứa giá trị đã nhập.
    const parsed = preferencesPatchSchema.safeParse(payload)
    if (!parsed.success) return fail('INVALID_INPUT', INVALID_INPUT_MESSAGE)

    try {
        return await getStorageRuntime().preferences.update(parsed.data)
    } catch (error: unknown) {
        return mapUnexpectedFailure(IPC.PREFERENCES_SET, error)
    }
}

/**
 * registerSettingsIpc
 *
 * Chức năng chính: đăng ký hai handler preferences vào `ipcMain` (gọi một lần khi app ready).
 *
 * @example
 * ```ts
 * app.whenReady().then(() => registerSettingsIpc())
 * ```
 */
export function registerSettingsIpc(): void {
    ipcMain.handle(IPC.PREFERENCES_GET, (event) => handlePreferencesGet(event))
    ipcMain.handle(IPC.PREFERENCES_SET, (event, payload: unknown) =>
        handlePreferencesSet(event, payload)
    )
}
