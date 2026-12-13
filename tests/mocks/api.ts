import { vi } from 'vitest'
import type { AppApi } from '../../src/preload/types'
import { DEFAULT_SESSION_TITLE } from '../../src/renderer/src/shared/constants/session.constants'
import type { AppCommandEvent } from '../../src/renderer/src/shared/types/appCommand'
import type { ChatStreamEvent } from '../../src/renderer/src/shared/types/chat'
import type { SessionsChangedEvent } from '../../src/renderer/src/shared/types/session'
import { createDefaultPreferences } from '../../src/renderer/src/shared/validators/preferences.schema'

/** Thời gian cố định cho fixture session của mock. */
const FIXED_TIME = '2026-01-02T03:04:05.000Z'

/** Bộ đếm để mỗi lần `sessions.create()` trả một id khác nhau (hợp lệ UUID). */
let sessionCounter = 0

/** Tạo id UUID hợp lệ cho mock (không dùng thật trong app). */
function nextSessionId(): string {
    sessionCounter += 1
    return `00000000-0000-4000-8000-${String(sessionCounter).padStart(12, '0')}`
}

/**
 * Cài `window.api` giả cho test Renderer (thay cho Preload thật).
 *
 * Trả về chính các mock để test assert được lời gọi và cài kết quả. Các mock của F4/F5 có giá trị
 * mặc định "mọi thứ bình thường" để test cũ không phải quan tâm tới chúng; riêng `sessions.list`
 * trả danh sách rỗng để luồng D2 (tự tạo session đầu tiên) chạy được.
 *
 * @returns Mock của các namespace `credentials`, `chat`, `connection`, `preferences`, `storage`,
 *   `sessions`, `external`, `commands`, `diagnostics` + helper phát sự kiện.
 *
 * @example
 * ```ts
 * const api = installMockApi()
 * api.getStatus.mockResolvedValue({ ok: true, data: status })
 * api.listSessions.mockResolvedValue({ ok: true, data: { sessions: [] } })
 * ```
 */
