/**
 * IPC mở liên kết ngoài (F7, D4).
 *
 * BẤT BIẾN:
 * - Chỉ MỘT kênh `external:open`, một tham số `{ url }`, Zod validate và từ chối field thừa.
 * - Validate lại từ đầu ở Main: không tin URL Renderer gửi.
 * - Chỉ `http`, `https`, `mailto`; từ chối URL có `user:pass@`, URL quá dài, scheme lạ.
 * - Chỉ sau khi validate mới gọi `shell.openExternal`; không thêm capability nào khác.
 * - Log không chứa URL hay nội dung tin nhắn.
 */
import { ipcMain, shell, type IpcMainInvokeEvent } from 'electron'
import { z } from 'zod'
import type { ExternalOpenData } from '../../renderer/src/shared/types/external'
import type { AppErrorCode, Result } from '../../renderer/src/shared/types/result'
import { fail, ok } from '../../renderer/src/shared/utils/result'
import { assertTrustedSender } from './assert-trusted-sender'
import { IPC } from './channels'

/** Trần ký tự của URL được phép mở (trùng giới hạn render, Main vẫn kiểm tra độc lập). */
export const MAX_EXTERNAL_URL_LENGTH = 2_048

/** Scheme được phép mở. */
const ALLOWED_PROTOCOLS: readonly string[] = ['http:', 'https:', 'mailto:']

/**
 * Ký tự bị loại bỏ trước khi parse: điều khiển, khoảng trắng, bidi, zero-width.
 *
 * Đây là bản sao độc lập ở Main của logic phía Renderer: Main không import logic Renderer cho một
 * bước bảo mật, để một thay đổi ở Renderer không thể nới lỏng kiểm tra của Main.
 */
const IGNORED_URL_CHARACTERS =
    // eslint-disable-next-line no-control-regex -- ký tự điều khiển chính là thứ cần loại bỏ ở đây
    /[\u0000-\u0020\u007f-\u009f\u00a0\u1680\u2000-\u200f\u2028-\u202e\u202f\u205f-\u2069\ufeff\u3000]/g

/** Payload hợp lệ: đúng một field `url`. */
export const externalOpenRequestSchema = z.strictObject({
    url: z.string().min(1).max(MAX_EXTERNAL_URL_LENGTH)
})

/** Payload đã validate. */
export type ExternalOpenRequestPayload = z.infer<typeof externalOpenRequestSchema>

/** URL không parse được hoặc quá dài. */
export const INVALID_URL_MESSAGE = 'Địa chỉ liên kết không hợp lệ.'

/** Scheme bị từ chối. */
export const URL_SCHEME_NOT_ALLOWED_MESSAGE =
    'Chỉ mở được liên kết http, https hoặc mailto từ câu trả lời của AI.'

/** Không mở được bằng trình duyệt mặc định. */
export const EXTERNAL_OPEN_FAILED_MESSAGE =
    'Không mở được liên kết bằng trình duyệt mặc định. Vui lòng thử lại.'

/** Yêu cầu sai (payload hoặc nguồn gửi). */
export const INVALID_REQUEST_MESSAGE = 'Yêu cầu không hợp lệ.'

/** Kết quả validate URL ở Main. */
export type ExternalUrlValidation =
    | { readonly ok: true; readonly url: string }
    | { readonly ok: false; readonly code: AppErrorCode }

/**
 * validateExternalUrl
 *
 * Chức năng chính: chuẩn hóa và kiểm tra một URL trước khi mở ra ngoài.
 *
 * @param raw Chuỗi URL thô từ Renderer.
 * @returns `{ ok: true, url }` với URL đã chuẩn hóa, hoặc `{ ok: false, code }`.
 *
 * @example
 * ```ts
 * validateExternalUrl('https://example.com') // { ok: true, url: 'https://example.com/' }
 * validateExternalUrl('file:///etc/passwd') // { ok: false, code: 'URL_SCHEME_NOT_ALLOWED' }
 * ```
 */
export function validateExternalUrl(raw: string): ExternalUrlValidation {
    const cleaned = raw.replace(IGNORED_URL_CHARACTERS, '').trim()
    if (cleaned.length === 0 || cleaned.length > MAX_EXTERNAL_URL_LENGTH) {
        return { ok: false, code: 'INVALID_URL' }
    }

    let parsed: URL
    try {
        parsed = new URL(cleaned)
    } catch {
        return { ok: false, code: 'INVALID_URL' }
    }

    if (!ALLOWED_PROTOCOLS.includes(parsed.protocol)) {
        return { ok: false, code: 'URL_SCHEME_NOT_ALLOWED' }
    }

    if (parsed.username !== '' || parsed.password !== '') {
        return { ok: false, code: 'INVALID_URL' }
    }

    if (parsed.protocol === 'mailto:') {
        if (parsed.pathname.trim().length === 0) return { ok: false, code: 'INVALID_URL' }
    } else if (parsed.hostname.length === 0) {
        return { ok: false, code: 'INVALID_URL' }
    }

    if (parsed.href.length > MAX_EXTERNAL_URL_LENGTH) return { ok: false, code: 'INVALID_URL' }

    return { ok: true, url: parsed.href }
}

/** Kiểm tra nguồn gửi mà không ném lỗi để handler trả `Result`. */
function isTrustedSender(event: IpcMainInvokeEvent): boolean {
    try {
        assertTrustedSender(event)
        return true
    } catch {
        return false
    }
}

/**
 * handleExternalOpen
 *
 * Chức năng chính: xử lý `external:open` — validate nguồn gửi, payload, URL rồi mới mở.
 *
 * @param event Sự kiện IPC để kiểm tra nguồn gửi.
 * @param payload Payload thô do Renderer gửi (phải validate).
 * @returns `Result<ExternalOpenData>` với lỗi có mã ổn định.
 */
export async function handleExternalOpen(
    event: IpcMainInvokeEvent,
    payload: unknown
): Promise<Result<ExternalOpenData>> {
    if (!isTrustedSender(event)) return fail('INVALID_INPUT', INVALID_REQUEST_MESSAGE)

    const parsed = externalOpenRequestSchema.safeParse(payload)
    if (!parsed.success) return fail('INVALID_URL', INVALID_URL_MESSAGE)

    const validation = validateExternalUrl(parsed.data.url)
    if (!validation.ok) {
        return fail(
            validation.code,
            validation.code === 'URL_SCHEME_NOT_ALLOWED'
                ? URL_SCHEME_NOT_ALLOWED_MESSAGE
                : INVALID_URL_MESSAGE
        )
    }

    try {
        await shell.openExternal(validation.url)
        return ok({ opened: true })
    } catch (error: unknown) {
        // Chỉ ghi loại lỗi: URL và nội dung tin nhắn không bao giờ vào log.
        console.error(
            `[external.ipc] ${IPC.EXTERNAL_OPEN} failed:`,
            error instanceof Error ? error.name : typeof error
        )
        return fail('EXTERNAL_OPEN_FAILED', EXTERNAL_OPEN_FAILED_MESSAGE)
    }
}

/**
 * registerExternalIpc
 *
 * Chức năng chính: đăng ký duy nhất kênh `external:open` khi app ready.
 *
 * @example
 * ```ts
 * app.whenReady().then(() => registerExternalIpc())
 * ```
 */
export function registerExternalIpc(): void {
    ipcMain.handle(IPC.EXTERNAL_OPEN, (event, payload: unknown) =>
        handleExternalOpen(event, payload)
    )
}
