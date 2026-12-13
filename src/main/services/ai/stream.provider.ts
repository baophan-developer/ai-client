import type { WebContents } from 'electron'
import { IPC } from '../../ipc/channels'
import { getChatProvider } from './ai.provider'
import { createStreamManager, type StreamManager, type StreamTarget } from './stream.manager'

/** Instance dùng chung của cả app; tạo muộn để không chạm `webContents` khi app chưa ready. */
let instance: StreamManager | null = null

/**
 * createWebContentsTarget
 *
 * Chức năng chính: bọc một `WebContents` của Electron thành `StreamTarget` cho stream manager.
 *
 * Đây là chỗ DUY NHẤT biết cách Electron báo "cửa sổ không còn dùng được":
 * - `destroyed`: cửa sổ bị đóng.
 * - `render-process-gone`: renderer crash hoặc bị kill.
 * - `did-start-navigation` của frame chính, không phải same-document: reload/điều hướng lại.
 *
 * Nhờ adapter này, manager không import `electron` và test được bằng target giả.
 *
 * @param webContents WebContents của cửa sổ đã bắt đầu stream.
 * @returns Target dùng cho manager.
 *
 * @example
 * ```ts
 * manager.start({ request, target: createWebContentsTarget(event.sender) })
 * ```
 */
export function createWebContentsTarget(webContents: WebContents): StreamTarget {
    return {
        id: webContents.id,
        isDestroyed: () => webContents.isDestroyed(),
        send: (channel, event) => webContents.send(channel, event),
        onGone: (listener) => {
            const onDestroyed = (): void => listener()
            const onProcessGone = (): void => listener()
            const onNavigation = (
                _event: unknown,
                _url: string,
                isInPlace: boolean,
                isMainFrame: boolean
            ): void => {
                // Same-document (hash, history.pushState) không phải reload nên stream vẫn sống.
                if (isMainFrame && !isInPlace) listener()
            }

            webContents.once('destroyed', onDestroyed)
            webContents.once('render-process-gone', onProcessGone)
            webContents.on('did-start-navigation', onNavigation)

            return () => {
                webContents.removeListener('destroyed', onDestroyed)
                webContents.removeListener('render-process-gone', onProcessGone)
                webContents.removeListener('did-start-navigation', onNavigation)
            }
        }
    }
}

/**
 * getStreamManager
 *
 * Chức năng chính: trả về stream manager dùng chung, đã nối với provider chat của F2 và kênh sự
 * kiện streaming.
 *
 * @returns Manager dùng cho IPC handler.
 *
 * @example
 * ```ts
 * getStreamManager().start({ request, target })
 * ```
 */
export function getStreamManager(): StreamManager {
    if (!instance) {
        instance = createStreamManager({
            provider: getChatProvider(),
            // Kênh sự kiện DUY NHẤT còn dùng là của orchestrator chat (F6); bề mặt `stream:*` cũ đã bỏ.
            eventChannel: IPC.CHAT_STREAM_EVENT
        })
    }
    return instance
}
