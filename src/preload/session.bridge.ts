import type { SessionsChangedEvent } from '../renderer/src/shared/types/session'
import { isSessionsChangedEvent } from '../renderer/src/shared/validators/session.guard'
import {
    createIpcEventSubscription,
    type IpcEventSource,
    type IpcEventSubscription
} from './ipc-event.bridge'

/** Callback Renderer đăng ký nhận thay đổi danh sách session. */
export type SessionsChangedListener = (event: SessionsChangedEvent) => void

/** Phần tối thiểu của `ipcRenderer` mà bridge cần. */
export type SessionsEventIpc = IpcEventSource

/** Đăng ký nhận sự kiện thay đổi session; `onChanged` trả hàm unsubscribe. */
export type SessionsChangedSubscription = IpcEventSubscription<SessionsChangedEvent>

/**
 * createSessionsChangedSubscription
 *
 * Chức năng chính: tạo subscription cho `sessions:changed`.
 *
 * Payload sai hình dạng (hoặc chứa field lạ) bị bỏ qua, nên Renderer không bao giờ nhận sự kiện
 * lạ; subscription cũng chống trùng listener và gỡ đúng listener khi unsubscribe.
 *
 * @param ipc Nguồn sự kiện (thật: `ipcRenderer`; test: bản giả).
 * @param channel Kênh sự kiện thay đổi session (hằng số).
 * @returns Subscription dùng cho API Preload.
 *
 * @example
 * ```ts
 * const subscription = createSessionsChangedSubscription(ipcRenderer, IPC.SESSIONS_CHANGED)
 * const unsubscribe = subscription.onChanged((event) => applyChange(event))
 * ```
 */
export function createSessionsChangedSubscription(
    ipc: SessionsEventIpc,
    channel: string
): SessionsChangedSubscription {
    return createIpcEventSubscription(ipc, channel, isSessionsChangedEvent)
}
