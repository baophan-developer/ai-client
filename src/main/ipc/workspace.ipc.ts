/**
 * IPC của workspace/explorer (F9).
 *
 * BẤT BIẾN:
 * - Mọi handler validate nguồn gửi + payload Zod (strict) trước khi chạm service.
 * - Không kênh nào nhận/trả đường dẫn tuyệt đối; đường dẫn tương đối được confinement kiểm tra lại.
 * - `workspace:select` mở hộp thoại native ở Main; Renderer không bao giờ gửi đường dẫn chọn.
 * - Sự kiện `workspace:changed` chỉ chứa `WorkspaceInfo` đã làm sạch hoặc `null`.
 * - Log không chứa đường dẫn, tên file hay nội dung file.
 */
import { BrowserWindow, ipcMain, type IpcMainInvokeEvent } from 'electron'
import type { Result } from '../../renderer/src/shared/types/result'
import type {
    CheckFilesData,
    FileContent,
    ListDirectoryData,
    RecentWorkspace,
    WorkspaceChangedEvent,
    WorkspaceCurrentData,
    WorkspaceInfo,
    WorkspaceOpenedData,
    WorkspaceRecentData,
    WorkspaceSelectData,
    WorkspaceStatus
} from '../../renderer/src/shared/types/workspace'
import { fail, ok } from '../../renderer/src/shared/utils/result'
import {
    checkFilesRequestSchema,
    getStatusRequestSchema,
    listDirectoryRequestSchema,
    readFileRequestSchema,
    workspaceChangedEventSchema,
    workspaceIdRequestSchema
} from '../../renderer/src/shared/validators/workspace.schema'
import { WORKSPACE_ERROR_MESSAGES } from '../../renderer/src/shared/constants/workspace.constants'
import {
    getWorkspaceService,
    showWorkspaceFolderDialog
} from '../services/workspace/workspace.provider'
import { validateRelativePath } from '../services/workspace/path-confinement'
import { assertTrustedSender } from './assert-trusted-sender'
import { IPC, type IpcChannel } from './channels'

/** Kiểm tra nguồn gửi không ném lỗi để handler trả `Result`. */
function isTrustedSender(event: IpcMainInvokeEvent): boolean {
    try {
        assertTrustedSender(event)
        return true
    } catch {
        return false
    }
}

/** Payload/sender sai. */
function invalidInput<T>(): Result<T> {
    return fail('INVALID_INPUT', WORKSPACE_ERROR_MESSAGES.INVALID_INPUT)
}

/** Map lỗi ngoài dự kiến thành `UNKNOWN`; log chỉ tên kênh + loại lỗi. */
function mapUnexpectedFailure(channel: IpcChannel, error: unknown): Result<never> {
    const kind = error instanceof Error ? error.name : typeof error
    console.error(`[workspace.ipc] ${channel} failed: ${kind}`)
    return fail('UNKNOWN', WORKSPACE_ERROR_MESSAGES.UNKNOWN)
}

/** Phát sự kiện workspace tới mọi cửa sổ còn sống, validate trước khi gửi. */
function broadcast(event: WorkspaceChangedEvent): void {
    const parsed = workspaceChangedEventSchema.safeParse(event)
    if (!parsed.success) {
        console.error(`[workspace.ipc] ${IPC.WORKSPACE_CHANGED} invalid payload`)
        return
    }

    for (const window of BrowserWindow.getAllWindows()) {
        if (window.isDestroyed()) continue
        try {
            window.webContents.send(IPC.WORKSPACE_CHANGED, parsed.data)
        } catch {
            // Cửa sổ vừa đóng giữa vòng lặp.
        }
    }
}

/** Lấy payload đã validate hoặc lỗi `INVALID_INPUT`. */
function parsePayload<T>(
    schema: { safeParse(input: unknown): { success: true; data: T } | { success: false } },
    payload: unknown
): Result<T> {
    const parsed = schema.safeParse(payload)
    if (!parsed.success) return invalidInput<T>()
    return ok(parsed.data)
}

/**
 * handleWorkspaceGetCurrent
 *
 * Chức năng chính: trả workspace hiện tại hoặc `null`.
 */
export async function handleWorkspaceGetCurrent(
    event: IpcMainInvokeEvent
): Promise<Result<WorkspaceCurrentData>> {
    if (!isTrustedSender(event)) return invalidInput()
    try {
        return getWorkspaceService().getCurrent()
    } catch (error: unknown) {
        return mapUnexpectedFailure(IPC.WORKSPACE_GET_CURRENT, error)
    }
}

