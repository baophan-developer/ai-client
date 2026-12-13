/**
 * Subscription cho lệnh ứng dụng Main → Renderer (F8, A6).
 *
 * Dùng chung cơ chế chống trùng/gỡ listener của Preload; payload chỉ được chuyển tiếp khi có id nằm
 * trong allowlist. Không có tham số, không có đối tượng Electron.
 */
import {
    isAppCommandId,
    type AppCommandId
} from '../renderer/src/shared/constants/appCommand.constants'
import type { AppCommandEvent } from '../renderer/src/shared/types/appCommand'
import {
    createIpcEventSubscription,
    type IpcEventSource,
    type IpcEventSubscription
} from './ipc-event.bridge'

/** Callback Renderer đăng ký nhận lệnh. */
export type AppCommandListener = (event: AppCommandEvent) => void

/** Phần tối thiểu của `ipcRenderer` mà bridge cần. */
export type AppCommandIpc = IpcEventSource

/** Subscription lệnh ứng dụng. */
export type AppCommandSubscription = IpcEventSubscription<AppCommandEvent>

/**
 * isAppCommandEvent
 *
 * Chức năng chính: validate payload lệnh trước khi chuyển cho Renderer.
 *
 * @param value Payload thô từ IPC.
 * @returns `true` khi là object có `id` thuộc allowlist.
 */
export function isAppCommandEvent(value: unknown): value is AppCommandEvent {
    if (typeof value !== 'object' || value === null) return false
    const candidate = value as { id?: unknown }
    return isAppCommandId(candidate.id)
}

/**
 * createAppCommandSubscription
 *
 * Chức năng chính: tạo subscription cho kênh `app:command`.
 *
 * @param ipc Nguồn sự kiện (thật: `ipcRenderer`; test: bản giả).
 * @param channel Kênh lệnh ứng dụng (hằng số).
 * @returns Subscription dùng cho API Preload.
 *
 * @example
 * ```ts
 * const subscription = createAppCommandSubscription(ipcRenderer, IPC.APP_COMMAND)
 * ```
 */
export function createAppCommandSubscription(
    ipc: AppCommandIpc,
    channel: string
): AppCommandSubscription {
    return createIpcEventSubscription(ipc, channel, isAppCommandEvent)
}

/** Re-export tiện cho nơi khác dùng chung kiểu id. */
export type { AppCommandId }
