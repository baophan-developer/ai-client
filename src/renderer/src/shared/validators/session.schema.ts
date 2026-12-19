import { z } from 'zod'
import { STORAGE_LIMITS } from '../constants/storage.constants'
import { ATTACHMENT_LIMITS } from '../constants/attachments.constants'
import { storedAttachmentSchema } from './attachments.schema'

/**
 * Schema Zod của dữ liệu chat được lưu xuống đĩa (F4) — dùng chung cho Main (validate khi đọc/ghi)
 * và Renderer (kiểu dữ liệu).
 *
 * Nguyên tắc:
 * - Mọi file đều có `schemaVersion` (số nguyên, bắt đầu từ 1). Việc nâng version do
 *   `migrations` ở Main đảm nhiệm; schema này chỉ chấp nhận version hiện tại.
 * - `strictObject`: field lạ bị TỪ CHỐI (không merge vào object) nên payload kiểu
 *   `{"__proto__": ...}` hay `{"constructor": ...}` không thể lọt qua.
 * - `content` và `reasoning` là chuỗi thuần, có trần độ dài; không bao giờ chứa HTML đã render.
 * - Thời gian là chuỗi ISO 8601 (có timezone) để đọc được bằng mắt và không phụ thuộc múi giờ.
 */

/**
 * Phiên bản schema của file session (một cuộc trò chuyện).
 *
 * v2 (F10): tin nhắn `user` có thêm `attachments?` (metadata tệp đính kèm, KHÔNG nội dung).
 * v1 → v2 là migration thuần đánh dấu version, dữ liệu cũ giữ nguyên.
 */
export const SESSION_SCHEMA_VERSION = 2

/** Phiên bản schema của `sessions/index.json`. */
export const SESSION_INDEX_SCHEMA_VERSION = 1

/** Ba vai trò của một tin nhắn. */
export const MESSAGE_ROLES = ['user', 'assistant', 'system'] as const

/**
 * Bốn trạng thái của một tin nhắn.
 *
 * - `streaming`: đang nhận từ API; nếu app tắt giữa chừng, lần khởi động sau sẽ chuyển thành
 *   `interrupted` (xem `normalizeInterruptedMessages`).
 * - `complete`: đã nhận xong.
 * - `interrupted`: người dùng dừng hoặc app thoát giữa chừng.
 * - `error`: lượt gọi thất bại; chỉ giữ mã lỗi ổn định, không giữ văn bản lỗi thô.
 */
export const MESSAGE_STATUSES = ['streaming', 'complete', 'interrupted', 'error'] as const

/** Một vai trò tin nhắn. */
export type MessageRole = (typeof MESSAGE_ROLES)[number]

/** Một trạng thái tin nhắn. */
export type MessageStatus = (typeof MESSAGE_STATUSES)[number]

/** Chuỗi thời gian ISO 8601 có timezone (`Z` hoặc `+07:00`). */
export const isoTimestampSchema = z.iso.datetime({ offset: true, error: 'Thời gian không hợp lệ.' })

/** Id dạng UUID (định dạng id của project). */
export const storageIdSchema = z.uuid({ error: 'Id không hợp lệ.' })

/** Thống kê token của một lượt trả lời (do API trả về, có thể thiếu từng phần). */
export const messageUsageSchema = z.strictObject({
    promptTokens: z.number().int().nonnegative().optional(),
    completionTokens: z.number().int().nonnegative().optional(),
    totalTokens: z.number().int().nonnegative().optional()
})

/** Lỗi của một lượt trả lời: CHỈ mã ổn định, không bao giờ là văn bản lỗi thô của server. */
export const messageErrorSchema = z.strictObject({
    code: z.string().min(1).max(64)
})

/** Một tin nhắn được lưu xuống đĩa. */
export const storedMessageSchema = z.strictObject({
    id: storageIdSchema,
    role: z.enum(MESSAGE_ROLES),
    content: z.string().max(STORAGE_LIMITS.maxMessageContentLength),
    reasoning: z.string().max(STORAGE_LIMITS.maxMessageReasoningLength).optional(),
    status: z.enum(MESSAGE_STATUSES),
    createdAt: isoTimestampSchema,
    finishReason: z.string().min(1).max(128).optional(),
    usage: messageUsageSchema.optional(),
    error: messageErrorSchema.optional(),
    /**
     * Metadata tệp đính kèm của tin nhắn người dùng (F10). KHÔNG bao giờ chứa nội dung tệp,
     * id pending hay đường dẫn tuyệt đối. Chỉ tin nhắn người dùng mới được phép có trường này.
     */
    attachments: z
        .array(storedAttachmentSchema)
        .max(ATTACHMENT_LIMITS.maxAttachmentsPerMessage)
        .optional()
})

/**
 * Patch được phép của `updateMessage`.
 *
 * Chỉ năm field nội dung/trạng thái: không cho đổi `id`, `role`, `createdAt` để bản ghi không bị
 * "đổi danh tính" sau khi đã lưu.
 */
export const messagePatchSchema = z.strictObject({
    content: z.string().max(STORAGE_LIMITS.maxMessageContentLength).optional(),
    reasoning: z.string().max(STORAGE_LIMITS.maxMessageReasoningLength).optional(),
    status: z.enum(MESSAGE_STATUSES).optional(),
    finishReason: z.string().min(1).max(128).optional(),
    usage: messageUsageSchema.optional(),
    error: messageErrorSchema.optional()
})

/** Tiêu đề session: chuỗi thuần, đã trim, có trần độ dài. */
export const sessionTitleSchema = z
    .string({ error: 'Tiêu đề không hợp lệ.' })
    .trim()
    .min(1, 'Tiêu đề không được để trống.')
    .max(
        STORAGE_LIMITS.maxSessionTitleLength,
        `Tiêu đề tối đa ${STORAGE_LIMITS.maxSessionTitleLength} ký tự.`
    )

/** Một dòng trong `sessions/index.json` — đủ để sidebar hiển thị mà không mở file session. */
export const sessionIndexEntrySchema = z.strictObject({
    id: storageIdSchema,
    title: sessionTitleSchema,
    createdAt: isoTimestampSchema,
    updatedAt: isoTimestampSchema,
    messageCount: z.number().int().nonnegative()
})

/** Toàn bộ `sessions/index.json`. */
export const sessionIndexSchema = z.strictObject({
    schemaVersion: z.literal(SESSION_INDEX_SCHEMA_VERSION),
    sessions: z.array(sessionIndexEntrySchema)
})

/** Toàn bộ một file session (`<sessionId>.json`). */
export const storedSessionSchema = z.strictObject({
    schemaVersion: z.literal(SESSION_SCHEMA_VERSION),
    id: storageIdSchema,
    title: sessionTitleSchema,
    createdAt: isoTimestampSchema,
    updatedAt: isoTimestampSchema,
    messages: z.array(storedMessageSchema).max(STORAGE_LIMITS.maxMessagesPerSession)
})

/** Một tin nhắn đã lưu. */
export type StoredMessage = z.infer<typeof storedMessageSchema>

/** Patch nội dung của một tin nhắn đã lưu. */
export type MessagePatch = z.infer<typeof messagePatchSchema>

/** Một dòng của session index. */
export type SessionIndexEntry = z.infer<typeof sessionIndexEntrySchema>

/** Nội dung `sessions/index.json`. */
export type StoredSessionIndex = z.infer<typeof sessionIndexSchema>

/** Nội dung một file session. */
export type StoredSession = z.infer<typeof storedSessionSchema>
