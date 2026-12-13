/**
 * MessageErrorBoundary
 *
 * Chức năng chính: cô lập lỗi render của MỘT tin nhắn để một nội dung hỏng không làm sập cả khung
 * chat (D14).
 *
 * Tính năng:
 * - Bắt mọi lỗi khi render con, chuyển sang văn bản thuần kèm ghi chú.
 * - Chỉ ghi log LOẠI lỗi, không ghi nội dung tin nhắn (nội dung model có thể chứa dữ liệu nhạy cảm).
 * - Không tự thử lại; tin nhắn khác vẫn render bình thường.
 *
 * Cách dùng:
 * @example
 * ```tsx
 * <MessageErrorBoundary text={message.content}>
 *     <MarkdownRenderer text={message.content} />
 * </MessageErrorBoundary>
 * ```
 */
import { Component, type ReactNode } from 'react'
import { RENDERING_MESSAGES } from '../rendering.constants'
import { PlainTextFallback } from './PlainTextFallback'

interface MessageErrorBoundaryProps {
    /** Văn bản gốc dùng cho chế độ dự phòng. */
    text: string
    /** Nội dung đã render. */
    children?: ReactNode
}

interface MessageErrorBoundaryState {
    /** `true` khi đã có lỗi render. */
    failed: boolean
}

/**
 * MessageErrorBoundary
 *
 * Chức năng chính: bọc nội dung một tin nhắn và dự phòng bằng văn bản thuần khi render lỗi.
 *
 * @param props Văn bản gốc + nội dung cần render.
 * @returns Nội dung đã render, hoặc văn bản thuần khi lỗi.
 */
export class MessageErrorBoundary extends Component<
    MessageErrorBoundaryProps,
    MessageErrorBoundaryState
> {
    state: MessageErrorBoundaryState = { failed: false }

    /** Chuyển sang trạng thái dự phòng khi con ném lỗi. */
    static getDerivedStateFromError(): MessageErrorBoundaryState {
        return { failed: true }
    }

    /** Log chỉ loại lỗi: không log stack, không log nội dung tin nhắn. */
    componentDidCatch(error: Error): void {
        console.error('[chat.render] Không render được tin nhắn:', error.name)
    }

    /** Render nội dung hoặc chế độ dự phòng. */
    render(): ReactNode {
        if (this.state.failed) {
            return (
                <PlainTextFallback text={this.props.text} note={RENDERING_MESSAGES.renderError} />
            )
        }

        return this.props.children
    }
}
