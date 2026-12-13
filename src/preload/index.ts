import { contextBridge, ipcRenderer } from 'electron'
import { IPC } from '../main/ipc/channels'
import { createChatStreamSubscription } from './chat.bridge'
import { createSessionsChangedSubscription } from './session.bridge'
import { createStreamEventSubscription } from './stream.bridge'
import type { AppApi } from './types'

/** Một subscription duy nhất cho sự kiện streaming, dùng lại cho mọi lần đăng ký. */
const streamEvents = createStreamEventSubscription(ipcRenderer, IPC.AI_STREAM_EVENT)

/** Một subscription duy nhất cho thay đổi session, dùng lại cho mọi lần đăng ký. */
const sessionEvents = createSessionsChangedSubscription(ipcRenderer, IPC.SESSIONS_CHANGED)

/** Một subscription duy nhất cho sự kiện chat, dùng lại cho mọi lần đăng ký. */
const chatEvents = createChatStreamSubscription(ipcRenderer, IPC.CHAT_STREAM_EVENT)

/**
 * API duy nhất được expose cho Renderer.
 *
 * Mỗi hàm là một thao tác cụ thể gắn với một hằng số kênh; Renderer không bao giờ chọn được
 * kênh hay đọc được `ipcRenderer`.
 */
const api: AppApi = {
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
    stream: {
        start: (request) => ipcRenderer.invoke(IPC.AI_STREAM_START, request),
        abort: (requestId) => ipcRenderer.invoke(IPC.AI_STREAM_ABORT, { requestId }),
        onEvent: (listener) => streamEvents.onEvent(listener)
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
    }
}

try {
    contextBridge.exposeInMainWorld('api', api)
} catch (error: unknown) {
    console.error('[preload] Không expose được API:', error)
}
