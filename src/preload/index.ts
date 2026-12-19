import { contextBridge, ipcRenderer } from 'electron'
import { IPC } from '../main/ipc/channels'
import { createAppCommandSubscription } from './commands.bridge'
import { createChatStreamSubscription } from './chat.bridge'
import { createSessionsChangedSubscription } from './session.bridge'
import { createWorkspaceChangedSubscription } from './workspace.bridge'
import type { AppApi } from './types'

/** Một subscription duy nhất cho lệnh ứng dụng, dùng lại cho mọi lần đăng ký. */
const commandEvents = createAppCommandSubscription(ipcRenderer, IPC.APP_COMMAND)

/** Một subscription duy nhất cho thay đổi session, dùng lại cho mọi lần đăng ký. */
const sessionEvents = createSessionsChangedSubscription(ipcRenderer, IPC.SESSIONS_CHANGED)

/** Một subscription duy nhất cho sự kiện chat, dùng lại cho mọi lần đăng ký. */
const chatEvents = createChatStreamSubscription(ipcRenderer, IPC.CHAT_STREAM_EVENT)

/** Một subscription duy nhất cho thay đổi workspace, dùng lại cho mọi lần đăng ký. */
const workspaceEvents = createWorkspaceChangedSubscription(ipcRenderer, IPC.WORKSPACE_CHANGED)

/**
 * API duy nhất được expose cho Renderer.
 *
 * Mỗi hàm là một thao tác cụ thể gắn với một hằng số kênh; Renderer không bao giờ chọn được
 * kênh hay đọc được `ipcRenderer`.
 */
const api: AppApi = {
    commands: {
        // Chỉ chuyển đúng `{ id }`: không tham số, không thuộc tính thừa từ payload IPC.
        onCommand: (listener) => commandEvents.onEvent((event) => listener({ id: event.id }))
    },
    diagnostics: {
        report: (request) => ipcRenderer.invoke(IPC.DIAGNOSTICS_REPORT, request)
    },
    external: {
        open: (request) => ipcRenderer.invoke(IPC.EXTERNAL_OPEN, request)
    },
    credentials: {
        set: (apiKey) => ipcRenderer.invoke(IPC.CREDENTIAL_SET, { apiKey }),
        getStatus: () => ipcRenderer.invoke(IPC.CREDENTIAL_STATUS),
        clear: () => ipcRenderer.invoke(IPC.CREDENTIAL_CLEAR)
    },
    chat: {
        send: (request) => ipcRenderer.invoke(IPC.CHAT_SEND, request),
        submit: (request) => ipcRenderer.invoke(IPC.CHAT_SUBMIT, request),
        abort: (request) => ipcRenderer.invoke(IPC.CHAT_ABORT, request),
        retry: (request) => ipcRenderer.invoke(IPC.CHAT_RETRY, request),
        getActive: () => ipcRenderer.invoke(IPC.CHAT_GET_ACTIVE),
        onEvent: (listener) => chatEvents.onEvent(listener)
    },
    connection: {
        check: () => ipcRenderer.invoke(IPC.CONNECTION_CHECK)
    },
    preferences: {
        get: () => ipcRenderer.invoke(IPC.PREFERENCES_GET),
        set: (patch) => ipcRenderer.invoke(IPC.PREFERENCES_SET, patch)
    },
    storage: {
        getStatus: () => ipcRenderer.invoke(IPC.STORAGE_STATUS),
        dismissNotice: (notices) => ipcRenderer.invoke(IPC.STORAGE_DISMISS_NOTICE, { notices })
    },
    sessions: {
        list: () => ipcRenderer.invoke(IPC.SESSIONS_LIST),
        create: () => ipcRenderer.invoke(IPC.SESSIONS_CREATE),
        rename: (request) => ipcRenderer.invoke(IPC.SESSIONS_RENAME, request),
        delete: (request) => ipcRenderer.invoke(IPC.SESSIONS_DELETE, request),
        get: (request) => ipcRenderer.invoke(IPC.SESSIONS_GET, request),
        onChanged: (listener) => sessionEvents.onEvent(listener)
    },
    workspace: {
        getCurrent: () => ipcRenderer.invoke(IPC.WORKSPACE_GET_CURRENT),
        select: () => ipcRenderer.invoke(IPC.WORKSPACE_SELECT),
        openRecent: (request) => ipcRenderer.invoke(IPC.WORKSPACE_OPEN_RECENT, request),
        close: () => ipcRenderer.invoke(IPC.WORKSPACE_CLOSE),
        listRecent: () => ipcRenderer.invoke(IPC.WORKSPACE_LIST_RECENT),
        removeRecent: (request) => ipcRenderer.invoke(IPC.WORKSPACE_REMOVE_RECENT, request),
        listDirectory: (request) => ipcRenderer.invoke(IPC.WORKSPACE_LIST_DIRECTORY, request),
        readFile: (request) => ipcRenderer.invoke(IPC.WORKSPACE_READ_FILE, request),
        checkFiles: (request) => ipcRenderer.invoke(IPC.WORKSPACE_CHECK_FILES, request),
        getStatus: (request) => ipcRenderer.invoke(IPC.WORKSPACE_GET_STATUS, request),
        onChanged: (listener) => workspaceEvents.onEvent(listener)
    },
    attachments: {
        prepare: (request) => ipcRenderer.invoke(IPC.ATTACHMENTS_PREPARE, request),
        getPreview: (request) => ipcRenderer.invoke(IPC.ATTACHMENTS_GET_PREVIEW, request),
        discard: (request) => ipcRenderer.invoke(IPC.ATTACHMENTS_DISCARD, request),
        getConsentStatus: () => ipcRenderer.invoke(IPC.ATTACHMENTS_GET_CONSENT_STATUS),
        resetConsent: () => ipcRenderer.invoke(IPC.ATTACHMENTS_RESET_CONSENT)
    }
}

try {
    contextBridge.exposeInMainWorld('api', api)
} catch (error: unknown) {
    console.error('[preload] Không expose được API:', error)
}
