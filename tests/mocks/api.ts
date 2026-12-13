import { vi } from 'vitest'
import type { AppApi } from '../../src/preload/types'

/**
 * Cài `window.api` giả cho test Renderer (thay cho Preload thật).
 *
 * Trả về chính các mock để test assert được lời gọi và cài kết quả.
 *
 * @returns Mock của cả ba namespace: `credentials`, `chat`, `connection`.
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
} {
    const set = vi.fn<AppApi['credentials']['set']>()
    const getStatus = vi.fn<AppApi['credentials']['getStatus']>()
    const clear = vi.fn<AppApi['credentials']['clear']>()
    const sendChat = vi.fn<AppApi['chat']['send']>()
    const checkConnection = vi.fn<AppApi['connection']['check']>()

    window.api = {
        credentials: { set, getStatus, clear },
        chat: { send: sendChat },
        connection: { check: checkConnection }
    }

    return { set, getStatus, clear, sendChat, checkConnection }
}