/**
 * handleWorkspaceSelect
 *
 * Chức năng chính: mở hộp thoại native ở Main rồi mở thư mục được chọn (không nhận payload).
 */
export async function handleWorkspaceSelect(
    event: IpcMainInvokeEvent
): Promise<Result<WorkspaceSelectData>> {
    if (!isTrustedSender(event)) return invalidInput()

    try {
        const parent = BrowserWindow.fromWebContents(event.sender)
        const selected = await showWorkspaceFolderDialog(parent)
        if (!selected.ok) return selected
        if (selected.data.path === null) return ok({ cancelled: true })

        const opened = await getWorkspaceService().openPath(selected.data.path)
        if (!opened.ok) return opened
        return ok({ workspace: opened.data.workspace })
    } catch (error: unknown) {
        return mapUnexpectedFailure(IPC.WORKSPACE_SELECT, error)
    }
}

/**
 * handleWorkspaceOpenRecent
 *
 * Chức năng chính: mở workspace gần đây theo id.
 */
export async function handleWorkspaceOpenRecent(
    event: IpcMainInvokeEvent,
    payload: unknown
): Promise<Result<WorkspaceOpenedData>> {
    if (!isTrustedSender(event)) return invalidInput()
    const parsed = parsePayload(workspaceIdRequestSchema, payload)
    if (!parsed.ok) return parsed

    try {
        return await getWorkspaceService().openRecent(parsed.data.id)
    } catch (error: unknown) {
        return mapUnexpectedFailure(IPC.WORKSPACE_OPEN_RECENT, error)
    }
}

/**
 * handleWorkspaceClose
 *
 * Chức năng chính: đóng workspace hiện tại.
 */
export async function handleWorkspaceClose(
    event: IpcMainInvokeEvent
): Promise<Result<Record<string, never>>> {
    if (!isTrustedSender(event)) return invalidInput()
    try {
        return await getWorkspaceService().close()
    } catch (error: unknown) {
        return mapUnexpectedFailure(IPC.WORKSPACE_CLOSE, error)
    }
}

/**
 * handleWorkspaceListRecent
 *
 * Chức năng chính: trả workspace gần đây (không có đường dẫn tuyệt đối).
 */
export async function handleWorkspaceListRecent(
    event: IpcMainInvokeEvent
): Promise<Result<WorkspaceRecentData>> {
    if (!isTrustedSender(event)) return invalidInput()
    try {
        return await getWorkspaceService().listRecent()
    } catch (error: unknown) {
        return mapUnexpectedFailure(IPC.WORKSPACE_LIST_RECENT, error)
    }
}

/**
 * handleWorkspaceRemoveRecent
 *
 * Chức năng chính: xóa một workspace khỏi danh sách gần đây.
 */
export async function handleWorkspaceRemoveRecent(
    event: IpcMainInvokeEvent,
    payload: unknown
): Promise<Result<Record<string, never>>> {
    if (!isTrustedSender(event)) return invalidInput()
    const parsed = parsePayload(workspaceIdRequestSchema, payload)
    if (!parsed.ok) return parsed

    try {
        return await getWorkspaceService().removeRecent(parsed.data.id)
    } catch (error: unknown) {
        return mapUnexpectedFailure(IPC.WORKSPACE_REMOVE_RECENT, error)
    }
}

/**
 * handleWorkspaceListDirectory
 *
 * Chức năng chính: liệt kê một thư mục sau khi validate token + payload.
 */
export async function handleWorkspaceListDirectory(
    event: IpcMainInvokeEvent,
    payload: unknown
): Promise<Result<ListDirectoryData>> {
    if (!isTrustedSender(event)) return invalidInput()
    const parsed = parsePayload(listDirectoryRequestSchema, payload)
    if (!parsed.ok) return parsed
    if (!validateRelativePath(parsed.data.path).ok) {
        return fail('PATH_INVALID', WORKSPACE_ERROR_MESSAGES.PATH_INVALID)
    }

    try {
        return await getWorkspaceService().listDirectory(
            parsed.data.token,
            parsed.data.path,
            parsed.data.showHidden
        )
    } catch (error: unknown) {
        return mapUnexpectedFailure(IPC.WORKSPACE_LIST_DIRECTORY, error)
    }
}

