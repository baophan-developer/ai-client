/**
 * Bề mặt công khai của feature Chat.
 *
 * F6 export panel + hook/selector cho khung chat; F3 vẫn giữ API streaming cũ (không còn dùng trong
 * UI, đề xuất dọn ở F8). `MessageContent` render Markdown an toàn cho câu trả lời AI và giữ text
 * thuần cho tin nhắn người dùng.
 */
export { ChatPanel } from './components/ChatPanel'
export { MessageContent } from './components/MessageContent'
export { useChat, useChatBootstrap, useChatSession } from './hooks/useChat'
export type { UseChatResult } from './hooks/useChat'
export { useConversation } from './hooks/useConversation'
export {
    useChatStore,
    type ChatLiveBuffer,
    type ChatState,
    type ChatLoadStatus
} from './store/chat.store'
export { chatStreamService, createChatStreamService } from './services/stream.service'
export type { ChatStreamService } from './services/stream.service'
export { useStreamRequest } from './hooks/useStreamRequest'
export type { UseStreamRequestResult } from './hooks/useStreamRequest'
export { selectIsStreaming, selectStreamRequest, useStreamStore } from './store/stream.store'
export type { StreamRequestState, StreamStoreState } from './store/stream.store'
