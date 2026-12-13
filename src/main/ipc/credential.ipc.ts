import { ipcMain, type IpcMainInvokeEvent } from 'electron'
import type { CredentialStatus } from '../../renderer/src/shared/types/credential'
import type { Result } from '../../renderer/src/shared/types/result'
import { fail, ok } from '../../renderer/src/shared/utils/result'
import {
    INVALID_INPUT_MESSAGE,
    INVALID_REQUEST_MESSAGE,
    UNEXPECTED_ERROR_MESSAGE
} from '../services/security/credential.constants'
import { getCredentialService } from '../services/security/credential.provider'
import { credentialsSetRequestSchema } from '../services/security/credential.schema'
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
 * Log CHỈ ghi tên kênh và loại lỗi. Không bao giờ ghi `error.message`, stack, hay payload vì
 * chúng có thể chứa API Key.
 */
function mapUnexpectedFailure(channel: IpcChannel, error: unknown): Result<never> {
    const kind = error instanceof Error ? error.name : typeof error
    console.error(`[credential.ipc] ${channel} failed: ${kind}`)
    return fail('UNKNOWN', UNEXPECTED_ERROR_MESSAGE)
}

/**
 * handleCredentialsSet
 *
 * Chức năng chính: xử lý `credentials:set` — validate nguồn gửi, validate payload bằng Zod, rồi
 * nhờ service mã hóa và lưu key.
 *
 * Response chỉ chứa `CredentialStatus`, không bao giờ echo lại key (kể cả dạng che hay độ dài).
 *
 * @param event Sự kiện IPC để kiểm tra nguồn gửi.
 * @param payload Payload thô do Renderer gửi (kiểu `unknown`, phải validate).
 * @returns `Result<CredentialStatus>`.
 *
 * @example
 * ```ts
 * ipcMain.handle(IPC.CREDENTIAL_SET, (event, payload) => handleCredentialsSet(event, payload))
 * ```
 */
export async function handleCredentialsSet(
    event: IpcMainInvokeEvent,
    payload: unknown
): Promise<Result<CredentialStatus>> {
    if (!isTrustedSender(event)) return fail('INVALID_INPUT', INVALID_REQUEST_MESSAGE)

    // Dùng message cố định thay vì message của Zod: issues có thể chứa giá trị đã nhập.
    const parsed = credentialsSetRequestSchema.safeParse(payload)
    if (!parsed.success) return fail('INVALID_INPUT', INVALID_INPUT_MESSAGE)

    try {
        return await getCredentialService().set(parsed.data.apiKey)
    } catch (error: unknown) {
        return mapUnexpectedFailure(IPC.CREDENTIAL_SET, error)
    }
}

/**
 * handleCredentialsStatus
 *
 * Chức năng chính: xử lý `credentials:status` — trả trạng thái không nhạy cảm.
 *
 * Chỉ đọc metadata (file có tồn tại và giải mã được không); không trả key, không trả độ dài key.
 *
 * @param event Sự kiện IPC để kiểm tra nguồn gửi.
 * @returns `Result<CredentialStatus>`.
 */
export async function handleCredentialsStatus(
    event: IpcMainInvokeEvent
): Promise<Result<CredentialStatus>> {
    if (!isTrustedSender(event)) return fail('INVALID_INPUT', INVALID_REQUEST_MESSAGE)

    try {
        return ok(await getCredentialService().getStatus())
    } catch (error: unknown) {
        return mapUnexpectedFailure(IPC.CREDENTIAL_STATUS, error)
    }
}

/**
 * handleCredentialsClear
 *
 * Chức năng chính: xử lý `credentials:clear` — xóa key đã lưu (idempotent) và trả trạng thái mới.
 *
 * @param event Sự kiện IPC để kiểm tra nguồn gửi.
 * @returns `Result<CredentialStatus>`.
 */
export async function handleCredentialsClear(
    event: IpcMainInvokeEvent
): Promise<Result<CredentialStatus>> {
    if (!isTrustedSender(event)) return fail('INVALID_INPUT', INVALID_REQUEST_MESSAGE)

    try {
        return await getCredentialService().clear()
    } catch (error: unknown) {
        return mapUnexpectedFailure(IPC.CREDENTIAL_CLEAR, error)
    }
}

/**
 * registerCredentialIpc
 *
 * Chức năng chính: đăng ký ba handler credential vào `ipcMain`, được gọi một lần khi app `ready`.
 *
 * Chỉ ba kênh này tồn tại. Getter nội bộ `getKeyForMainUse` cố tình KHÔNG được đăng ký.
 *
 * @example
 * ```ts
 * app.whenReady().then(() => registerCredentialIpc())
 * ```
 */
export function registerCredentialIpc(): void {
    ipcMain.handle(IPC.CREDENTIAL_SET, (event, payload: unknown) =>
        handleCredentialsSet(event, payload)
    )
    ipcMain.handle(IPC.CREDENTIAL_STATUS, (event) => handleCredentialsStatus(event))
    ipcMain.handle(IPC.CREDENTIAL_CLEAR, (event) => handleCredentialsClear(event))
}
