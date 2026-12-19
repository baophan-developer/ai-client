import { z } from 'zod'
import { ATTACHMENT_LIMITS } from '../constants/attachments.constants'
import { SECRET_TYPES } from '../types/attachments'
import { WORKSPACE_LIMITS } from '../constants/workspace.constants'

/**
 * Schema Zod dùng chung cho hợp đồng tệp đính kèm (F10).
 *
 * `strictObject` khắp nơi: field lạ bị từ chối. Các schema phản hồi (metadata) cũng được Main
 * dùng để kiểm tra trước khi trả IPC.
 */

/** Loại secret. */
export const secretTypeSchema = z.enum(SECRET_TYPES)

/** Dải dòng đầu vào IPC (chưa kiểm tra thứ tự — service trả ATTACHMENT_RANGE_INVALID). */
export const attachmentRangeInputSchema = z
    .strictObject({
        startLine: z.int(),
        endLine: z.int()
    })
    .nullable()

/** Dải dòng đã chuẩn hóa trong metadata: 1-based, dòng đầu ≥ 1 và không sau dòng cuối. */
export const attachmentRangeSchema = z
    .strictObject({
        startLine: z.int().min(1),
        endLine: z.int().min(1)
    })
    .refine((range) => range.endLine >= range.startLine, {
        message: 'Dải dòng không hợp lệ.'
    })
    .nullable()

/** Tóm tắt che secret (chỉ số lượng + loại). */
export const redactionSummarySchema = z.strictObject({
    count: z.int().nonnegative(),
    types: z.array(secretTypeSchema).max(64)
})

/** Metadata đã lưu trong session: KHÔNG id, KHÔNG bắt buộc contentSha256, KHÔNG nội dung. */
export const storedAttachmentSchema = z.strictObject({
    workspaceId: z.uuid(),
    path: z.string().min(1).max(WORKSPACE_LIMITS.maxPathLength),
    name: z.string().min(1).max(255),
    language: z.string().min(1).max(64),
    range: attachmentRangeSchema,
    totalLines: z.int().nonnegative(),
    sentLines: z.int().nonnegative(),
    sizeBytes: z.int().nonnegative(),
    tokenEstimate: z.int().nonnegative(),
    redactions: redactionSummarySchema,
    contentSha256: z
        .string()
        .regex(/^[0-9a-f]{64}$/u)
        .optional()
})

/** Metadata đầy đủ Main trả cho Renderer khi tệp đang chờ (kèm id + băm nội dung). */
export const attachmentMetaSchema = storedAttachmentSchema.extend({
    id: z.uuid(),
    contentSha256: z.string().regex(/^[0-9a-f]{64}$/u)
})

/** Payload `attachments.prepare`. */
export const attachmentPrepareRequestSchema = z.strictObject({
    token: z.uuid(),
    path: z.string().min(1).max(WORKSPACE_LIMITS.maxPathLength),
    range: attachmentRangeInputSchema.optional()
})

/** Payload `attachments.getPreview` và `attachments.discard`. */
export const attachmentIdRequestSchema = z.strictObject({
    id: z.uuid()
})

/** Danh sách attachmentIds của `chat.submit`: bounded, UUID, không trùng. */
export const attachmentIdsSchema = z
    .array(z.uuid())
    .max(ATTACHMENT_LIMITS.maxAttachmentsPerMessage)
    .refine((ids) => new Set(ids).size === ids.length, {
        message: 'Danh sách tệp đính kèm bị trùng.'
    })

/** Response metadata (dùng nội bộ Main để kiểm tra trước khi trả IPC). */
export const attachmentPrepareDataSchema = z.strictObject({
    attachment: attachmentMetaSchema
})

/** Response xem trước. */
export const attachmentPreviewDataSchema = z.strictObject({
    text: z.string(),
    meta: attachmentMetaSchema,
    truncated: z.boolean()
})

/** Trạng thái đồng ý. */
export const attachmentConsentStatusSchema = z.strictObject({
    consented: z.boolean(),
    consentedAt: z.iso.datetime({ offset: true }).optional(),
    textVersion: z.int().nonnegative()
})
