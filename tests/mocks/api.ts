import { vi } from 'vitest'
import type { AppApi } from '../../src/preload/types'

/**
 * Cài `window.api` giả cho test Renderer (thay cho Preload thật).
 *
 * Trả về chính các mock để test assert được lời gọi và cài kết quả.
 *
 * @returns Mock của cả bốn namespace: `credentials`, `chat`, `connection`, `stream`.
 *
 * @example
 * ```ts
 * const api = installMockApi()
 * api.getStatus.mockResolvedValue({ ok: true, data: status })
 * ```
 */
export function installMockApi(): {
    set: ReturnType<typeof vi.fn<AppApi['credentials']['set']>>
    getStatus: ReturnType<typeof vi.fn<AppApi['credentials']['getStatus']>>
    clear: ReturnType<typeof vi.fn<AppApi['credentials']['clear']>>
    sendChat: ReturnType<typeof vi.fn<AppApi['chat']['send']>>
    checkConnection: ReturnType<typeof vi.fn<AppApi['connection']['check']>>
    startStream: ReturnType<typeof vi.fn<AppApi['stream']['start']>>
    abortStream: ReturnType<typeof vi.fn<AppApi['stream']['abort']>>
    onStreamEvent: ReturnType<typeof vi.fn<AppApi['stream']['onEvent']>>
} {
    const set = vi.fn<AppApi['credentials']['set']>()
    const getStatus = vi.fn<AppApi['credentials']['getStatus']>()
    const clear = vi.fn<AppApi['credentials']['clear']>()
    const sendChat = vi.fn<AppApi['chat']['send']>()
    const checkConnection = vi.fn<AppApi['connection']['check']>()
    const startStream = vi.fn<AppApi['stream']['start']>()
    const abortStream = vi.fn<AppApi['stream']['abort']>()
    const onStreamEvent = vi.fn<AppApi['stream']['onEvent']>()

    window.api = {
        credentials: { set, getStatus, clear },
        chat: { send: sendChat },
        connection: { check: checkConnection },
        stream: { start: startStream, abort: abortStream, onEvent: onStreamEvent }
    }

    return {
        set,
        getStatus,
        clear,
        sendChat,
        checkConnection,
        startStream,
        abortStream,
        onStreamEvent
    }
}
