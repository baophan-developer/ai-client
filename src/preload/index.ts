import { contextBridge, ipcRenderer } from 'electron'
import { IPC } from '../main/ipc/channels'
import type { AppApi } from './types'

/**
 * API duy nhất được expose cho Renderer.
 *
 * Mỗi hàm là một thao tác cụ thể gắn với một hằng số kênh; Renderer không bao giờ chọn được
 * kênh hay đọc được `ipcRenderer`.
 */
const api: AppApi = {
    credentials: {
        set: (apiKey) => ipcRenderer.invoke(IPC.CREDENTIAL_SET, { apiKey }),
        getStatus: () => ipcRenderer.invoke(IPC.CREDENTIAL_STATUS),
        clear: () => ipcRenderer.invoke(IPC.CREDENTIAL_CLEAR)
    }
}

try {
    contextBridge.exposeInMainWorld('api', api)
} catch (error: unknown) {
    console.error('[preload] Không expose được API:', error)
}
