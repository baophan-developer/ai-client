/**
 * Lắp ráp (wiring) dịch vụ tệp đính kèm cho Main (F10).
 *
 * Đây là nơi duy nhất dùng `app.getPath('userData')`, `dialog.showMessageBox` native và nối
 * workspace/credential/session-delete hooks với AttachmentService (không import Electron).
 */
import { app, BrowserWindow, dialog, webContents } from 'electron'
import {
    ATTACHMENT_CONSENT_DISCLOSURE,
    ATTACHMENT_LIMITS
} from '../../../renderer/src/shared/constants/attachments.constants'
import type { FileContent, WorkspaceInfo } from '../../../renderer/src/shared/types/workspace'
import type { Result } from '../../../renderer/src/shared/types/result'
import { logger as sharedLogger } from '../logger/logger.service'
import { getCredentialService } from '../security/credential.provider'
import { createJsonFileStore } from '../storage/json.file-store'
import { resolveStorageRoot } from '../storage/storage.paths'
import { createStorageStatusTracker } from '../storage/storage.status'
import { registerSessionDeleteHook } from '../storage/session-deletion.hooks'
import { getWorkspaceService } from '../workspace/workspace.provider'
import {
    createAttachmentService,
    type AttachmentService,
    type AttachmentWorkspacePort
} from './attachment.service'
import { createConsentService, type ConsentService } from './consent.service'

let instance: AttachmentService | null = null
let consent: ConsentService | null = null
let unsubscribeWorkspace: (() => void) | null = null
let unregisterDeleteHook: (() => void) | null = null

/** Hộp thoại đồng ý NATIVE do Main sở hữu; mặc định là Hủy (defaultId/cancelId = 1). */
async function confirmNativeConsent(windowId: number): Promise<boolean> {
    try {
        const contents = webContents.fromId(windowId)
        const parent = contents ? BrowserWindow.fromWebContents(contents) : null
        const options: Electron.MessageBoxOptions = {
            type: 'warning',
            title: ATTACHMENT_CONSENT_DISCLOSURE.title,
            message: ATTACHMENT_CONSENT_DISCLOSURE.message,
            detail: ATTACHMENT_CONSENT_DISCLOSURE.detail,
            buttons: [
                ATTACHMENT_CONSENT_DISCLOSURE.acceptLabel,
                ATTACHMENT_CONSENT_DISCLOSURE.cancelLabel
            ],
            defaultId: 1,
            cancelId: 1,
            noLink: true
        }
        const result = parent
            ? await dialog.showMessageBox(parent, options)
            : await dialog.showMessageBox(options)
        return result.response === 0
    } catch {
        // Lỗi hộp thoại = không đồng ý (fail closed).
        return false
    }
}

/** Cổng workspace F9 cho service (đọc với trần đủ lớn cho tệp đính kèm). */
function createWorkspacePort(): AttachmentWorkspacePort {
    return {
        getCurrent(): WorkspaceInfo | null {
            const current = getWorkspaceService().getCurrent()
            return current.ok ? current.data.workspace : null
        },
        readFile(token: string, relativePath: string): Promise<Result<FileContent>> {
            return getWorkspaceService().readFile(token, relativePath, {
                maxFullViewBytes: ATTACHMENT_LIMITS.maxSourceReadBytes,
                maxPreviewBytes: ATTACHMENT_LIMITS.maxSourceReadBytes
            })
        }
    }
}

/**
 * getAttachmentService
 *
 * Chức năng chính: trả singleton service tệp đính kèm; tạo store/consent/dialog khi gọi lần đầu.
 */
export function getAttachmentService(): AttachmentService {
    if (instance) return instance

    const userDataDir = app.getPath('userData')
    const logger = sharedLogger
    const store = createJsonFileStore({
        rootDir: resolveStorageRoot(userDataDir),
        logger
    })
    const status = createStorageStatusTracker()
    consent = createConsentService({ store, status, logger })
    const consentService = consent

    instance = createAttachmentService({
        workspace: createWorkspacePort(),
        consent: consentService,
        confirmConsent: confirmNativeConsent,
        credentials: getCredentialService(),
        logger
    })

    // Workspace đổi/đóng → mọi pending cũ mất hiệu lực (Renderer nhận workspace:changed và gỡ chip).
    unsubscribeWorkspace = getWorkspaceService().onChange(() => {
        const current = instance
        if (!current) return
        current.invalidateWorkspace()
    })

    // Xóa session → xóa snapshot để thử lại của session đó.
    unregisterDeleteHook = registerSessionDeleteHook((sessionId) => {
        instance?.clearSession(sessionId)
    })

    return instance
}

/**
 * initializeAttachments
 *
 * Chức năng chính: nạp bản ghi đồng ý đã lưu (F4 quarantine/validate) lúc khởi động.
 */
export async function initializeAttachments(): Promise<void> {
    getAttachmentService()
    await consent?.initialize()
}

/**
 * disposeAttachments
 *
 * Chức năng chính: dọn pending + snapshot, gỡ subscription/hook khi thoát app.
 */
export async function disposeAttachments(): Promise<void> {
    unsubscribeWorkspace?.()
    unsubscribeWorkspace = null
    unregisterDeleteHook?.()
    unregisterDeleteHook = null
    instance?.dispose()
}

/** Chỉ dùng trong test: bỏ singleton và gỡ wiring. */
export function resetAttachmentServiceForTests(): void {
    unsubscribeWorkspace?.()
    unsubscribeWorkspace = null
    unregisterDeleteHook?.()
    unregisterDeleteHook = null
    instance?.dispose()
    instance = null
    consent = null
}
