import type { StreamEvent } from '../renderer/src/shared/types/stream'
import { isStreamEvent } from '../renderer/src/shared/validators/stream.guard'

/** Callback Renderer đăng ký nhận sự kiện streaming. */
export type StreamEventListener = (event: StreamEvent) => void

/**
 * Phần tối thiểu của `ipcRenderer` mà bridge cần.
 *
 * Tách interface này để test được subscription mà không cần chạy Electron thật.
 */
export interface StreamEventIpc {
    on(channel: string, listener: (event: unknown, payload: unknown) => void): void
    removeListener(channel: string, listener: (event: unknown, payload: unknown) => void): void
}

/** Đăng ký nhận sự kiện streaming; `onEvent` trả hàm unsubscribe. */
export interface StreamEventSubscription {
    /**
     * Đăng ký một callback.
     *
     * @param listener Callback chỉ nhận `StreamEvent` đã kiểm tra hình dạng.
     * @returns Hàm gỡ đăng ký (gọi nhiều lần vẫn an toàn).
     */
    onEvent(listener: StreamEventListener): () => void
}

/**
 * createStreamEventSubscription
 *
 * Chức năng chính: tạo một subscription dùng chung cho các sự kiện streaming từ Main.
 *
 * Bất biến:
 * - Renderer không bao giờ thấy `IpcRendererEvent` hay payload lạ: wrapper chỉ chuyển tiếp
 *   `StreamEvent` đã qua `isStreamEvent`.
 * - Cùng một callback được đăng ký hai lần vẫn chỉ nhận sự kiện một lần (chống tích lũy listener).
 * - Unsubscribe gỡ đúng wrapper của callback đó; gọi lại lần nữa không làm gì.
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
    /** Callback gốc → wrapper đã gắn vào `ipcRenderer`. */
    const wrappers = new Map<StreamEventListener, (event: unknown, payload: unknown) => void>()

    function remove(listener: StreamEventListener): void {
        const wrapper = wrappers.get(listener)
        if (!wrapper) return
        wrappers.delete(listener)
        ipc.removeListener(channel, wrapper)
    }

    return {
        onEvent(listener: StreamEventListener): () => void {
            if (!wrappers.has(listener)) {
                const wrapper = (_event: unknown, payload: unknown): void => {
                    if (isStreamEvent(payload)) listener(payload)
                }
                wrappers.set(listener, wrapper)
                ipc.on(channel, wrapper)
            }

            return () => remove(listener)
        }
    }
}
