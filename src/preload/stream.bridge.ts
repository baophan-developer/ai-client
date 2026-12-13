import type { StreamEvent } from '../renderer/src/shared/types/stream'
import { isStreamEvent } from '../renderer/src/shared/validators/stream.guard'
import {
    createIpcEventSubscription,
    type IpcEventSource,
    type IpcEventSubscription
} from './ipc-event.bridge'

/** Callback Renderer đăng ký nhận sự kiện streaming. */
export type StreamEventListener = (event: StreamEvent) => void

/**
 * Phần tối thiểu của `ipcRenderer` mà bridge cần.
 *
 * Tách interface này để test được subscription mà không cần chạy Electron thật.
 */
export type StreamEventIpc = IpcEventSource

/** Đăng ký nhận sự kiện streaming; `onEvent` trả hàm unsubscribe. */
export type StreamEventSubscription = IpcEventSubscription<StreamEvent>

/**
 * createStreamEventSubscription
 *
 * Chức năng chính: tạo một subscription dùng chung cho các sự kiện streaming từ Main.
 *
 * Dùng chung cơ chế chống trùng/gỡ listener với mọi kênh sự kiện khác ở Preload
 * (`ipc-event.bridge.ts`); chỉ khác guard `isStreamEvent`.
 *
 * @param ipc Nguồn sự kiện (thật: `ipcRenderer`; test: bản giả).
 * @param channel Kênh sự kiện streaming (hằng số, Renderer không chọn được).
 * @returns Subscription dùng cho API Preload.
 *
 * @example
 * ```ts
 * const subscription = createStreamEventSubscription(ipcRenderer, IPC.AI_STREAM_EVENT)
 * const unsubscribe = subscription.onEvent((event) => console.log(event.type))
 * ```
 */
export function createStreamEventSubscription(
    ipc: StreamEventIpc,
    channel: string
): StreamEventSubscription {
    return createIpcEventSubscription(ipc, channel, isStreamEvent)
}
