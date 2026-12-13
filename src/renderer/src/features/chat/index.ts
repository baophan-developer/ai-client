/**
 * Bề mặt công khai của feature Chat.
 *
 * F6 export panel + hook/selector cho khung chat; F8 đã bỏ bề mặt `stream:*` cũ của F3 (không còn
 * nơi dùng). `MessageContent` render Markdown an toàn cho câu trả lời AI và giữ text thuần cho tin
 * nhắn người dùng.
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
