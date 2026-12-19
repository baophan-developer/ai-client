/**
 * Hồ sơ đồng ý gửi nội dung tệp (F10) — file riêng `attachment-consent.json` trong thư mục dữ
 * liệu F4, dùng cơ chế atomic/quarantine/migrate của F4.
 *
 * BẤT BIẾN:
 * - Chỉ lưu `schemaVersion`, `textVersion`, `consentedAt` — KHÔNG nội dung tệp.
 * - `textVersion` cũ hơn hằng số hiện tại = chưa đồng ý (sẽ hỏi lại).
 * - Chỉ Main ghi được bản ghi đồng ý; Renderer chỉ đọc trạng thái và đặt lại.
 */
import { z } from 'zod'
import {
    ATTACHMENT_CONSENT_FILE_KEY,
    ATTACHMENT_CONSENT_MAX_BYTES,
    ATTACHMENT_CONSENT_SCHEMA_VERSION,
    ATTACHMENT_CONSENT_TEXT_VERSION
} from '../../../renderer/src/shared/constants/attachments.constants'
import type { AttachmentConsentStatus } from '../../../renderer/src/shared/types/attachments'
import type { Result } from '../../../renderer/src/shared/types/result'
import { fail, ok } from '../../../renderer/src/shared/utils/result'
import type { Logger } from '../logger/logger.service'
import type { JsonFileStore } from '../storage/json.file-store'
import {
    STORAGE_READ_ONLY_MESSAGE,
    STORAGE_WRITE_FAILED_MESSAGE
} from '../storage/storage.constants'
import {
    createStorageRuntimeContext,
    loadStoredFile,
    type StorageRuntimeContextOptions
} from '../storage/storage.recovery'
import type { StorageStatusTracker } from '../storage/storage.status'

/** Schema bản ghi đồng ý đã lưu. */
export const storedConsentSchema = z.strictObject({
    schemaVersion: z.literal(ATTACHMENT_CONSENT_SCHEMA_VERSION),
    textVersion: z.int().positive(),
    consentedAt: z.iso.datetime({ offset: true })
})

/** Kiểu bản ghi đồng ý. */
export type StoredConsent = z.infer<typeof storedConsentSchema>

/** Hợp đồng service đồng ý (Main). */
export interface ConsentService {
    /** Đọc file đồng ý lúc khởi động (cách ly file hỏng theo F4). */
    initialize(): Promise<void>
    /** Trạng thái hiện tại (không nhạy cảm). */
    getStatus(): AttachmentConsentStatus
    /** Có đồng ý hợp lệ với textVersion hiện tại không. */
    hasValidConsent(): boolean
    /** Ghi đồng ý (chỉ gọi sau khi hộp thoại native được chấp nhận). */
    grant(): Promise<Result<{ consentedAt: string; textVersion: number }>>
    /** Xóa bản ghi đồng ý (đặt lại). */
    reset(): Promise<Result<Record<string, never>>>
}

/** Tùy chọn tạo consent service. */
export interface ConsentServiceOptions extends StorageRuntimeContextOptions {
    logger: Logger
    now?: () => number
}

/**
 * createConsentService
 *
 * Chức năng chính: tạo service đồng ý dựa trên JsonFileStore của F4.
 */
export function createConsentService(options: ConsentServiceOptions): ConsentService {
    const context = createStorageRuntimeContext(options)
    const { store, status, logger, now } = context
    let record: StoredConsent | null = null

    return {
        async initialize(): Promise<void> {
            try {
                const outcome = await loadStoredFile<StoredConsent>(context, {
                    key: ATTACHMENT_CONSENT_FILE_KEY,
                    label: 'attachment-consent',
                    schema: storedConsentSchema,
                    migrations: [],
                    targetVersion: ATTACHMENT_CONSENT_SCHEMA_VERSION,
                    maxBytes: ATTACHMENT_CONSENT_MAX_BYTES
                })

                record =
                    outcome.status === 'ok' &&
                    outcome.value.textVersion === ATTACHMENT_CONSENT_TEXT_VERSION
                        ? outcome.value
                        : null
            } catch {
                record = null
                logger.warn('attachments', 'consent_initialize_failed')
            }
        },

        getStatus(): AttachmentConsentStatus {
            if (record && record.textVersion === ATTACHMENT_CONSENT_TEXT_VERSION) {
                return {
                    consented: true,
                    consentedAt: record.consentedAt,
                    textVersion: ATTACHMENT_CONSENT_TEXT_VERSION
                }
            }
            return { consented: false, textVersion: ATTACHMENT_CONSENT_TEXT_VERSION }
        },

        hasValidConsent(): boolean {
            return record !== null && record.textVersion === ATTACHMENT_CONSENT_TEXT_VERSION
        },

        async grant() {
            if (status.isReadOnly(ATTACHMENT_CONSENT_FILE_KEY)) {
                return fail('STORAGE_READ_ONLY', STORAGE_READ_ONLY_MESSAGE)
            }

            const next: StoredConsent = {
                schemaVersion: ATTACHMENT_CONSENT_SCHEMA_VERSION,
                textVersion: ATTACHMENT_CONSENT_TEXT_VERSION,
                consentedAt: new Date(now()).toISOString()
            }

            const written = await store.writeJson(
                ATTACHMENT_CONSENT_FILE_KEY,
                next,
                ATTACHMENT_CONSENT_MAX_BYTES
            )
            if (!written.ok) {
                return fail('STORAGE_WRITE_FAILED', STORAGE_WRITE_FAILED_MESSAGE)
            }

            record = next
            return ok({
                consentedAt: next.consentedAt,
                textVersion: ATTACHMENT_CONSENT_TEXT_VERSION
            })
        },

        async reset() {
            if (status.isReadOnly(ATTACHMENT_CONSENT_FILE_KEY)) {
                return fail('STORAGE_READ_ONLY', STORAGE_READ_ONLY_MESSAGE)
            }
            await store.removeFile(ATTACHMENT_CONSENT_FILE_KEY)
            record = null
            return ok({})
        }
    }
}

/** Tạo store + status mặc định cho consent từ thư mục dữ liệu F4 (tiện cho provider). */
export function consentContextOptions(
    store: JsonFileStore,
    status: StorageStatusTracker,
    logger: Logger,
    now?: () => number
): ConsentServiceOptions {
    return { store, status, logger, now }
}
