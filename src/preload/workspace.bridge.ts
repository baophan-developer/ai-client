/**
 * Subscription cho sự kiện workspace (F9).
 *
 * Dùng chung cơ chế chống trùng/gỡ listener của Preload; payload chỉ được chuyển tiếp khi đúng
 * hình dạng `{ workspace }`.
 */
import type { WorkspaceChangedEvent } from '../renderer/src/shared/types/workspace'
import { isWorkspaceChangedEvent } from '../renderer/src/shared/validators/workspace.guard'
import {
    createIpcEventSubscription,
    type IpcEventSource,
    type IpcEventSubscription
} from './ipc-event.bridge'

/** Callback Renderer đăng ký nhận thay đổi workspace. */
export type WorkspaceChangedListener = (event: WorkspaceChangedEvent) => void

/** Subscription workspace. */
export type WorkspaceChangedSubscription = IpcEventSubscription<WorkspaceChangedEvent>

/**
 * createWorkspaceChangedSubscription
 *
 * Chức năng chính: tạo subscription cho `workspace:changed`.
 *
 * @param ipc Nguồn sự kiện (thật: `ipcRenderer`; test: bản giả).
 * @param channel Kênh sự kiện workspace (hằng số).
 */
export function createWorkspaceChangedSubscription(
    ipc: IpcEventSource,
    channel: string
): WorkspaceChangedSubscription {
    return createIpcEventSubscription(ipc, channel, isWorkspaceChangedEvent)
}
