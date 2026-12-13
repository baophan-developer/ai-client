import { useMemo } from 'react'
import type { StoredMessage } from '@/shared/validators/session.schema'
import { useChatStore } from '../store/chat.store'

/**
 * useConversation
 *
 * Chức năng chính: gộp tin nhắn đã tải với live buffer thành danh sách để render.
 *
 * - Tin nhắn đang stream lấy nội dung/reasoning/trạng thái mới nhất từ buffer.
 * - Buffer của tin nhắn chưa kịp có trong danh sách (submit chưa trả về) được thêm tạm ở cuối.
 * - Trả mảng ổn định theo dữ liệu (useMemo) để không re-render vì mảng mới mỗi lần đọc store.
 *
 * @param sessionId Session đang mở, hoặc `null`.
 * @returns Danh sách tin nhắn theo thứ tự hiển thị.
 *
 * @example
 * ```ts
 * const messages = useConversation(activeSessionId)
 * ```
 */
export function useConversation(sessionId: string | null): StoredMessage[] {
    const stored = useChatStore((state) =>
        sessionId ? state.messagesBySession[sessionId] : undefined
    )
    const buffers = useChatStore((state) => state.liveBuffers)

    return useMemo(() => {
        if (!sessionId) return []

        const base = stored ?? []
        const merged = base.map((message) => {
            const buffer = buffers[`${sessionId}:${message.id}`]
            if (!buffer) return message

            return {
                ...message,
                content: buffer.content,
                reasoning: buffer.reasoning,
                status: buffer.status,
                ...(buffer.finishReason !== undefined ? { finishReason: buffer.finishReason } : {}),
                ...(buffer.usage !== undefined ? { usage: buffer.usage } : {}),
                ...(buffer.errorCode !== undefined ? { error: { code: buffer.errorCode } } : {})
            } satisfies StoredMessage
        })

        const knownIds = new Set(merged.map((message) => message.id))
        for (const buffer of Object.values(buffers)) {
            if (buffer.sessionId !== sessionId || knownIds.has(buffer.messageId)) continue

            merged.push({
                id: buffer.messageId,
                role: 'assistant',
                content: buffer.content,
                reasoning: buffer.reasoning,
                status: buffer.status,
                createdAt: new Date().toISOString(),
                ...(buffer.finishReason !== undefined ? { finishReason: buffer.finishReason } : {}),
                ...(buffer.usage !== undefined ? { usage: buffer.usage } : {}),
                ...(buffer.errorCode !== undefined ? { error: { code: buffer.errorCode } } : {})
            })
        }

        return merged
    }, [sessionId, stored, buffers])
}
