import { z } from 'zod'
import { apiKeyValueSchema } from '@/shared/validators/apiKey.schema'

/**
 * Schema của form nhập API Key ở Renderer.
 *
 * Chỉ bọc `apiKeyValueSchema` (dùng chung với IPC handler ở Main) trong một object, nhờ vậy form
 * và Main không bao giờ lệch luật validate. Message lỗi là tiếng Việt, hiển thị ngay dưới input.
 */
export const apiKeySchema = z.object({
    apiKey: apiKeyValueSchema
})

/** Giá trị của form API Key, suy ra từ schema. */
export type ApiKeyFormValues = z.infer<typeof apiKeySchema>
