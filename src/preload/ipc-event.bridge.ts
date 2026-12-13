/**
 * Cầu nối sự kiện IPC dùng chung cho Preload.
 *
 * Bất biến:
 * - Renderer không bao giờ thấy `IpcRendererEvent` hay payload lạ: wrapper chỉ chuyển tiếp giá trị
 *   đã qua guard của miền tương ứng.
 * - Cùng một callback được đăng ký hai lần vẫn chỉ nhận sự kiện một lần (chống tích lũy listener).
 * - Unsubscribe gỡ đúng wrapper của callback đó; gọi lại lần nữa không làm gì.
 * - Không expose `ipcRenderer` hay tên kênh ra Renderer.
 */

/** Phần tối thiểu của `ipcRenderer` mà cầu nối cần. */
export interface IpcEventSource {
    /** Đăng ký listener cho một kênh. */
    on(channel: string, listener: (event: unknown, payload: unknown) => void): void
    /** Gỡ đúng listener đã đăng ký. */
    removeListener(channel: string, listener: (event: unknown, payload: unknown) => void): void
}

/** Guard kiểm tra payload trước khi chuyển cho Renderer. */
export type IpcEventGuard<T> = (payload: unknown) => payload is T

/** Subscription trả về cho Preload. */
export interface IpcEventSubscription<T> {
    /**
     * Đăng ký một callback.
     *
     * @param listener Callback chỉ nhận giá trị đã qua guard.
     * @returns Hàm gỡ đăng ký (gọi nhiều lần vẫn an toàn).
     */
    onEvent(listener: (value: T) => void): () => void
}

/**
 * createIpcEventSubscription
 *
 * Chức năng chính: tạo subscription dùng chung cho một kênh sự kiện Main → Renderer.
 *
 * @param ipc Nguồn sự kiện (thật: `ipcRenderer`; test: bản giả).
 * @param channel Kênh sự kiện (hằng số, Renderer không chọn được).
 * @param guard Hàm kiểm tra hình dạng payload.
 * @returns Subscription dùng cho API Preload.
 *
 * @example
 * ```ts
 * const subscription = createIpcEventSubscription(ipcRenderer, IPC.SESSIONS_CHANGED, isSessionsChangedEvent)
 * ```
 */
export function createIpcEventSubscription<T>(
    ipc: IpcEventSource,
    channel: string,
    guard: IpcEventGuard<T>
): IpcEventSubscription<T> {
    /** Callback gốc → wrapper đã gắn vào `ipcRenderer`. */
    const wrappers = new Map<(value: T) => void, (event: unknown, payload: unknown) => void>()

    function remove(listener: (value: T) => void): void {
        const wrapper = wrappers.get(listener)
        if (!wrapper) return

        wrappers.delete(listener)
        ipc.removeListener(channel, wrapper)
    }

    return {
        onEvent(listener: (value: T) => void): () => void {
            if (!wrappers.has(listener)) {
                const wrapper = (_event: unknown, payload: unknown): void => {
                    if (guard(payload)) listener(payload)
                }
                wrappers.set(listener, wrapper)
                ipc.on(channel, wrapper)
            }

            return () => remove(listener)
        }
    }
}
