import { MAX_CHAT_MESSAGE_LENGTH, MAX_CHAT_RAW_TEXT_LENGTH } from '../constants/chat.constants'

/**
 * Chuẩn hóa văn bản chat (D13) — dùng chung cho Renderer (composer) và Main (trước khi lưu).
 *
 * Bất biến:
 * - Văn bản là plain text: không Markdown/HTML ở tầng này.
 * - `\r\n`/`\r` → `\n`; bỏ NUL và ký tự điều khiển trừ `\n`, `\t`.
 * - Bỏ các DÒNG trống ở đầu/cuối nhưng giữ nguyên dòng trống bên trong và khoảng trắng bên trong.
 * - Rỗng hoặc chỉ khoảng trắng bị từ chối.
 */

/** Kết quả kiểm tra text chat. */
export type ChatTextValidation =
    { ok: true; value: string } | { ok: false; reason: 'EMPTY' | 'TOO_LONG' | 'INVALID_INPUT' }

/** Bỏ ký tự điều khiển (giữ `\n` = U+000A và `\t` = U+0009). */
function stripControlCharacters(text: string): string {
    let result = ''
    for (const character of text) {
        const code = character.codePointAt(0) ?? 0
        const isControl = (code < 32 && code !== 9 && code !== 10) || code === 127
        if (!isControl) result += character
    }
    return result
}

/**
 * normalizeChatText
 *
 * Chức năng chính: chuẩn hóa văn bản người dùng nhập thành plain text một cách ổn định.
 *
 * @param raw Chuỗi thô từ IPC/ô nhập.
 * @returns Văn bản đã chuẩn hóa (có thể rỗng).
 *
 * @example
 * ```ts
 * normalizeChatText('  \r\nXin chào\r\n  ')
 * // 'Xin chào'
 * ```
 */
export function normalizeChatText(raw: string): string {
    if (typeof raw !== 'string') return ''

    const normalized = stripControlCharacters(raw.replace(/\r\n?/gu, '\n'))

    const lines = normalized.split('\n')
    let start = 0
    let end = lines.length

    while (start < end && lines[start].trim().length === 0) start += 1
    while (end > start && lines[end - 1].trim().length === 0) end -= 1

    return lines.slice(start, end).join('\n').trim()
}

/**
 * validateChatText
 *
 * Chức năng chính: chuẩn hóa và kiểm tra một văn bản có được gửi đi hay không.
 *
 * @param raw Giá trị thô (unknown để dùng trực tiếp ở IPC).
 * @returns Văn bản đã chuẩn hóa, hoặc lý do từ chối.
 *
 * @example
 * ```ts
 * const result = validateChatText('   ')
 * // { ok: false, reason: 'EMPTY' }
 * ```
 */
export function validateChatText(raw: unknown): ChatTextValidation {
    if (typeof raw !== 'string') return { ok: false, reason: 'INVALID_INPUT' }
    if (raw.length > MAX_CHAT_RAW_TEXT_LENGTH) return { ok: false, reason: 'TOO_LONG' }

    const value = normalizeChatText(raw)
    if (value.length === 0) return { ok: false, reason: 'EMPTY' }
    if (value.length > MAX_CHAT_MESSAGE_LENGTH) return { ok: false, reason: 'TOO_LONG' }

    return { ok: true, value }
}
