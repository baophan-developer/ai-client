import { vi } from 'vitest'
import type { AppApi } from '../../src/preload/types'
import { createDefaultPreferences } from '../../src/renderer/src/shared/validators/preferences.schema'

/**
 * Cài `window.api` giả cho test Renderer (thay cho Preload thật).
 *
 * Trả về chính các mock để test assert được lời gọi và cài kết quả. Các mock mới của F4
 * (`preferences`, `storage`) có giá trị mặc định "mọi thứ bình thường" để test cũ không phải quan
 * tâm tới chúng.
 *
 * @returns Mock của các namespace `credentials`, `chat`, `connection`, `stream`, `preferences`,
 *   `storage`.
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
    getPreferences: ReturnType<typeof vi.fn<AppApi['preferences']['get']>>
    setPreferences: ReturnType<typeof vi.fn<AppApi['preferences']['set']>>
    getStorageStatus: ReturnType<typeof vi.fn<AppApi['storage']['getStatus']>>
    dismissStorageNotice: ReturnType<typeof vi.fn<AppApi['storage']['dismissNotice']>>
} {
    const set = vi.fn<AppApi['credentials']['set']>()
    const getStatus = vi.fn<AppApi['credentials']['getStatus']>()
    const clear = vi.fn<AppApi['credentials']['clear']>()
    const sendChat = vi.fn<AppApi['chat']['send']>()
    const checkConnection = vi.fn<AppApi['connection']['check']>()
    const startStream = vi.fn<AppApi['stream']['start']>()
    const abortStream = vi.fn<AppApi['stream']['abort']>()
    const onStreamEvent = vi.fn<AppApi['stream']['onEvent']>()

    const getPreferences = vi.fn<AppApi['preferences']['get']>()
    const setPreferences = vi.fn<AppApi['preferences']['set']>()
    const getStorageStatus = vi.fn<AppApi['storage']['getStatus']>()
    const dismissStorageNotice = vi.fn<AppApi['storage']['dismissNotice']>()

    // Mặc định: preferences mặc định, không có thông báo lưu trữ, ghi thành công.
    getPreferences.mockResolvedValue({ ok: true, data: createDefaultPreferences() })
    setPreferences.mockResolvedValue({ ok: true, data: createDefaultPreferences() })
    getStorageStatus.mockResolvedValue({
        ok: true,
        data: { readOnly: false, writeHealthy: true, notices: [] }
    })
    dismissStorageNotice.mockResolvedValue({ ok: true, data: undefined })

    window.api = {
        credentials: { set, getStatus, clear },
        chat: { send: sendChat },
        connection: { check: checkConnection },
        stream: { start: startStream, abort: abortStream, onEvent: onStreamEvent },
        preferences: { get: getPreferences, set: setPreferences },
        storage: { getStatus: getStorageStatus, dismissNotice: dismissStorageNotice }
    }

    return {
        set,
        getStatus,
        clear,
        sendChat,
        checkConnection,
        startStream,
        abortStream,
        onStreamEvent,
        getPreferences,
        setPreferences,
        getStorageStatus,
        dismissStorageNotice
    }
}
