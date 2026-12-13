import { z } from 'zod'
import { apiKeyValueSchema } from '../../../renderer/src/shared/validators/apiKey.schema'

/**
 * Schema Zod cho payload của kênh `credentials:set`, validate ở biên IPC (Main).
 *
 * Chỉ đúng một field `apiKey`; object lạ (field thừa) bị từ chối để payload không lách được
 * handler. Luật của từng ký tự dùng chung với form Renderer qua `apiKeyValueSchema`.
 */
export const credentialsSetRequestSchema = z.strictObject({
    apiKey: apiKeyValueSchema
})

/** Payload đã validate của `credentials:set`. */
export type CredentialsSetRequest = z.infer<typeof credentialsSetRequestSchema>
