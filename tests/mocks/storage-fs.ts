import path from 'node:path'
import type {
    StorageDirEntry,
    StorageFileHandle,
    StorageFileStat,
    StorageFs
} from '../../src/main/services/storage/storage.fs'

/** Lỗi hệ thống giả có `code`, giống lỗi thật của Node. */
function systemError(code: string): Error & { code: string } {
    return Object.assign(new Error(`fake fs error: ${code}`), { code })
}

/**
 * Adapter hệ thống file trong bộ nhớ dùng cho unit test tầng lưu trữ.
 *
 * Cho phép bơm lỗi chính xác theo từng bước (mở/ghi/fsync/rename) để test atomic write và retry mà
 * không cần chạm đĩa thật.
 *
 * @example
 * ```ts
 * const fs = new FakeStorageFs()
 * fs.renameFailures = 1
 * const store = createJsonFileStore({ rootDir, fs })
 * ```
 */
export class FakeStorageFs implements StorageFs {
    /** Nội dung các file (đường dẫn tuyệt đối đã chuẩn hóa). */
    readonly files = new Map<string, string>()

    /** Thời điểm sửa của từng file. */
    readonly mtimes = new Map<string, number>()

    /** Các thư mục đã tạo (đường dẫn tuyệt đối). */
    readonly directories = new Set<string>()

    /** Các lần ghi đã hoàn tất, theo thứ tự. */
    readonly writtenPaths: string[] = []

    /** Các lần rename, theo thứ tự. */
    readonly renameCalls: Array<{ from: string; to: string }> = []

    /** Số lần gọi `open`. */
    openCalls = 0

    /** Số lần `sync` thành công. */
    syncCalls = 0

    /** Số lần mở file đồng thời lớn nhất trên CÙNG một đường dẫn. */
    maxConcurrentPerPath = 0

    /** Số lần mở file đồng thời lớn nhất trên mọi đường dẫn. */
    maxConcurrentTotal = 0

    /** Mã lỗi cho lần `open` kế tiếp (sau đó tự xóa). */
    openFailure: string | null = null

    /** Mã lỗi cho lần `write` kế tiếp. */
    writeFailure: string | null = null

    /** Mã lỗi cho lần `sync` kế tiếp. */
    syncFailure: string | null = null

    /** Hàng đợi mã lỗi cho các lần `rename` liên tiếp; `undefined` = thành công. */
    renameFailures: Array<string | undefined> = []

    /** Mã lỗi cho mọi lần `mkdir` (dùng để giả lập thiếu quyền). */
    mkdirFailure: string | null = null

    private readonly activeByPath = new Map<string, number>()
    private activeTotal = 0

    /** Thêm một file có sẵn (dùng để dựng trạng thái "lần chạy trước"). */
    seedFile(filePath: string, content: string, mtimeMs = 0): void {
        const normalized = path.resolve(filePath)
        this.files.set(normalized, content)
        this.mtimes.set(normalized, mtimeMs)
    }

    /** Xóa toàn bộ trạng thái (giữ nguyên hook lỗi đã cấu hình). */
    reset(): void {
        this.files.clear()
        this.mtimes.clear()
        this.directories.clear()
        this.writtenPaths.length = 0
        this.renameCalls.length = 0
        this.openCalls = 0
        this.syncCalls = 0
        this.maxConcurrentPerPath = 0
        this.maxConcurrentTotal = 0
        this.openFailure = null
        this.writeFailure = null
        this.syncFailure = null
        this.renameFailures = []
        this.mkdirFailure = null
    }

    /** Đọc trực tiếp nội dung một file (dùng trong assert). */
    contentOf(filePath: string): string | undefined {
        return this.files.get(path.resolve(filePath))
    }

    /** Mọi đường dẫn đang có, đã sắp xếp để assert ổn định. */
    paths(): string[] {
        return Array.from(this.files.keys()).sort()
    }

