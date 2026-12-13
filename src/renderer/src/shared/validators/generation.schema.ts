import { z } from 'zod'
import { GENERATION_LIMITS, THINKING_MODES } from '../constants/generation.constants'

/**
 * Schema Zod của Generation settings, dùng chung cho form Renderer và IPC handler ở Main.
 *
 * `strictObject`: field lạ bị từ chối để payload không lách được handler. Message lỗi là tiếng
 * Việt vì chúng hiển thị trực tiếp dưới các ô nhập.
 */
export const generationSettingsSchema = z.strictObject({
    thinkingMode: z.enum(THINKING_MODES, { error: 'Chế độ suy luận không hợp lệ.' }),
    temperature: z
        .number({ error: 'Temperature phải là số.' })
        .gt(GENERATION_LIMITS.temperatureMinExclusive, 'Temperature phải lớn hơn 0.')
        .max(
            GENERATION_LIMITS.temperatureMax,
            `Temperature tối đa là ${GENERATION_LIMITS.temperatureMax}.`
        ),
    topP: z
        .number({ error: 'Top P phải là số.' })
        .gt(GENERATION_LIMITS.topPMinExclusive, 'Top P phải lớn hơn 0.')
        .max(GENERATION_LIMITS.topPMax, `Top P tối đa là ${GENERATION_LIMITS.topPMax}.`),
    maxTokens: z
        .number({ error: 'Max tokens phải là số.' })
        .int('Max tokens phải là số nguyên.')
        .min(
            GENERATION_LIMITS.maxTokensMin,
            `Max tokens tối thiểu là ${GENERATION_LIMITS.maxTokensMin}.`
        )
        .max(
            GENERATION_LIMITS.maxTokensMax,
            `Max tokens tối đa là ${GENERATION_LIMITS.maxTokensMax}.`
        )
})

/** Thiết lập sinh nội dung, suy ra từ schema để không lệch luật validate. */
export type GenerationSettings = z.infer<typeof generationSettingsSchema>
