import type { ChatRole } from '../../../renderer/src/shared/constants/chat.constants'
import type { ThinkingMode } from '../../../renderer/src/shared/constants/generation.constants'
import { MODEL_ID } from '../../../renderer/src/shared/constants/model.constants'
import type { ChatSendRequest } from '../../../renderer/src/shared/validators/chat.schema'
import {
    CONNECTION_CHECK_MAX_TOKENS,
    CONNECTION_CHECK_PROMPT,
    CONNECTION_CHECK_TEMPERATURE,
    CONNECTION_CHECK_TOP_P
} from './nvidia.constants'

/**
 * Giá trị của `chat_template_kwargs` — cách duy nhất app dùng để bật/tắt suy luận.
 *
 * source: OpenAPI ghi `reasoning_effort` (none|medium|high) và nói rõ snippet dịch trường này
 * thành `chat_template_kwargs`; snippet curl chính thức gửi `chat_template_kwargs` ở TOP LEVEL của
 * body JSON.
 */
export type ChatTemplateKwargs = {
    /** `false` tắt hẳn phần suy luận. */
    enable_thinking: boolean
    /** Chỉ gửi kèm khi bật mức `medium` (suy luận tiết kiệm token hơn). */
    medium_effort?: boolean
}

/** Body JSON gửi lên `/chat/completions`. */
export interface NvidiaChatRequestBody {
    /** Model cố định của app; Renderer không thể ảnh hưởng giá trị này. */
    model: string
    /** Lịch sử hội thoại, CHỈ gồm role và content. */
    messages: Array<{ role: ChatRole; content: string }>
    temperature: number
    top_p: number
    max_tokens: number
    stream: boolean
    chat_template_kwargs: ChatTemplateKwargs
}

/**
 * thinkingKwargs
 *
 * Chức năng chính: dịch `ThinkingMode` của app sang `chat_template_kwargs` của NVIDIA.
 *
 * Ba nhánh lấy đúng theo bảng dịch của tài liệu: `off` tắt suy luận, `medium` bật kèm
 * `medium_effort`, `on` bật suy luận đầy đủ.
 *
 * @param mode Mức suy luận do người dùng chọn.
 * @returns Giá trị `chat_template_kwargs` tương ứng.
 *
 * @example
 * ```ts
 * thinkingKwargs('medium') // { enable_thinking: true, medium_effort: true }
 * ```
 */
export function thinkingKwargs(mode: ThinkingMode): ChatTemplateKwargs {
    switch (mode) {
        case 'off':
            return { enable_thinking: false }
        case 'medium':
            return { enable_thinking: true, medium_effort: true }
        case 'on':
            return { enable_thinking: true }
    }
}

/**
 * buildChatRequestBody
 *
 * Chức năng chính: dựng body JSON của `chat:send` từ yêu cầu đã validate.
 *
 * Bất biến quan trọng:
 * - `model` luôn là hằng số của app, không lấy từ payload.
 * - `stream` luôn `false` (F2 không làm streaming).
 * - `messages` được map lại thành đúng `{ role, content }`; reasoning của lượt trước, nếu có, bị
 *   loại bỏ hoàn toàn.
 *
 * @param request Yêu cầu chat đã validate.
 * @returns Body JSON sẽ gửi lên NVIDIA.
 *
 * @example
 * ```ts
 * const body = buildChatRequestBody(request)
 * ```
 */
export function buildChatRequestBody(request: ChatSendRequest): NvidiaChatRequestBody {
    return {
        model: MODEL_ID,
        messages: request.messages.map((message) => ({
            role: message.role,
            content: message.content
        })),
        temperature: request.settings.temperature,
        top_p: request.settings.topP,
        max_tokens: request.settings.maxTokens,
        stream: false,
        chat_template_kwargs: thinkingKwargs(request.settings.thinkingMode)
    }
}

/**
 * buildConnectionCheckRequestBody
 *
 * Chức năng chính: dựng yêu cầu nhỏ nhất dùng cho nút "Kiểm tra".
 *
 * Tắt suy luận để phản hồi nhanh và rẻ, chỉ xin vài token. Đây vẫn là một lượt gọi
 * `chat/completions` bình thường nên không cần endpoint hay quyền đặc biệt.
 *
 * @returns Body JSON của yêu cầu kiểm tra.
 *
 * @example
 * ```ts
 * const body = buildConnectionCheckRequestBody()
 * ```
 */
export function buildConnectionCheckRequestBody(): NvidiaChatRequestBody {
    return {
        model: MODEL_ID,
        messages: [{ role: 'user', content: CONNECTION_CHECK_PROMPT }],
        temperature: CONNECTION_CHECK_TEMPERATURE,
        top_p: CONNECTION_CHECK_TOP_P,
        max_tokens: CONNECTION_CHECK_MAX_TOKENS,
        stream: false,
        chat_template_kwargs: thinkingKwargs('off')
    }
}