/**
 * handleWorkspaceReadFile
 *
 * Chức năng chính: đọc một file sau khi validate token + payload.
 */
export async function handleWorkspaceReadFile(
    event: IpcMainInvokeEvent,
    payload: unknown
): Promise<Result<FileContent>> {
    if (!isTrustedSender(event)) return invalidInput()
    const parsed = parsePayload(readFileRequestSchema, payload)
    if (!parsed.ok) return parsed
    if (!validateRelativePath(parsed.data.path).ok) {
        return fail('PATH_INVALID', WORKSPACE_ERROR_MESSAGES.PATH_INVALID)
    }

    try {
        return await getWorkspaceService().readFile(parsed.data.token, parsed.data.path)
    } catch (error: unknown) {
        return mapUnexpectedFailure(IPC.WORKSPACE_READ_FILE, error)
    }
}

/**
 * handleWorkspaceCheckFiles
 *
 * Chức năng chính: kiểm tra các file đang mở (bounded), không đọc nội dung.
 */
export async function handleWorkspaceCheckFiles(
    event: IpcMainInvokeEvent,
    payload: unknown
): Promise<Result<CheckFilesData>> {
    if (!isTrustedSender(event)) return invalidInput()
    const parsed = parsePayload(checkFilesRequestSchema, payload)
    if (!parsed.ok) return parsed
    if (parsed.data.files.some((file) => !validateRelativePath(file.path).ok)) {
        return fail('PATH_INVALID', WORKSPACE_ERROR_MESSAGES.PATH_INVALID)
    }

    try {
        return await getWorkspaceService().checkFiles(parsed.data.token, parsed.data.files)
    } catch (error: unknown) {
        return mapUnexpectedFailure(IPC.WORKSPACE_CHECK_FILES, error)
    }
}

/**
 * handleWorkspaceGetStatus
 *
 * Chức năng chính: trả trạng thái branch + số file.
 */
export async function handleWorkspaceGetStatus(
    event: IpcMainInvokeEvent,
    payload: unknown
): Promise<Result<WorkspaceStatus>> {
    if (!isTrustedSender(event)) return invalidInput()
    const parsed = parsePayload(getStatusRequestSchema, payload)
    if (!parsed.ok) return parsed

    try {
        return await getWorkspaceService().getStatus(parsed.data.token)
    } catch (error: unknown) {
        return mapUnexpectedFailure(IPC.WORKSPACE_GET_STATUS, error)
    }
}

/**
 * registerWorkspaceIpc
 *
 * Chức năng chính: đăng ký đúng bộ kênh workspace và nối sự kiện thay đổi tới Renderer.
 */
export function registerWorkspaceIpc(): void {
    ipcMain.handle(IPC.WORKSPACE_GET_CURRENT, (event) => handleWorkspaceGetCurrent(event))
    ipcMain.handle(IPC.WORKSPACE_SELECT, (event) => handleWorkspaceSelect(event))
    ipcMain.handle(IPC.WORKSPACE_OPEN_RECENT, (event, payload: unknown) =>
        handleWorkspaceOpenRecent(event, payload)
    )
    ipcMain.handle(IPC.WORKSPACE_CLOSE, (event) => handleWorkspaceClose(event))
    ipcMain.handle(IPC.WORKSPACE_LIST_RECENT, (event) => handleWorkspaceListRecent(event))
    ipcMain.handle(IPC.WORKSPACE_REMOVE_RECENT, (event, payload: unknown) =>
        handleWorkspaceRemoveRecent(event, payload)
    )
    ipcMain.handle(IPC.WORKSPACE_LIST_DIRECTORY, (event, payload: unknown) =>
        handleWorkspaceListDirectory(event, payload)
    )
    ipcMain.handle(IPC.WORKSPACE_READ_FILE, (event, payload: unknown) =>
        handleWorkspaceReadFile(event, payload)
    )
    ipcMain.handle(IPC.WORKSPACE_CHECK_FILES, (event, payload: unknown) =>
        handleWorkspaceCheckFiles(event, payload)
    )
    ipcMain.handle(IPC.WORKSPACE_GET_STATUS, (event, payload: unknown) =>
        handleWorkspaceGetStatus(event, payload)
    )

    getWorkspaceService().onChange(broadcast)
}

export type { WorkspaceInfo, RecentWorkspace }
