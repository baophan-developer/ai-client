import { z } from 'zod'
import {
    CHAT_ROLES,
    MAX_CHAT_MESSAGES,
    MAX_CHAT_MESSAGE_LENGTH,
    MAX_CHAT_TOTAL_LENGTH
} from '../constants/chat.constants'
import { generationSettingsSchema } from './generation.schema'

/**
 * Schema của MỘT tin nhắn gửi lên model.
 *
 * `strictObject` + `trim`: field lạ (ví dụ `reasoning`) bị từ chối, nội dung được trim trước khi
 * gửi. Hợp đồng này KHÔNG có trường reasoning: lịch sử hội thoại gửi lại API chỉ gồm role và
 * content (NVIDIA không nói rõ có nhận lại reasoning hay không — xem báo cáo F2 mục open question).
 */
export const chatMessageInputSchema = z.strictObject({
    role: z.enum(CHAT_ROLES, { error: 'Role của tin nhắn không hợp lệ.' }),
    content: z
        .string({ error: 'Nội dung tin nhắn phải là chuỗi.' })
        .trim()
        .min(1, 'Nội dung tin nhắn không được để trống.')
        .max(MAX_CHAT_MESSAGE_LENGTH, `Mỗi tin nhắn tối đa ${MAX_CHAT_MESSAGE_LENGTH} ký tự.`)
})

/**
 * Schema của một yêu cầu `chat:send`.
 *
 * Ngoài validate từng field, schema còn kiểm tra các luật ở cấp hội thoại mà tài liệu NVIDIA yêu
 * cầu: tin nhắn cuối phải của `user`, `system` nếu có phải nằm đầu, và tổng độ dài không vượt
 * `MAX_CHAT_TOTAL_LENGTH`.
 */
export const chatSendRequestSchema = z
    .strictObject({
        messages: z
            .array(chatMessageInputSchema, { error: 'Danh sách tin nhắn không hợp lệ.' })
            .min(1, 'Cần ít nhất một tin nhắn.')
            .max(MAX_CHAT_MESSAGES, `Mỗi yêu cầu tối đa ${MAX_CHAT_MESSAGES} tin nhắn.`),
        settings: generationSettingsSchema
    })
    .superRefine((request, ctx) => {
        const lastMessage = request.messages[request.messages.length - 1]
        if (lastMessage?.role !== 'user') {
            ctx.addIssue({
                code: 'custom',
                path: ['messages'],
                message: 'Tin nhắn cuối cùng phải của người dùng (user).'
            })
        }

        if (request.messages.findIndex((message) => message.role === 'system') > 0) {
            ctx.addIssue({
                code: 'custom',
                path: ['messages'],
                message: 'Tin nhắn system chỉ được nằm ở đầu hội thoại.'
            })
        }

        const totalLength = request.messages.reduce(
            (total, message) => total + message.content.length,
            0
        )
        if (totalLength > MAX_CHAT_TOTAL_LENGTH) {
            ctx.addIssue({
                code: 'custom',
                path: ['messages'],
                message: `Tổng độ dài hội thoại tối đa ${MAX_CHAT_TOTAL_LENGTH} ký tự.`
            })
        }
    })

/** Một tin nhắn đầu vào của hội thoại. */
export type ChatMessageInput = z.infer<typeof chatMessageInputSchema>

/** Yêu cầu `chat:send` đã validate. */
export type ChatSendRequest = z.infer<typeof chatSendRequestSchema>
