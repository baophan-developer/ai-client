import { vi } from 'vitest'
import type { AppApi } from '../../src/preload/types'

/**
 * Cài `window.api` giả cho test Renderer (thay cho Preload thật).
 *
 * Trả về chính các mock để test assert được lời gọi và cài kết quả.
 *
 * @returns Ba mock của namespace `credentials`.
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
} {
    const set = vi.fn<AppApi['credentials']['set']>()
    const getStatus = vi.fn<AppApi['credentials']['getStatus']>()
    const clear = vi.fn<AppApi['credentials']['clear']>()

    window.api = { credentials: { set, getStatus, clear } }

    return { set, getStatus, clear }
}
