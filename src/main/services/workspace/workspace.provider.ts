import { app, BrowserWindow, dialog } from 'electron'
import type { Result } from '../../../renderer/src/shared/types/result'
import type { WorkspaceSelectData } from '../../../renderer/src/shared/types/workspace'
import { fail, ok } from '../../../renderer/src/shared/utils/result'
import { WORKSPACE_ERROR_MESSAGES } from '../../../renderer/src/shared/constants/workspace.constants'
import { logger as sharedLogger } from '../logger/logger.service'
import { createWorkspaceService, type WorkspaceService } from './workspace.service'
import { WORKSPACE_DIALOG_TITLE } from './workspace.constants'

/**
 * Lắp ráp dịch vụ workspace cho Main (F9).
 *
 * `createWorkspaceService` không import Electron nên test được; file này là nơi duy nhất cung cấp
 * `app.getPath('userData'/'home')` và hộp thoại chọn thư mục gốc.
 */

let service: WorkspaceService | null = null

/**
 * getWorkspaceService
 *
 * Chức năng chính: trả singleton dịch vụ workspace (tạo muộn sau khi app sẵn sàng).
 */
export function getWorkspaceService(): WorkspaceService {
    if (!service) {
        service = createWorkspaceService({
            userDataDir: app.getPath('userData'),
            homeDir: app.getPath('home'),
            logger: sharedLogger
        })
    }
    return service
}

/**
 * initializeWorkspace
 *
 * Chức năng chính: khôi phục workspace cuối trước khi Renderer hỏi (D11).
 */
export async function initializeWorkspace(): Promise<void> {
    await getWorkspaceService().initialize()
}

/**
 * showWorkspaceFolderDialog
 *
 * Chức năng chính: mở hộp thoại thư mục native gắn với cửa sổ đang mở. Không bao giờ trả đường dẫn
 * ra Renderer; đường dẫn chỉ được dùng nội bộ Main.
 */
export async function showWorkspaceFolderDialog(
    parent: BrowserWindow | null
): Promise<Result<{ path: string | null }>> {
    try {
        const options: Electron.OpenDialogOptions = {
            properties: ['openDirectory'],
            title: WORKSPACE_DIALOG_TITLE
        }
        const result = parent
            ? await dialog.showOpenDialog(parent, options)
            : await dialog.showOpenDialog(options)

        if (result.canceled || result.filePaths.length === 0) return ok({ path: null })
        return ok({ path: result.filePaths[0] ?? null })
    } catch (error: unknown) {
        sharedLogger.warn('workspace', 'dialog_failed', {
            code: error instanceof Error ? error.name : typeof error
        })
        return fail('UNKNOWN', WORKSPACE_ERROR_MESSAGES.UNKNOWN)
    }
}

/**
 * selectWorkspaceWithDialog
 *
 * Chức năng chính: dùng cho menu File — mở hộp thoại, validate và mở workspace ngay trong Main.
 */
export async function selectWorkspaceWithDialog(
    parent?: BrowserWindow | null
): Promise<Result<WorkspaceSelectData>> {
    const focused = parent ?? BrowserWindow.getFocusedWindow()
    const selected = await showWorkspaceFolderDialog(focused)
    if (!selected.ok) return selected
    if (selected.data.path === null) return ok({ cancelled: true })

    const opened = await getWorkspaceService().openPath(selected.data.path)
    if (!opened.ok) return opened
    return ok({ workspace: opened.data.workspace })
}

/**
 * disposeWorkspace
 *
 * Chức năng chính: dừng walk trạng thái và gỡ listener khi thoát app.
 */
export async function disposeWorkspace(): Promise<void> {
    if (!service) return
    await service.dispose()
}

/**
 * resetWorkspaceServiceForTests
 *
 * Chức năng chính: bỏ singleton để test tạo service với thư mục tạm.
 */
export function resetWorkspaceServiceForTests(): void {
    service = null
}
