import {
    MAX_CHAT_MESSAGE_LENGTH,
    MAX_CHAT_MESSAGES,
    MAX_CHAT_TOTAL_LENGTH
} from '../../../renderer/src/shared/constants/chat.constants'
import type { ChatMessageInput } from '../../../renderer/src/shared/validators/chat.schema'
import type { StoredMessage } from '../../../renderer/src/shared/validators/session.schema'
import { appendHistoryAttachmentNote } from '../attachments/attachment.serializer'

/**
 * Dựng lịch sử hội thoại gửi lên NVIDIA từ DỮ LIỆU ĐÃ LƯU (F6 D8).
 *
 * Bất biến:
 * - Chỉ gồm tin nhắn `user` đã `complete` và tin nhắn `assistant` đã `complete` có nội dung.
 * - KHÔNG bao giờ gửi `reasoning`, không gửi tin nhắn `error`/`interrupted`/`streaming`.
 * - Tổng/độ dài từng tin phải vừa giới hạn của F2; khi vượt, bỏ tin CŨ NHẤT trước và luôn giữ tin
 *   cuối cùng (tin người dùng vừa gửi). Nếu chỉ còn tin cuối mà vẫn vượt → từ chối.
 * - Hàm thuần, không I/O: test được bằng fixture.
 */

/** Lý do không dựng được lịch sử. */
export type HistoryFailureReason = 'EMPTY' | 'TOO_LONG' | 'INVALID_INPUT'

/** Kết quả dựng lịch sử. */
export type HistoryBuildResult =
    | { ok: true; messages: ChatMessageInput[]; truncated: boolean }
    | { ok: false; reason: HistoryFailureReason }

/** Nội dung thay thế cho tin nhắn người dùng hiện tại (lượt gửi mới hoặc thử lại có tệp đính kèm). */
export interface CurrentTurnOverride {
    /** Id tin nhắn người dùng hiện tại. */
    id: string | null
    /** Nội dung đầy đủ đã dựng (preamble + tệp + văn bản người dùng). */
    content: string
}

/** Chuyển một tin nhắn đã lưu thành tin nhắn gửi API, hoặc `null` nếu không được gửi. */
function toEligibleMessage(
    message: StoredMessage,
    override?: CurrentTurnOverride
): ChatMessageInput | null {
    if (message.status !== 'complete') return null

    if (message.role === 'user') {
        if (override && override.id !== null && message.id === override.id) {
            return { role: 'user', content: override.content }
        }
        const content = message.content.trim()
        const hasAttachments = (message.attachments?.length ?? 0) > 0
        if (content.length === 0 && !hasAttachments) return null
        // Các lượt CŨ chỉ gửi ghi chú đường dẫn + dải dòng, KHÔNG gửi lại nội dung tệp.
        const outgoing = hasAttachments
            ? appendHistoryAttachmentNote(message.content, message.attachments)
            : message.content
        return { role: 'user', content: outgoing }
    }

    if (message.role === 'assistant') {
        const content = message.content.trim()
        return content.length === 0 ? null : { role: 'assistant', content: message.content }
    }

    // `system` không được tạo ở F6 (system prompt nằm ngoài phạm vi) nên không gửi.
    return null
}

/**
 * Bỏ tin cũ nhất cho tới khi danh sách vừa mọi giới hạn, luôn giữ tin cuối.
 *
 * @param messages Danh sách đã có tin cuối cần giữ.
 * @returns Danh sách đã cắt (kèm cờ truncated), hoặc `null` nếu tin cuối tự nó không hợp lệ.
 */
function trimHistory(
    messages: ChatMessageInput[]
): { messages: ChatMessageInput[]; truncated: boolean } | null {
    const lastIndex = messages.length - 1
    const lastContent = messages[lastIndex].content
    if (lastContent.length === 0 || lastContent.length > MAX_CHAT_MESSAGE_LENGTH) return null

    let start = 0
    let total = messages.reduce((sum, message) => sum + message.content.length, 0)
    let truncated = false

    for (;;) {
        const remaining = messages.slice(start)
        const count = remaining.length
        const oversize = remaining.some(
            (message, offset) =>
                start + offset !== lastIndex && message.content.length > MAX_CHAT_MESSAGE_LENGTH
        )

        if (count <= MAX_CHAT_MESSAGES && total <= MAX_CHAT_TOTAL_LENGTH && !oversize) break
        if (start >= lastIndex) return null

        total -= messages[start].content.length
        start += 1
        truncated = true
    }

    return { messages: messages.slice(start), truncated }
}

/**
 * buildSubmitHistory
 *
 * Chức năng chính: dựng lịch sử cho một lần gửi mới từ các tin đã lưu + văn bản vừa nhập.
 *
 * @param storedMessages Tin nhắn đã lưu của session (theo thứ tự).
 * @param text Văn bản người dùng vừa nhập (đã được Main chuẩn hóa).
 * @returns Lịch sử hợp lệ + cờ truncation, hoặc lý do từ chối.
 *
 * @example
 * ```ts
 * const history = buildSubmitHistory(session.messages, normalizedText)
 * if (!history.ok) return fail('INVALID_INPUT', CHAT_EMPTY_TEXT_MESSAGE)
 * ```
 */
export function buildSubmitHistory(
    storedMessages: readonly StoredMessage[],
    text: string,
    options?: { currentUserContent?: string }
): HistoryBuildResult {
    if (text.trim().length === 0) return { ok: false, reason: 'EMPTY' }
    if (text.length > MAX_CHAT_MESSAGE_LENGTH) return { ok: false, reason: 'TOO_LONG' }

    const messages: ChatMessageInput[] = []
    for (const storedMessage of storedMessages) {
        const eligible = toEligibleMessage(storedMessage)
        if (eligible) messages.push(eligible)
    }

    messages.push({ role: 'user', content: options?.currentUserContent ?? text })

    const trimmed = trimHistory(messages)
    if (!trimmed) return { ok: false, reason: 'TOO_LONG' }
    return { ok: true, ...trimmed }
}

/**
 * buildRetryHistory
 *
 * Chức năng chính: dựng lịch sử cho lần thử lại một câu trả lời lỗi/đã dừng.
 *
 * @param storedMessages Các tin TRƯỚC câu trả lời đang được thử lại (không gồm nó).
 * @returns Lịch sử kết thúc bằng tin người dùng, hoặc lý do từ chối.
 */
export function buildRetryHistory(
    storedMessages: readonly StoredMessage[],
    options?: { currentUserContent?: string }
): HistoryBuildResult {
    const lastUserId = [...storedMessages]
        .reverse()
        .find((message) => message.role === 'user' && message.status === 'complete')?.id
    const override =
        options?.currentUserContent !== undefined
            ? { id: lastUserId ?? null, content: options.currentUserContent }
            : undefined

    const messages: ChatMessageInput[] = []
    for (const storedMessage of storedMessages) {
        const eligible = toEligibleMessage(storedMessage, override)
        if (eligible) messages.push(eligible)
    }

    const last = messages[messages.length - 1]
    if (!last || last.role !== 'user') return { ok: false, reason: 'INVALID_INPUT' }

    const trimmed = trimHistory(messages)
    if (!trimmed) return { ok: false, reason: 'TOO_LONG' }
    return { ok: true, ...trimmed }
}
