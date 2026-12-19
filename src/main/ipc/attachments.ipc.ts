/**
 * IPC của tệp đính kèm (F10).
 *
 * BẤT BIẾN:
 * - Mọi handler validate nguồn gửi + payload Zod (strict) trước khi chạm service.
 * - Renderer chỉ gửi token workspace, đường dẫn tương đối, dải dòng hoặc id tệp đang chờ.
 *   KHÔNG bao giờ gửi nội dung tệp, đường dẫn tuyệt đối hay lời khẳng định đồng ý.
 * - Id tệp đính kèm được gắn với `event.sender.id` (cửa sổ tạo ra nó); cửa sổ khác không dùng được.
 * - Lỗi trả về là `Result` với mã + câu chữ an toàn; log chỉ kênh + loại lỗi.
 */
import { ipcMain, type IpcMainInvokeEvent } from 'electron'
import type { Result } from '../../renderer/src/shared/types/result'
import type {
    AttachmentConsentStatus,
    AttachmentPrepareData,
    AttachmentPreviewData
} from '../../renderer/src/shared/types/attachments'
import { fail } from '../../renderer/src/shared/utils/result'
import {
    attachmentIdRequestSchema,
    attachmentPrepareRequestSchema
} from '../../renderer/src/shared/validators/attachments.schema'
import {
    ATTACHMENT_INVALID_INPUT_MESSAGE,
    attachmentErrorMessage
} from '../../renderer/src/shared/constants/attachments.constants'
import { getAttachmentService } from '../services/attachments/attachment.provider'
import { assertTrustedSender } from './assert-trusted-sender'
import { IPC, type IpcChannel } from './channels'

/** Kiểm tra nguồn gửi không ném lỗi để handler trả `Result`. */
function isTrustedSender(event: IpcMainInvokeEvent): boolean {
    try {
        assertTrustedSender(event)
        return true
    } catch {
        return false
    }
}

/** Map lỗi ngoài dự kiến thành `Result` lỗi; log chỉ kênh + loại lỗi. */
function mapUnexpectedFailure(channel: IpcChannel, error: unknown): Result<never> {
    const kind = error instanceof Error ? error.name : typeof error
    console.error(`[attachments.ipc] ${channel} failed: ${kind}`)
    return fail('UNKNOWN', attachmentErrorMessage('UNKNOWN'))
}

/** Payload sai. */
function invalidInput<T>(): Result<T> {
    return fail('INVALID_INPUT', ATTACHMENT_INVALID_INPUT_MESSAGE)
}

/**
 * handleAttachmentsPrepare
 *
 * Chức năng chính: chuẩn bị một tệp/dải dòng để đính kèm.
 */
export async function handleAttachmentsPrepare(
    event: IpcMainInvokeEvent,
    payload: unknown
): Promise<Result<AttachmentPrepareData>> {
    if (!isTrustedSender(event)) return invalidInput()

    const parsed = attachmentPrepareRequestSchema.safeParse(payload)
    if (!parsed.success) return invalidInput()

    try {
        return await getAttachmentService().prepare(event.sender.id, {
            token: parsed.data.token,
            path: parsed.data.path,
            range: parsed.data.range ?? null
        })
    } catch (error: unknown) {
        return mapUnexpectedFailure(IPC.ATTACHMENTS_PREPARE, error)
    }
}

/**
 * handleAttachmentsGetPreview
 *
 * Chức năng chính: trả đúng văn bản đã che sẽ gửi (có trần preview).
 */
export async function handleAttachmentsGetPreview(
    event: IpcMainInvokeEvent,
    payload: unknown
): Promise<Result<AttachmentPreviewData>> {
    if (!isTrustedSender(event)) return invalidInput()

    const parsed = attachmentIdRequestSchema.safeParse(payload)
    if (!parsed.success) return invalidInput()

    try {
        return getAttachmentService().getPreview(event.sender.id, parsed.data.id)
    } catch (error: unknown) {
        return mapUnexpectedFailure(IPC.ATTACHMENTS_GET_PREVIEW, error)
    }
}

/**
 * handleAttachmentsDiscard
 *
 * Chức năng chính: bỏ một tệp đang chờ (idempotent).
 */
export async function handleAttachmentsDiscard(
    event: IpcMainInvokeEvent,
    payload: unknown
): Promise<Result<Record<string, never>>> {
    if (!isTrustedSender(event)) return invalidInput()

    const parsed = attachmentIdRequestSchema.safeParse(payload)
    if (!parsed.success) return invalidInput()

    try {
        return getAttachmentService().discard(event.sender.id, parsed.data.id)
    } catch (error: unknown) {
        return mapUnexpectedFailure(IPC.ATTACHMENTS_DISCARD, error)
    }
}

/**
 * handleAttachmentsGetConsentStatus
 *
 * Chức năng chính: trả trạng thái đồng ý (chỉ đọc, không nhạy cảm).
 */
export async function handleAttachmentsGetConsentStatus(
    event: IpcMainInvokeEvent
): Promise<Result<AttachmentConsentStatus>> {
    if (!isTrustedSender(event)) return invalidInput()
    try {
        return { ok: true, data: getAttachmentService().getConsentStatus() }
    } catch (error: unknown) {
        return mapUnexpectedFailure(IPC.ATTACHMENTS_GET_CONSENT_STATUS, error)
    }
}

/**
 * handleAttachmentsResetConsent
 *
 * Chức năng chính: xóa bản ghi đồng ý (bước tiếp theo sẽ hỏi lại).
 */
export async function handleAttachmentsResetConsent(
    event: IpcMainInvokeEvent
): Promise<Result<Record<string, never>>> {
    if (!isTrustedSender(event)) return invalidInput()
    try {
        return await getAttachmentService().resetConsent()
    } catch (error: unknown) {
        return mapUnexpectedFailure(IPC.ATTACHMENTS_RESET_CONSENT, error)
    }
}

/**
 * registerAttachmentsIpc
 *
 * Chức năng chính: đăng ký đúng năm kênh tệp đính kèm (không có kênh cấp consent từ Renderer).
 */
export function registerAttachmentsIpc(): void {
    ipcMain.handle(IPC.ATTACHMENTS_PREPARE, (event, payload: unknown) =>
        handleAttachmentsPrepare(event, payload)
    )
    ipcMain.handle(IPC.ATTACHMENTS_GET_PREVIEW, (event, payload: unknown) =>
        handleAttachmentsGetPreview(event, payload)
    )
    ipcMain.handle(IPC.ATTACHMENTS_DISCARD, (event, payload: unknown) =>
        handleAttachmentsDiscard(event, payload)
    )
    ipcMain.handle(IPC.ATTACHMENTS_GET_CONSENT_STATUS, (event) =>
        handleAttachmentsGetConsentStatus(event)
    )
    ipcMain.handle(IPC.ATTACHMENTS_RESET_CONSENT, (event) => handleAttachmentsResetConsent(event))
}
