import { z } from 'zod'
import { SESSION_TITLE_RAW_MAX_LENGTH } from '../constants/session.constants'
import { sessionIndexEntrySchema } from './session.schema'

/**
 * Schema Zod cho payload IPC của miền session (F5).
 *
 * Chỉ dùng ở Main cho payload ĐẦU VÀO và để validate sự kiện trước khi phát.
 *
 * Riêng Preload KHÔNG được import file này: Preload chạy sandbox và không `require` được `zod`, nên
 * sự kiện được kiểm tra bằng guard viết tay `session.guard.ts` (không phụ thuộc thư viện).
 *
 * Giới hạn tiêu đề ở đây chỉ là giới hạn THÔ (`SESSION_TITLE_RAW_MAX_LENGTH`) để chặn payload lớn;
 * quy tắc thật (làm sạch, grapheme, độ dài) do `validateSessionTitle` quyết định.
 */

/** Yêu cầu chỉ có `id` (get/delete). */
export const sessionIdRequestSchema = z.strictObject({
    id: z.uuid({ error: 'Id session không hợp lệ.' })
})

/** Yêu cầu đổi tên: `id` UUID + tiêu đề thô có trần độ dài. */
export const sessionRenameRequestSchema = z.strictObject({
    id: z.uuid({ error: 'Id session không hợp lệ.' }),
    title: z
        .string({ error: 'Tiêu đề không hợp lệ.' })
        .max(SESSION_TITLE_RAW_MAX_LENGTH, 'Tiêu đề quá dài.')
})

/** Sự kiện thay đổi danh sách session do Main phát cho Renderer. */
export const sessionsChangedEventSchema = z.discriminatedUnion('type', [
    z.strictObject({
        type: z.literal('upserted'),
        session: sessionIndexEntrySchema
    }),
    z.strictObject({
        type: z.literal('removed'),
        id: z.uuid({ error: 'Id session không hợp lệ.' })
    }),
    z.strictObject({ type: z.literal('reloaded') })
])
