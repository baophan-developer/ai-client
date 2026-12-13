import { z } from 'zod'
import type { ChatSendResult, ChatUsage } from '../../../renderer/src/shared/types/ai'
import type { Result } from '../../../renderer/src/shared/types/result'
import { fail, ok } from '../../../renderer/src/shared/utils/result'
import { RESPONSE_PARSE_ERROR_MESSAGE } from './ai.constants'
import { MAX_FINISH_REASON_LENGTH } from './nvidia.constants'

/**
 * Các trường của `choices[].message` mà app quan tâm.
 *
 * Hình dạng phản hồi được viết DUNG NẠP vì tài liệu chỉ chắc chắn về `content`:
 * - `reasoning_content`: source — snippet chính thức của model đọc
 *   `completion.choices[0].message.reasoning_content` khi không streaming.
 * - `reasoning`: UNVERIFIED — một số tài liệu/gateway dùng tên này; đọc thêm để không mất dữ
 *   liệu, nhưng không dựa vào nó.
 * - Trường lạ bị bỏ qua thay vì làm hỏng parse.
 */
const assistantMessageSchema = z.object({
    content: z.string().nullish(),
    reasoning_content: z.string().nullish(),
    reasoning: z.string().nullish()
})

const choiceSchema = z.object({
    message: assistantMessageSchema.nullish(),
    finish_reason: z.string().nullish()
})

/** Schema `usage` dùng chung cho phản hồi thường và chunk streaming. */
export const chatUsageSchema = z
    .object({
        prompt_tokens: z.number().int().nonnegative().nullish(),
        completion_tokens: z.number().int().nonnegative().nullish(),
        total_tokens: z.number().int().nonnegative().nullish()
    })
    .nullish()

/**
 * "Phong bì" của một phản hồi chat completions.
 *
 * source: OpenAPI `ChatCompletion` (bắt buộc `choices`, `usage`) —
 * https://docs.api.nvidia.com/nim/reference/nvidia-nemotron-3-ultra-550b-a55b-infer
 */
export const chatCompletionResponseSchema = z.object({
    choices: z.array(choiceSchema).min(1),
    usage: chatUsageSchema
})

/**
 * isChatCompletionResponse
 *
 * Chức năng chính: cho biết một body có đúng "phong bì" phản hồi chat completions hay không.
 *
 * Dùng cho "Kiểm tra" kết nối: chỉ cần biết server trả lời đúng cấu trúc, không cần nội dung.
 *
 * @param data Body đã parse JSON (chưa tin cậy).
 * @returns `true` khi cấu trúc hợp lệ.
 *
 * @example
 * ```ts
 * if (!isChatCompletionResponse(body)) return fail('RESPONSE_PARSE_ERROR', ...)
 * ```
 */
export function isChatCompletionResponse(data: unknown): boolean {
    return chatCompletionResponseSchema.safeParse(data).success
}

/** Trả về chuỗi khác rỗng ĐẦU TIÊN trong danh sách, giữ nguyên nội dung gốc. */
function firstNonEmpty(values: Array<string | null | undefined>): string | undefined {
    for (const value of values) {
        if (typeof value === 'string' && value.trim().length > 0) return value
    }
    return undefined
}

/** Chuẩn hóa `finish_reason` (trim + cắt ngắn) trước khi chuyển cho Renderer. */
export function normalizeFinishReason(value: string | null | undefined): string | undefined {
    if (typeof value !== 'string') return undefined
    const trimmed = value.trim()
    return trimmed.length > 0 ? trimmed.slice(0, MAX_FINISH_REASON_LENGTH) : undefined
}

/** Map `usage` của API sang kiểu dùng chung; bỏ qua khi API không báo. */
export function toChatUsage(raw: z.infer<typeof chatUsageSchema>): ChatUsage | undefined {
    if (!raw) return undefined

    const usage: ChatUsage = {}
    if (typeof raw.prompt_tokens === 'number') usage.promptTokens = raw.prompt_tokens
    if (typeof raw.completion_tokens === 'number') usage.completionTokens = raw.completion_tokens
    if (typeof raw.total_tokens === 'number') usage.totalTokens = raw.total_tokens

    return Object.keys(usage).length > 0 ? usage : undefined
}

/**
 * parseChatCompletion
 *
 * Chức năng chính: chuyển body phản hồi thành `ChatSendResult` đã chuẩn hóa.
 *
 * Không bao giờ ném lỗi. Phản hồi không đọc được, không có `choices`, hoặc không có nội dung lẫn
 * suy luận đều quay về `RESPONSE_PARSE_ERROR` với message tiếng Việt (không kèm văn bản của
 * server).
 *
 * @param data Body phản hồi đã parse JSON (chưa tin cậy).
 * @returns Kết quả đã chuẩn hóa.
 *
 * @example
 * ```ts
 * const parsed = parseChatCompletion(response.data)
 * if (!parsed.ok) return parsed
 * ```
 */
export function parseChatCompletion(data: unknown): Result<ChatSendResult> {
    const parsed = chatCompletionResponseSchema.safeParse(data)
    if (!parsed.success) return fail('RESPONSE_PARSE_ERROR', RESPONSE_PARSE_ERROR_MESSAGE)

    const choice = parsed.data.choices[0]
    const message = choice.message
    if (!message) return fail('RESPONSE_PARSE_ERROR', RESPONSE_PARSE_ERROR_MESSAGE)

    const content = typeof message.content === 'string' ? message.content : ''
    const reasoning = firstNonEmpty([message.reasoning_content, message.reasoning])

    // Một lượt trả về không có gì dùng được (model bị cắt token ngay từ đầu) là lỗi đọc được,
    // không phải phản hồi rỗng hợp lệ.
    if (content.trim().length === 0 && reasoning === undefined) {
        return fail('RESPONSE_PARSE_ERROR', RESPONSE_PARSE_ERROR_MESSAGE)
    }

    const result: ChatSendResult = { content }
    if (reasoning !== undefined) result.reasoning = reasoning

    const finishReason = normalizeFinishReason(choice.finish_reason)
    if (finishReason !== undefined) result.finishReason = finishReason

    const usage = toChatUsage(parsed.data.usage)
    if (usage !== undefined) result.usage = usage

    return ok(result)
}
