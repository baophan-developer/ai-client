import { z } from 'zod'
import { STORAGE_LIMITS } from '../constants/storage.constants'
import { STORAGE_NOTICE_KINDS } from '../types/storage'
import { isoTimestampSchema, storageIdSchema } from './session.schema'

/**
 * Schema Zod của trạng thái lưu trữ trả qua IPC.
 *
 * Dùng cho cả việc Main tự kiểm tra dữ liệu nó trả về và việc Renderer kiểm tra dữ liệu nhận
 * được — hai bên không thể lệch nhau về hình dạng.
 */

/** Một thông báo lưu trữ. */
export const storageNoticeSchema = z.strictObject({
    id: storageIdSchema,
    kind: z.enum(STORAGE_NOTICE_KINDS),
    at: isoTimestampSchema
})

/** Trạng thái lưu trữ trả cho `storage:status`. */
export const storageStatusSchema = z.strictObject({
    readOnly: z.boolean(),
    writeHealthy: z.boolean(),
    notices: z.array(storageNoticeSchema)
})

/** Payload của `storage:dismissNotice`: danh sách id cần bỏ. */
export const storageDismissRequestSchema = z.strictObject({
    notices: z
        .array(storageIdSchema)
        .max(STORAGE_LIMITS.maxStorageNotices, 'Danh sách thông báo quá dài.')
})