    async mkdir(dirPath: string): Promise<void> {
        if (this.mkdirFailure) throw systemError(this.mkdirFailure)

        const normalized = path.resolve(dirPath)
        let current = normalized

        // Tạo cả thư mục cha để `readdir` hoạt động như fs thật.
        for (;;) {
            this.directories.add(current)
            const parent = path.dirname(current)
            if (parent === current) break
            current = parent
        }
    }

    async open(filePath: string): Promise<StorageFileHandle> {
        if (this.openFailure) {
            const code = this.openFailure
            this.openFailure = null
            throw systemError(code)
        }

        const normalized = path.resolve(filePath)
        this.openCalls += 1
        this.enterPath(normalized)

        let buffer = ''

        return {
            write: async (data: string) => {
                if (this.writeFailure) {
                    const code = this.writeFailure
                    this.writeFailure = null
                    throw systemError(code)
                }
                buffer += data
            },
            sync: async () => {
                if (this.syncFailure) {
                    const code = this.syncFailure
                    this.syncFailure = null
                    throw systemError(code)
                }
                this.syncCalls += 1
            },
            close: async () => {
                this.leavePath(normalized)
                // Ghi vào map khi đóng handle, giống việc dữ liệu chỉ tồn tại trên đĩa sau khi ghi.
                if (buffer.length > 0) {
                    this.files.set(normalized, buffer)
                    this.mtimes.set(normalized, Date.now())
                    this.writtenPaths.push(normalized)
                }
            }
        }
    }

    async readFile(filePath: string): Promise<string> {
        const normalized = path.resolve(filePath)
        const content = this.files.get(normalized)
        if (content === undefined) throw systemError('ENOENT')
        return content
    }

    async rename(fromPath: string, toPath: string): Promise<void> {
        const from = path.resolve(fromPath)
        const to = path.resolve(toPath)

        this.renameCalls.push({ from, to })

        const failure = this.renameFailures.shift()
        if (failure !== undefined) throw systemError(failure)

        const content = this.files.get(from)
        if (content === undefined) throw systemError('ENOENT')

        const mtime = this.mtimes.get(from) ?? Date.now()
        this.files.delete(from)
        this.mtimes.delete(from)
        this.files.set(to, content)
        this.mtimes.set(to, mtime)
    }

    async remove(filePath: string): Promise<void> {
        const normalized = path.resolve(filePath)
        this.files.delete(normalized)
        this.mtimes.delete(normalized)
    }

    async readdir(dirPath: string): Promise<StorageDirEntry[]> {
        const normalized = path.resolve(dirPath)

        if (!this.directories.has(normalized) && !this.hasChild(normalized)) {
            if (this.files.size === 0) return []
        }

        const children = new Map<string, boolean>()

        for (const childPath of [...this.files.keys(), ...this.directories]) {
            if (path.dirname(childPath) !== normalized) continue
            const name = path.basename(childPath)
            children.set(name, this.files.has(childPath))
        }

        return Array.from(children.entries())
            .map(([name, isFile]) => ({ name, isFile }))
            .sort((left, right) => left.name.localeCompare(right.name))
    }

    async stat(filePath: string): Promise<StorageFileStat | null> {
        const normalized = path.resolve(filePath)
        const content = this.files.get(normalized)
        if (content === undefined) return null

        return { mtimeMs: this.mtimes.get(normalized) ?? 0, size: Buffer.byteLength(content) }
    }

    private hasChild(dirPath: string): boolean {
        for (const childPath of this.files.keys()) {
            if (path.dirname(childPath) === dirPath) return true
        }
        return false
    }

    private enterPath(filePath: string): void {
        const current = (this.activeByPath.get(filePath) ?? 0) + 1
        this.activeByPath.set(filePath, current)
        this.maxConcurrentPerPath = Math.max(this.maxConcurrentPerPath, current)

        this.activeTotal += 1
        this.maxConcurrentTotal = Math.max(this.maxConcurrentTotal, this.activeTotal)
    }

    private leavePath(filePath: string): void {
        const current = (this.activeByPath.get(filePath) ?? 1) - 1
        this.activeByPath.set(filePath, Math.max(0, current))
        this.activeTotal = Math.max(0, this.activeTotal - 1)
    }
}