export function installMockApi(): {
    set: ReturnType<typeof vi.fn<AppApi['credentials']['set']>>
    getStatus: ReturnType<typeof vi.fn<AppApi['credentials']['getStatus']>>
    clear: ReturnType<typeof vi.fn<AppApi['credentials']['clear']>>
    sendChat: ReturnType<typeof vi.fn<AppApi['chat']['send']>>
    submitChat: ReturnType<typeof vi.fn<AppApi['chat']['submit']>>
    abortChat: ReturnType<typeof vi.fn<AppApi['chat']['abort']>>
    retryChat: ReturnType<typeof vi.fn<AppApi['chat']['retry']>>
    getChatActive: ReturnType<typeof vi.fn<AppApi['chat']['getActive']>>
    onChatEvent: ReturnType<typeof vi.fn<AppApi['chat']['onEvent']>>
    checkConnection: ReturnType<typeof vi.fn<AppApi['connection']['check']>>
    onCommand: ReturnType<typeof vi.fn<AppApi['commands']['onCommand']>>
    reportDiagnostics: ReturnType<typeof vi.fn<AppApi['diagnostics']['report']>>
    getPreferences: ReturnType<typeof vi.fn<AppApi['preferences']['get']>>
    setPreferences: ReturnType<typeof vi.fn<AppApi['preferences']['set']>>
    getStorageStatus: ReturnType<typeof vi.fn<AppApi['storage']['getStatus']>>
    dismissStorageNotice: ReturnType<typeof vi.fn<AppApi['storage']['dismissNotice']>>
    listSessions: ReturnType<typeof vi.fn<AppApi['sessions']['list']>>
    createSession: ReturnType<typeof vi.fn<AppApi['sessions']['create']>>
    renameSession: ReturnType<typeof vi.fn<AppApi['sessions']['rename']>>
    deleteSession: ReturnType<typeof vi.fn<AppApi['sessions']['delete']>>
    getSession: ReturnType<typeof vi.fn<AppApi['sessions']['get']>>
    onSessionsChanged: ReturnType<typeof vi.fn<AppApi['sessions']['onChanged']>>
    openExternal: ReturnType<typeof vi.fn<AppApi['external']['open']>>
    /** Phát một sự kiện `sessions:changed` tới mọi listener đã đăng ký. */
    emitSessionChange: (event: SessionsChangedEvent) => void
    /** Số listener session đang đăng ký (kiểm tra rò rỉ). */
    sessionListenerCount: () => number
    /** Phát một sự kiện chat tới mọi listener đã đăng ký. */
    emitChatEvent: (event: ChatStreamEvent) => void
    /** Số listener chat đang đăng ký (kiểm tra rò rỉ). */
    chatListenerCount: () => number
    /** Phát một lệnh ứng dụng tới mọi listener đã đăng ký. */
    emitAppCommand: (event: AppCommandEvent) => void
    /** Số listener lệnh đang đăng ký (kiểm tra rò rỉ). */
    commandListenerCount: () => number
} {
    const set = vi.fn<AppApi['credentials']['set']>()
    const getStatus = vi.fn<AppApi['credentials']['getStatus']>()
    const clear = vi.fn<AppApi['credentials']['clear']>()
    const sendChat = vi.fn<AppApi['chat']['send']>()
    const submitChat = vi.fn<AppApi['chat']['submit']>()
    const abortChat = vi.fn<AppApi['chat']['abort']>()
    const retryChat = vi.fn<AppApi['chat']['retry']>()
    const getChatActive = vi.fn<AppApi['chat']['getActive']>()
    const checkConnection = vi.fn<AppApi['connection']['check']>()
    const reportDiagnostics = vi.fn<AppApi['diagnostics']['report']>()

    const getPreferences = vi.fn<AppApi['preferences']['get']>()
    const setPreferences = vi.fn<AppApi['preferences']['set']>()
    const getStorageStatus = vi.fn<AppApi['storage']['getStatus']>()
    const dismissStorageNotice = vi.fn<AppApi['storage']['dismissNotice']>()

    const listSessions = vi.fn<AppApi['sessions']['list']>()
    const createSession = vi.fn<AppApi['sessions']['create']>()
    const renameSession = vi.fn<AppApi['sessions']['rename']>()
    const deleteSession = vi.fn<AppApi['sessions']['delete']>()
    const getSession = vi.fn<AppApi['sessions']['get']>()
    // F7: mở liên kết ngoài — mặc định "không có gì để mở" để test không phụ thuộc IPC.
    const openExternal = vi.fn<AppApi['external']['open']>()

    const sessionListeners = new Set<(event: SessionsChangedEvent) => void>()
    const chatListeners = new Set<(event: ChatStreamEvent) => void>()
    const commandListeners = new Set<(event: AppCommandEvent) => void>()
    const onCommand = vi.fn<AppApi['commands']['onCommand']>((listener) => {
        commandListeners.add(listener)
        return () => {
            commandListeners.delete(listener)
        }
    })
    const onSessionsChanged = vi.fn<AppApi['sessions']['onChanged']>((listener) => {
        sessionListeners.add(listener)
        return () => {
            sessionListeners.delete(listener)
        }
    })
    const onChatEvent = vi.fn<AppApi['chat']['onEvent']>((listener) => {
        chatListeners.add(listener)
        return () => {
            chatListeners.delete(listener)
        }
    })

    // Mặc định: preferences mặc định, không có thông báo lưu trữ, ghi thành công.
    getPreferences.mockResolvedValue({ ok: true, data: createDefaultPreferences() })
    setPreferences.mockResolvedValue({ ok: true, data: createDefaultPreferences() })
    getStorageStatus.mockResolvedValue({
        ok: true,
        data: { readOnly: false, writeHealthy: true, notices: [] }
    })
    dismissStorageNotice.mockResolvedValue({ ok: true, data: undefined })

    // Mặc định session: danh sách rỗng, tạo/đổi tên/xóa thành công với dữ liệu hợp lệ.
    listSessions.mockResolvedValue({ ok: true, data: { sessions: [] } })
    createSession.mockImplementation(async () => {
        const id = nextSessionId()
        return {
            ok: true,
            data: {
                session: {
                    id,
                    title: DEFAULT_SESSION_TITLE,
                    createdAt: FIXED_TIME,
                    updatedAt: FIXED_TIME,
                    messageCount: 0
                }
            }
        }
    })
    renameSession.mockImplementation(async ({ id, title }) => ({
        ok: true,
        data: {
            session: {
                id,
                title,
                createdAt: FIXED_TIME,
                updatedAt: FIXED_TIME,
                messageCount: 0
            }
        }
    }))
    deleteSession.mockImplementation(async ({ id }) => ({ ok: true, data: { id } }))
    getSession.mockImplementation(async ({ id }) => ({
        ok: true,
        data: {
            session: {
                schemaVersion: 1,
                id,
                title: DEFAULT_SESSION_TITLE,
                createdAt: FIXED_TIME,
                updatedAt: FIXED_TIME,
                messages: []
            }
        }
    }))

    submitChat.mockResolvedValue({
        ok: false,
        error: { code: 'NOT_CONFIGURED', message: 'Chưa cấu hình NVIDIA API Key.' }
    })
    abortChat.mockResolvedValue({ ok: true, data: { aborted: false } })
    retryChat.mockResolvedValue({
        ok: false,
        error: { code: 'NOTHING_TO_RETRY', message: 'Không có gì để thử lại.' }
    })
    getChatActive.mockResolvedValue({ ok: true, data: { streams: [] } })
    openExternal.mockResolvedValue({ ok: true, data: { opened: true } })
    reportDiagnostics.mockResolvedValue({ ok: true, data: { accepted: true } })

    window.api = {
        commands: { onCommand },
        diagnostics: { report: reportDiagnostics },
        external: { open: openExternal },
        credentials: { set, getStatus, clear },
        chat: {
            send: sendChat,
            submit: submitChat,
            abort: abortChat,
            retry: retryChat,
            getActive: getChatActive,
            onEvent: onChatEvent
        },
        connection: { check: checkConnection },
        preferences: { get: getPreferences, set: setPreferences },
        storage: { getStatus: getStorageStatus, dismissNotice: dismissStorageNotice },
        sessions: {
            list: listSessions,
            create: createSession,
            rename: renameSession,
            delete: deleteSession,
            get: getSession,
            onChanged: onSessionsChanged
        }
    }

    return {
        set,
        getStatus,
        clear,
        sendChat,
        submitChat,
        abortChat,
        retryChat,
        getChatActive,
        onChatEvent,
        checkConnection,
        onCommand,
        reportDiagnostics,
        getPreferences,
        setPreferences,
        getStorageStatus,
        dismissStorageNotice,
        listSessions,
        createSession,
        renameSession,
        deleteSession,
        getSession,
        onSessionsChanged,
        openExternal,
        emitSessionChange: (event) => {
            for (const listener of sessionListeners) listener(event)
        },
        sessionListenerCount: () => sessionListeners.size,
        emitChatEvent: (event) => {
            for (const listener of chatListeners) listener(event)
        },
        chatListenerCount: () => chatListeners.size,
        emitAppCommand: (event) => {
            for (const listener of commandListeners) listener(event)
        },
        commandListenerCount: () => commandListeners.size
    }
}
