import { promises as fsPromises } from 'node:fs'
import type { FileHandle } from 'node:fs/promises'

/**
 * Cổng hệ thống file của workspace (F9).
 *
 * Tách khỏi `node:fs` để test confinement có thể chèn lỗi/đổi mục tiêu giữa kiểm tra và mở.
 * Mọi method trả metadata đã đủ cho quyết định an toàn; lỗi gốc của Node được tầng trên chuẩn hóa.
 */

/** Thông tin file/thư mục cần cho confinement và phân loại. */
export interface WorkspaceFsStat {
    size: number
    mtimeMs: number
    isFile: boolean
    isDirectory: boolean
    isSymbolicLink: boolean
    dev: number
    ino: number
}

/** Một entry thô từ `readdir`. */
export interface WorkspaceDirEntry {
    name: string
    isFile: boolean
    isDirectory: boolean
    isSymbolicLink: boolean
}

/** Handle file chỉ mở để đọc. */
export interface WorkspaceReadHandle {
    /** Đọc tối đa `length` byte từ `position`; trả số byte đã đọc. */
    read(
        buffer: Buffer,
        offset: number,
        length: number,
        position: number
    ): Promise<{ bytesRead: number }>
    /** Metadata của chính handle đang mở (dùng để phát hiện TOCTOU). */
    stat(): Promise<WorkspaceFsStat>
    /** Đóng handle; luôn được gọi trong `finally`. */
    close(): Promise<void>
}

/** Cổng hệ thống file của workspace. */
export interface WorkspaceFs {
    /** Đường dẫn thật sau khi giải quyết symlink/junction. */
    realpath(path: string): Promise<string>
    /** Metadata không đi theo liên kết. */
    lstat(path: string): Promise<WorkspaceFsStat>
    /** Metadata đi theo liên kết. */
    stat(path: string): Promise<WorkspaceFsStat>
    /** Danh sách entry (không đệ quy). */
    readdir(path: string): Promise<WorkspaceDirEntry[]>
    /** Mở file ở chế độ CHỈ ĐỌC. */
    openRead(path: string): Promise<WorkspaceReadHandle>
}

/** Chuyển `Stats` của Node sang kiểu nội bộ. */
function toFsStat(info: {
    size: number
    mtimeMs: number
    isFile(): boolean
    isDirectory(): boolean
    isSymbolicLink(): boolean
    dev: number
    ino: number
}): WorkspaceFsStat {
    return {
        size: info.size,
        mtimeMs: info.mtimeMs,
        isFile: info.isFile(),
        isDirectory: info.isDirectory(),
        isSymbolicLink: info.isSymbolicLink(),
        dev: info.dev,
        ino: info.ino
    }
}

/** Adapter thật dùng `node:fs/promises`; không bao giờ mở file để ghi. */
export const nodeWorkspaceFs: WorkspaceFs = {
    async realpath(filePath: string): Promise<string> {
        return fsPromises.realpath(filePath)
    },

    async lstat(filePath: string): Promise<WorkspaceFsStat> {
        return toFsStat(await fsPromises.lstat(filePath))
    },

    async stat(filePath: string): Promise<WorkspaceFsStat> {
        return toFsStat(await fsPromises.stat(filePath))
    },

    async readdir(dirPath: string): Promise<WorkspaceDirEntry[]> {
        const entries = await fsPromises.readdir(dirPath, { withFileTypes: true })
        return entries.map((entry) => ({
            name: entry.name,
            isFile: entry.isFile(),
            isDirectory: entry.isDirectory(),
            isSymbolicLink: entry.isSymbolicLink()
        }))
    },

    async openRead(filePath: string): Promise<WorkspaceReadHandle> {
        const handle: FileHandle = await fsPromises.open(filePath, 'r')
        return {
            read: async (buffer, offset, length, position) => {
                const result = await handle.read(buffer, offset, length, position)
                return { bytesRead: result.bytesRead }
            },
            stat: async () => toFsStat(await handle.stat()),
            close: async () => {
                await handle.close()
            }
        }
    }
}
