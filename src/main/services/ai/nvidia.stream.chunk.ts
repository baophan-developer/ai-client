import { z } from 'zod'
import type { ChatUsage } from '../../../renderer/src/shared/types/ai'
import type { AppError } from '../../../renderer/src/shared/types/result'
import { SERVER_ERROR_MESSAGE } from './ai.constants'
import { mapHttpStatus } from './nvidia.errors'
import { chatUsageSchema, normalizeFinishReason, toChatUsage } from './nvidia.response'

/**
 * Hình dạng tối thiểu của một `ChatCompletionChunk`.
 *
 * source: OpenAPI `ChatCompletionChunk` / `ChoiceChunk` / `Message` —
 * https://docs.api.nvidia.com/nim/reference/nvidia-nemotron-3-ultra-550b-a55b-infer
 *
 * Điểm KHÁC schema chính thức (viết dung nạp có chủ đích):
 * - `reasoning_content` không có trong schema nhưng là trường snippet chính thức của model đọc để
 *   in phần suy luận; `reasoning` là tên thay thế mà một số gateway dùng (UNVERIFIED). Cả hai đều
 *   đọc được nhưng không bắt buộc.
 * - `choices` được phép thiếu/rỗng vì tài liệu OpenAI-compatible cho phép chunk không mang nội
 *   dung; parser phải bỏ qua an toàn thay vì hỏng stream.
 * - `usage` không có trong schema chunk. Không gửi `stream_options` (schema ChatRequest không hỗ
 *   trợ field này), nhưng nếu server vẫn trả `usage` thì đọc luôn để không mất dữ liệu.
 * - `error` bên trong một `data:` line là UNVERIFIED; đọc dung nạp để báo lỗi thay vì treo.
 */
const deltaSchema = z.object({
    content: z.string().nullish(),
    reasoning_content: z.string().nullish(),
    reasoning: z.string().nullish(),
    role: z.string().nullish()
})

const choiceSchema = z.object({
    delta: deltaSchema.nullish(),
    finish_reason: z.string().nullish()
})

const streamErrorSchema = z
    .object({
        status: z.number().nullish(),
        code: z.union([z.string(), z.number()]).nullish(),
        message: z.string().nullish()
    })
    .nullish()

const chatCompletionChunkSchema = z.object({
    choices: z.array(choiceSchema).nullish(),
    usage: chatUsageSchema,
    error: streamErrorSchema
})

/** Kết quả diễn giải một dòng `data:` đã parse JSON. */
export type ParsedStreamChunk =
    | {
          kind: 'chunk'
          /** Văn bản suy luận của chunk này, nếu có. */
          reasoning?: string
          /** Văn bản trả lời của chunk này, nếu có. */
          content?: string
          /** `finish_reason` đã chuẩn hóa, khi chunk báo model dừng. */
          finishReason?: string
          /** Thống kê token, khi server có trả. */
          usage?: ChatUsage
      }
    /** Chunk hợp lệ nhưng không mang nội dung (role-only, choices rỗng, delay...) — bỏ qua. */
    | { kind: 'empty' }
    /** Server báo lỗi ngay trong stream. */
    | { kind: 'error'; error: AppError }
    /** JSON hỏng hoặc không đúng hình dạng — caller quyết định bỏ qua/đếm. */
    | { kind: 'malformed' }

/** Chuỗi khác rỗng đầu tiên (giữ nguyên nội dung gốc). */
function firstNonEmpty(values: Array<string | null | undefined>): string | undefined {
    for (const value of values) {
        if (typeof value === 'string' && value.length > 0) return value
    }
    return undefined
}

/**
 * Map lỗi server báo trong stream sang `AppError` an toàn.
 *
 * Chỉ dùng `status` (nếu có) và luôn trả message do app viết sẵn; không bao giờ chuyển `message`
 * hay `code` của server ra ngoài vì đó là văn bản chưa kiểm chứng.
 */
function mapStreamError(raw: z.infer<typeof streamErrorSchema>): AppError {
    if (raw && typeof raw.status === 'number') return mapHttpStatus(raw.status)
    return { code: 'SERVER_ERROR', message: SERVER_ERROR_MESSAGE }
}

/**
 * parseStreamChunkData
 *
 * Chức năng chính: diễn giải một dòng `data:` của NVIDIA (đã tách khỏi tiền tố `data: `).
 *
 * Không bao giờ ném lỗi: JSON hỏng, thiếu trường hay `choices` rỗng đều trả về một biến thể đã
 * phân loại để caller quyết định. `reasoning_content` và `content` được đọc riêng, không trộn.
 *
 * @param data Nội dung một sự kiện SSE.
 * @returns Chunk đã chuẩn hóa, hoặc lý do bỏ qua.
 *
 * @example
 * ```ts
 * const parsed = parseStreamChunkData(event.data)
 * if (parsed.kind === 'chunk' && parsed.content) push(parsed.content)
 * ```
 */
export function parseStreamChunkData(data: string): ParsedStreamChunk {
    let json: unknown
    try {
        json = JSON.parse(data)
    } catch {
        return { kind: 'malformed' }
    }

    const parsed = chatCompletionChunkSchema.safeParse(json)
    if (!parsed.success) return { kind: 'malformed' }

    if (parsed.data.error) return { kind: 'error', error: mapStreamError(parsed.data.error) }

    const usage = toChatUsage(parsed.data.usage)

    const choices = parsed.data.choices
    // Chunk chỉ mang `usage` (kiểu `include_usage` của OpenAI-compatible) vẫn phải được giữ lại.
    if (!choices || choices.length === 0) {
        return usage ? { kind: 'chunk', usage } : { kind: 'empty' }
    }

    const choice = choices[0]
    const delta = choice.delta
    const reasoning = delta ? firstNonEmpty([delta.reasoning_content, delta.reasoning]) : undefined
    const content = typeof delta?.content === 'string' ? delta.content : undefined
    const finishReason = normalizeFinishReason(choice.finish_reason)

    if (reasoning === undefined && content === undefined && finishReason === undefined) {
        return usage ? { kind: 'chunk', usage } : { kind: 'empty' }
    }

    const chunk: ParsedStreamChunk = { kind: 'chunk' }
    if (reasoning !== undefined) chunk.reasoning = reasoning
    if (content !== undefined) chunk.content = content
    if (finishReason !== undefined) chunk.finishReason = finishReason
    if (usage !== undefined) chunk.usage = usage
    return chunk
}
