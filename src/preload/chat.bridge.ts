import type { ChatStreamEvent } from '../renderer/src/shared/types/chat'
import { isChatStreamEvent } from '../renderer/src/shared/validators/chatEvent.guard'
import {
    createIpcEventSubscription,
    type IpcEventSource,
    type IpcEventSubscription
} from './ipc-event.bridge'

/** Callback Renderer đăng ký nhận sự kiện chat. */
export type ChatStreamListener = (event: ChatStreamEvent) => void

/** Phần tối thiểu của `ipcRenderer` mà bridge cần. */
export type ChatEventIpc = IpcEventSource

/** Đăng ký nhận sự kiện chat; `onEvent` trả hàm unsubscribe. */
export type ChatStreamSubscription = IpcEventSubscription<ChatStreamEvent>

/**
 * createChatStreamSubscription
 *
 * Chức năng chính: tạo subscription cho `chat:stream:event`.
 *
 * Dùng guard viết tay (không Zod) vì Preload chạy sandbox; payload lạ bị bỏ qua, listener không
 * tích lũy và unsubscribe gỡ đúng wrapper của mình.
 *
 * @param ipc Nguồn sự kiện (thật: `ipcRenderer`; test: bản giả).
 * @param channel Kênh sự kiện chat (hằng số).
 * @returns Subscription dùng cho API Preload.
 *
 * @example
 * ```ts
 * const subscription = createChatStreamSubscription(ipcRenderer, IPC.CHAT_STREAM_EVENT)
 * ```
 */
export function createChatStreamSubscription(
    ipc: ChatEventIpc,
    channel: string
): ChatStreamSubscription {
    return createIpcEventSubscription(ipc, channel, isChatStreamEvent)
}
