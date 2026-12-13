import { promises as fsPromises } from 'node:fs'
import type { FileHandle } from 'node:fs/promises'

/**
 * Cổng hệ thống file mà tầng lưu trữ phụ thuộc vào.
 *
 * Tách khỏi `node:fs` để test có thể inject adapter giả (mô phỏng EPERM/EBUSY/ENOSPC, crash giữa
 * lúc ghi...). Mọi method đều "mỏng": ném lỗi gốc của Node, tầng trên tự chuẩn hóa.
 */

/** Một handle file đã mở để ghi atomic (cần `sync` để dữ liệu thực sự xuống đĩa). */
export interface StorageFileHandle {
    /** Ghi toàn bộ nội dung UTF-8. */
    write(data: string): Promise<void>
    /** Ép dữ liệu xuống thiết bị lưu trữ (`fsync`). */
    sync(): Promise<void>
    /** Đóng handle; luôn được gọi trong `finally`. */
    close(): Promise<void>
}

/** Một entry khi đọc thư mục. */
export interface StorageDirEntry {
    /** Tên file/thư mục con. */
    name: string
    /** Có phải file thường (không phải thư mục) hay không. */
    isFile: boolean
}

/** Thông tin tối thiểu của một file. */
export interface StorageFileStat {
    /** Thời điểm sửa lần cuối (ms kể từ epoch). */
    mtimeMs: number
    /** Kích thước file (byte). */
    size: number
}

/** Cổng hệ thống file của tầng lưu trữ. */
export interface StorageFs {
    /** Tạo thư mục (đệ quy), bỏ qua nếu đã tồn tại. */
    mkdir(dirPath: string, mode: number): Promise<void>
    /** Mở file để ghi (tạo mới/ghi đè) với quyền owner-only. */
    open(filePath: string, mode: number): Promise<StorageFileHandle>
    /** Đọc toàn bộ file UTF-8; ném lỗi (kể cả ENOENT) khi không đọc được. */
    readFile(filePath: string): Promise<string>
    /** Đổi tên (atomic trên cùng ổ đĩa). */
    rename(fromPath: string, toPath: string): Promise<void>
    /** Xóa file nếu tồn tại (không ném lỗi khi thiếu). */
    remove(filePath: string): Promise<void>
    /** Đọc danh sách entry; trả `[]` khi thư mục không tồn tại. */
    readdir(dirPath: string): Promise<StorageDirEntry[]>
    /** Thông tin file; trả `null` khi file không tồn tại. */
    stat(filePath: string): Promise<StorageFileStat | null>
}

/** Adapter thật dùng `node:fs/promises`. */
export const nodeStorageFs: StorageFs = {
    async mkdir(dirPath: string, mode: number): Promise<void> {
        await fsPromises.mkdir(dirPath, { recursive: true, mode })
    },

    async open(filePath: string, mode: number): Promise<StorageFileHandle> {
        const handle: FileHandle = await fsPromises.open(filePath, 'w', mode)
        return {
            write: async (data: string) => {
                await handle.writeFile(data, 'utf8')
            },
            sync: async () => {
                await handle.sync()
            },
            close: async () => {
                await handle.close()
            }
        }
    },

    async readFile(filePath: string): Promise<string> {
        return fsPromises.readFile(filePath, 'utf8')
    },

    async rename(fromPath: string, toPath: string): Promise<void> {
        await fsPromises.rename(fromPath, toPath)
    },

    async remove(filePath: string): Promise<void> {
        await fsPromises.rm(filePath, { force: true })
    },

    async readdir(dirPath: string): Promise<StorageDirEntry[]> {
        try {
            const entries = await fsPromises.readdir(dirPath, { withFileTypes: true })
            return entries.map((entry) => ({ name: entry.name, isFile: entry.isFile() }))
        } catch (error: unknown) {
            if ((error as { code?: string }).code === 'ENOENT') return []
            throw error
        }
    },

    async stat(filePath: string): Promise<StorageFileStat | null> {
        try {
            const info = await fsPromises.stat(filePath)
            return { mtimeMs: info.mtimeMs, size: info.size }
        } catch (error: unknown) {
            if ((error as { code?: string }).code === 'ENOENT') return null
            throw error
        }
    }
}
