import { z } from 'zod'
import { MAX_CHAT_RAW_TEXT_LENGTH, MAX_CHAT_MESSAGE_LENGTH } from '../constants/chat.constants'
import { attachmentIdsSchema } from './attachments.schema'

/**
 * Schema Zod cho payload IPC của tính năng chat (F6).
 *
 * Chỉ Main dùng file này. Preload dùng guard viết tay `chatEvent.guard.ts` (không import Zod) vì
 * Preload chạy sandbox và không `require` được node_modules.
 */

/** Payload `chat:submit`: id UUID + text thô có trần (Main chuẩn hóa và kiểm tra lại). */
export const chatSubmitRequestSchema = z.strictObject({
    sessionId: z.uuid({ error: 'Id session không hợp lệ.' }),
    text: z
        .string({ error: 'Nội dung tin nhắn không hợp lệ.' })
        .max(MAX_CHAT_RAW_TEXT_LENGTH, `Tin nhắn tối đa ${MAX_CHAT_MESSAGE_LENGTH} ký tự.`),
    /** Id các tệp đính kèm đang chờ trong Main (F10). Bỏ trống = tin nhắn văn bản thuần. */
    attachmentIds: attachmentIdsSchema.optional()
})

/** Payload `chat:abort` và `chat:retry`. */
export const chatSessionRequestSchema = z.strictObject({
    sessionId: z.uuid({ error: 'Id session không hợp lệ.' })
})
