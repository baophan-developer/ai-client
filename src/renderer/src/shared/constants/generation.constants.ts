/**
 * Giá trị mặc định và khoảng hợp lệ của Generation settings (một nguồn duy nhất).
 *
 * Nguồn: OpenAPI của chính model —
 * https://docs.api.nvidia.com/nim/reference/nvidia-nemotron-3-ultra-550b-a55b-infer
 * - `temperature`: mặc định 1, `exclusiveMinimum: 0`, `maximum: 1`.
 * - `top_p`: mặc định 0.95, `exclusiveMinimum: 0`, `maximum: 1`.
 * - `max_tokens`: mặc định 16384, `minimum: 1`, `maximum: 32768`.
 * - `reasoning_effort`: enum `none | medium | high`, mặc định `high`; tài liệu ghi rõ các snippet
 *   dịch trường này thành `chat_template_kwargs` (`none` → `enable_thinking: false`,
 *   `medium` → `enable_thinking: true, medium_effort: true`, `high` → `enable_thinking: true`).
 *   Vì vậy cả ba mức suy luận đều dùng được trên endpoint hosted, không cần cờ thử nghiệm.
 */

/** Ba mức suy luận của model, tương ứng ba giá trị `reasoning_effort` của API. */
export const THINKING_MODES = ['off', 'medium', 'on'] as const

/** Một mức suy luận. */
export type ThinkingMode = (typeof THINKING_MODES)[number]

/**
 * Khoảng hợp lệ của từng tham số sinh nội dung.
 *
 * `temperature` và `topP` là khoảng MỞ ở cận dưới (giá trị 0 bị API từ chối), nên phần validate
 * phải dùng `>` chứ không phải `>=`.
 */
export const GENERATION_LIMITS = {
    temperatureMinExclusive: 0,
    temperatureMax: 1,
    topPMinExclusive: 0,
    topPMax: 1,
    maxTokensMin: 1,
    maxTokensMax: 32_768
} as const

/**
 * Thiết lập mặc định: theo mẫu chính thức của model (temperature 1, top_p 0.95, max_tokens 16384)
 * và bật suy luận đầy đủ.
 */
export const GENERATION_DEFAULTS = {
    thinkingMode: 'on',
    temperature: 1,
    topP: 0.95,
    maxTokens: 16_384
} as const
