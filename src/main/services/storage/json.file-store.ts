import { randomUUID } from 'node:crypto'
import path from 'node:path'
import {
    STORAGE_DIR_MODE,
    STORAGE_FILE_MODE,
    STORAGE_LIMITS
} from '../../../renderer/src/shared/constants/storage.constants'
import { createLogger, type Logger } from '../logger/logger.service'
import {
    classifyStorageFailure,
    isNotFoundError,
    isRetriableRenameError,
    type StorageFailureReason
} from './storage.errors'
import { nodeStorageFs, type StorageFs } from './storage.fs'
import { isTempFileName, resolveStoragePath } from './storage.paths'
import { QUARANTINE_DIR_KEY, SESSIONS_DIR_KEY, TEMP_FILE_INFIX } from './storage.constants'

/**
 * Kho file JSON nguyên tử cho dữ liệu F4.
 *
 * Bảo đảm:
 * - **Ghi atomic**: ghi ra file tạm cùng thư mục, `fsync`, rồi `rename` đè file thật. Người đọc
 *   không bao giờ thấy file ghi dở; lỗi giữa chừng chỉ để lại file tạm và file thật nguyên vẹn.
 * - **Thử lại rename**: Windows có thể trả EPERM/EBUSY thoáng qua (antivirus/indexer) nên rename
 *   được thử lại có giới hạn (số lần và delay ở `STORAGE_LIMITS`).
 * - **Hàng đợi theo file**: hai lần ghi cùng một file không bao giờ chạy song song; lần ghi sau
 *   gộp (coalesce) lần ghi đang chờ, nhưng trạng thái cuối cùng trên đĩa LUÔN là lần gửi cuối.
 * - **Đọc phòng thủ**: có trần kích thước trước khi parse, bỏ BOM, JSON hỏng được báo là
 *   `PARSE_FAILED` (tầng trên cách ly file) chứ không làm app crash.
 * - **Dọn file tạm**: chỉ xóa file khớp mẫu temp của app và cũ hơn thời điểm khởi động.
 */

/** Kết quả đọc một file JSON. */
export type ReadJsonOutcome =
    | { status: 'missing' }
    | { status: 'ok'; value: unknown; bytes: number }
    | {
          status: 'failed'
          reason: 'READ_FAILED' | 'TOO_LARGE' | 'PARSE_FAILED' | 'EMPTY'
      }

/** Kết quả đọc text thô. */
export type ReadTextOutcome =
    | { status: 'missing' }
    | { status: 'ok'; text: string; bytes: number }
    | { status: 'failed'; reason: 'READ_FAILED' | 'TOO_LARGE' }

/** Kết quả một lần ghi. */
export type WriteOutcome = { ok: true } | { ok: false; reason: StorageFailureReason }

/** Giới hạn kích thước dùng khi đọc/ghi; mặc định lấy từ `STORAGE_LIMITS`. */
export interface FileSizeLimits {
    /** Trần mặc định cho `readJson`/`writeJson` (byte UTF-8). */
    maxFileBytes: number
}

/** Tùy chọn khởi tạo kho file. */
export interface JsonFileStoreOptions {
    /** Thư mục dữ liệu tuyệt đối (`<userData>/data`). */
    rootDir: string
    /** Cổng hệ thống file; mặc định `nodeStorageFs`. */
    fs?: StorageFs
    /** Sinh id ngẫu nhiên cho file tạm (inject để test). */
    createId?: () => string
    /** Đồng hồ (ms); inject để test. */
    now?: () => number
    /** Hàm chờ giữa các lần thử rename; inject để test không phải chờ thật. */
    delay?: (ms: number) => Promise<void>
    /** Logger; mặc định logger dùng chung. */
    logger?: Logger
    /** Trần kích thước mặc định; có thể ghi đè khi đọc/ghi từng file. */
    limits?: Partial<FileSizeLimits>
    /** Gọi khi một lần ghi thất bại (đã chuẩn hóa lý do) kèm khóa tương đối của file. */
    onWriteFailure?: (reason: StorageFailureReason, key: string) => void
    /** Gọi khi một file ghi thành công (kèm khóa tương đối). */
    onWriteSuccess?: (key: string) => void
    /** Thời điểm khởi động dùng cho việc dọn file tạm cũ hơn; mặc định lúc tạo store. */
    startedAt?: number
}

/** Hợp đồng của kho file JSON. */
export interface JsonFileStore {
    /** Thư mục dữ liệu tuyệt đối. */
    readonly rootDir: string
    /** Đổi khóa tương đối thành đường dẫn tuyệt đối (có kiểm tra nằm trong thư mục dữ liệu). */
    resolveKey(key: string): string
    /** Đọc và parse JSON; có trần kích thước. */
    readJson(key: string, maxBytes?: number): Promise<ReadJsonOutcome>
    /** Ghi JSON atomic (ghi tạm → fsync → rename). */
    writeJson(key: string, value: unknown, maxBytes?: number): Promise<WriteOutcome>
    /** Đọc text thô (dùng để sao lưu nguyên trạng trước migrate). */
    readText(key: string, maxBytes?: number): Promise<ReadTextOutcome>
    /** Ghi text thô atomic. */
    writeText(key: string, text: string, maxBytes?: number): Promise<WriteOutcome>
    /** Xóa file (không lỗi khi thiếu). */
    removeFile(key: string): Promise<void>
    /** Đổi tên file (dùng để chuyển vào quarantine); trả `false` khi thất bại. */
    moveFile(fromKey: string, toKey: string): Promise<boolean>
    /** Sao chép file (raw text) sang khóa khác; trả `false` khi thất bại. */
    copyFile(fromKey: string, toKey: string): Promise<boolean>
    /** Tạo thư mục. */
    ensureDir(dirKey: string): Promise<void>
    /** Tên các file trong một thư mục (không gồm file tạm). */
    listFileNames(dirKey: string): Promise<string[]>
    /** Thông tin file; `null` khi không tồn tại. */
    statFile(key: string): Promise<{ mtimeMs: number; size: number } | null>
    /** Dọn file tạm còn sót từ lần chạy trước; trả số file đã xóa. */
    cleanupStaleTempFiles(): Promise<number>
    /** Chờ mọi lần ghi đang chạy/đang chờ hoàn tất. */
    flush(): Promise<void>
}

/** Chờ mặc định giữa các lần thử rename. */
function defaultDelay(ms: number): Promise<void> {
    return new Promise<void>((resolve) => {
        const timer = setTimeout(resolve, ms)
        const candidate = timer as unknown as { unref?: () => void }
        if (typeof candidate.unref === 'function') candidate.unref()
    })
}

/** Bỏ BOM và khoảng trắng đầu/cuối trước khi parse. */
function normalizeJsonText(text: string): string {
    return text.replace(/^\uFEFF/, '').trim()
}

/** Một lô ghi đang chờ cho một file. */
interface PendingBatch {
    text: string
    waiters: Array<(outcome: WriteOutcome) => void>
}

/** Hàng đợi ghi của một file. */
interface FileQueue {
    batch: PendingBatch | null
    running: boolean
}

/** Parse JSON thủ công để phân biệt rỗng/hỏng. */
function parseJsonText(text: string, bytes: number): ReadJsonOutcome {
    const normalized = normalizeJsonText(text)
    if (normalized.length === 0) return { status: 'failed', reason: 'EMPTY' }

    try {
        return { status: 'ok', value: JSON.parse(normalized), bytes }
    } catch {
        return { status: 'failed', reason: 'PARSE_FAILED' }
    }
}

/**
 * createJsonFileStore
 *
 * Chức năng chính: tạo kho file JSON với các bảo đảm atomic/serialize/retry ở trên.
 *
 * @param options Thư mục gốc, adapter fs, đồng hồ, logger và hook theo dõi sức khỏe ghi.
 * @returns Kho file dùng cho recovery/repository/preferences.
 *
 * @example
 * ```ts
 * const store = createJsonFileStore({ rootDir: resolveStorageRoot(app.getPath('userData')) })
 * await store.writeJson('preferences.json', { schemaVersion: 1, ... })
 * ```
 */
export function createJsonFileStore(options: JsonFileStoreOptions): JsonFileStore {
    const {
        rootDir,
        fs = nodeStorageFs,
        createId = randomUUID,
        now = Date.now,
        delay = defaultDelay,
        logger = createLogger(),
        limits,
        onWriteFailure,
        onWriteSuccess
    } = options

    const defaultMaxBytes = limits?.maxFileBytes ?? STORAGE_LIMITS.maxFileBytes
    const startedAt = options.startedAt ?? now()

    const queues = new Map<string, FileQueue>()
    const activeDrains = new Set<Promise<void>>()

    function resolveKey(key: string): string {
        // `resolveStoragePath` đã kiểm tra khóa nằm trong thư mục dữ liệu.
        return resolveStoragePath(rootDir, key)
    }

    /** Khóa của thư mục; `''` là chính thư mục dữ liệu (không phải file nên không qua `resolveKey`). */
    function resolveDirKey(dirKey: string): string {
        return dirKey === '' ? rootDir : resolveStoragePath(rootDir, dirKey)
    }

    function reportFailure(reason: StorageFailureReason, key: string): void {
        logger.warn('storage', 'write_failed', { code: reason })
        onWriteFailure?.(reason, key)
    }

    /** Ghi atomic một file: tạm → fsync → rename (có thử lại). */
    async function writeAtomic(
        targetPath: string,
        text: string,
        key: string
    ): Promise<WriteOutcome> {
        const directory = path.dirname(targetPath)
        const temporaryPath = `${targetPath}${TEMP_FILE_INFIX}${createId()}`

        try {
            await fs.mkdir(directory, STORAGE_DIR_MODE)
        } catch (error: unknown) {
            const reason = classifyStorageFailure(error)
            reportFailure(reason, key)
            return { ok: false, reason }
        }

        let written = false
        let failure: unknown = null
        let handle: Awaited<ReturnType<StorageFs['open']>> | null = null

        try {
            handle = await fs.open(temporaryPath, STORAGE_FILE_MODE)
            await handle.write(text)
            await handle.sync()
            written = true
        } catch (error: unknown) {
            failure = error
        } finally {
            if (handle) {
                try {
                    await handle.close()
                } catch {
                    // Đóng handle lỗi không làm thay đổi kết quả ghi.
                }
            }
        }

        if (failure !== null || !written) {
            // Chỉ dọn file tạm SAU khi đã đóng handle (trên Windows không xóa được file đang mở).
            const reason = failure === null ? 'UNKNOWN' : classifyStorageFailure(failure)
            await removeQuietly(fs, temporaryPath)
            reportFailure(reason, key)
            return { ok: false, reason }
        }

        let attempt = 0
        for (;;) {
            try {
                await fs.rename(temporaryPath, targetPath)
                onWriteSuccess?.(key)
                return { ok: true }
            } catch (error: unknown) {
                if (isRetriableRenameError(error) && attempt < STORAGE_LIMITS.renameMaxRetries) {
                    attempt += 1
                    await delay(STORAGE_LIMITS.renameRetryDelayMs * attempt)
                    continue
                }

                const reason = classifyStorageFailure(error)
                await removeQuietly(fs, temporaryPath)
                reportFailure(reason, key)
                return { ok: false, reason }
            }
        }
    }

    /** Lấy/khởi tạo hàng đợi của một đường dẫn đích. */
    function queueFor(targetPath: string): FileQueue {
        const existing = queues.get(targetPath)
        if (existing) return existing

        const created: FileQueue = { batch: null, running: false }
        queues.set(targetPath, created)
        return created
    }

    /** Gửi một lần ghi vào hàng đợi của file; coalesce với lần đang chờ. */
    function enqueueWrite(targetPath: string, text: string, key: string): Promise<WriteOutcome> {
        const queue = queueFor(targetPath)

        return new Promise<WriteOutcome>((resolve) => {
            if (queue.batch) {
                // Lần ghi mới thay thế nội dung đang chờ; người chờ lần trước nhận kết quả chung.
                queue.batch.text = text
                queue.batch.waiters.push(resolve)
            } else {
                queue.batch = { text, waiters: [resolve] }
            }

            if (queue.running) return

            startDrain(targetPath, queue, key)
        })
    }

    /**
     * Chạy bộ bơm của một file.
     *
     * Nếu một lần ghi mới đến đúng lúc bộ bơm vừa cạn hàng đợi, hàm tự khởi động lại thay vì bỏ
     * rơi lần ghi đó (trường hợp này xảy ra khi người chờ được đánh thức trước callback `finally`).
     */
    function startDrain(targetPath: string, queue: FileQueue, key: string): void {
        queue.running = true

        const drain = (async () => {
            try {
                await drainQueue(targetPath, queue, key)
            } finally {
                if (queue.batch) {
                    startDrain(targetPath, queue, key)
                } else {
                    queue.running = false
                    queues.delete(targetPath)
                }
            }
        })()

        activeDrains.add(drain)
        const untrack = (): void => {
            activeDrains.delete(drain)
        }
        void drain.then(untrack, untrack)
    }

    /** Bơm lần lượt các lô đang chờ của một file, cho phép gộp trong cùng một lượt. */
    async function drainQueue(targetPath: string, queue: FileQueue, key: string): Promise<void> {
        while (queue.batch) {
            // Nhường một microtask để các lần gửi cùng tick gộp vào cùng một lô.
            await Promise.resolve()

            const batch = queue.batch
            queue.batch = null
            if (!batch) break

            const outcome = await writeAtomic(targetPath, batch.text, key)
            for (const waiter of batch.waiters) waiter(outcome)
        }
    }

    async function readText(key: string, maxBytes = defaultMaxBytes): Promise<ReadTextOutcome> {
        const targetPath = resolveKey(key)

        let size: number
        try {
            const info = await fs.stat(targetPath)
            if (!info) return { status: 'missing' }
            size = info.size
        } catch (error: unknown) {
            if (isNotFoundError(error)) return { status: 'missing' }
            return { status: 'failed', reason: 'READ_FAILED' }
        }

        if (size > maxBytes) return { status: 'failed', reason: 'TOO_LARGE' }

        try {
            const text = await fs.readFile(targetPath)
            return { status: 'ok', text, bytes: Buffer.byteLength(text, 'utf8') }
        } catch (error: unknown) {
            if (isNotFoundError(error)) return { status: 'missing' }
            return { status: 'failed', reason: 'READ_FAILED' }
        }
    }

    async function writeText(
        key: string,
        text: string,
        maxBytes = defaultMaxBytes
    ): Promise<WriteOutcome> {
        const byteLength = Buffer.byteLength(text, 'utf8')
        if (byteLength > maxBytes) {
            logger.warn('storage', 'write_rejected_too_large', { bytes: byteLength })
            return { ok: false, reason: 'PAYLOAD_TOO_LARGE' }
        }

        return enqueueWrite(resolveKey(key), text, key)
    }

    async function readJson(key: string, maxBytes = defaultMaxBytes): Promise<ReadJsonOutcome> {
        const textOutcome = await readText(key, maxBytes)
        if (textOutcome.status !== 'ok') {
            return textOutcome.status === 'missing'
                ? { status: 'missing' }
                : { status: 'failed', reason: textOutcome.reason }
        }

        return parseJsonText(textOutcome.text, textOutcome.bytes)
    }

    async function writeJson(
        key: string,
        value: unknown,
        maxBytes = defaultMaxBytes
    ): Promise<WriteOutcome> {
        let text: string | undefined
        try {
            text = JSON.stringify(value, null, 2)
        } catch {
            return { ok: false, reason: 'UNKNOWN' }
        }

        if (typeof text !== 'string') return { ok: false, reason: 'UNKNOWN' }
        return writeText(key, text, maxBytes)
    }

    async function removeFile(key: string): Promise<void> {
        await removeQuietly(fs, resolveKey(key))
    }

    async function moveFile(fromKey: string, toKey: string): Promise<boolean> {
        const fromPath = resolveKey(fromKey)
        const toPath = resolveKey(toKey)

        try {
            await fs.mkdir(path.dirname(toPath), STORAGE_DIR_MODE)
            await fs.rename(fromPath, toPath)
            return true
        } catch (error: unknown) {
            logger.warn('storage', 'move_failed', { code: classifyStorageFailure(error) })
            return false
        }
    }

    async function copyFile(fromKey: string, toKey: string): Promise<boolean> {
        const source = await readText(fromKey)
        if (source.status !== 'ok') return false

        const outcome = await writeText(toKey, source.text)
        return outcome.ok
    }

    async function ensureDir(dirKey: string): Promise<void> {
        await fs.mkdir(resolveDirKey(dirKey), STORAGE_DIR_MODE)
    }

    async function listFileNames(dirKey: string): Promise<string[]> {
        const entries = await fs.readdir(resolveDirKey(dirKey))
        return entries
            .filter((entry) => entry.isFile && !isTempFileName(entry.name))
            .map((entry) => entry.name)
    }

    async function statFile(key: string): Promise<{ mtimeMs: number; size: number } | null> {
        return fs.stat(resolveKey(key))
    }

    async function cleanupStaleTempFiles(): Promise<number> {
        let removed = 0

        for (const dirKey of ['', SESSIONS_DIR_KEY, QUARANTINE_DIR_KEY]) {
            let entries: Awaited<ReturnType<StorageFs['readdir']>>
            try {
                entries = await fs.readdir(resolveDirKey(dirKey))
            } catch {
                continue
            }

            for (const entry of entries) {
                if (!entry.isFile || !isTempFileName(entry.name)) continue

                const entryPath =
                    dirKey === ''
                        ? path.join(rootDir, entry.name)
                        : resolveKey(`${dirKey}/${entry.name}`)
                try {
                    const info = await fs.stat(entryPath)
                    if (!info || info.mtimeMs >= startedAt) continue
                    await removeQuietly(fs, entryPath)
                    removed += 1
                } catch {
                    // Không dọn được file tạm không phải lỗi của app.
                }
            }
        }

        if (removed > 0) logger.info('storage', 'stale_temp_removed', { count: removed })
        return removed
    }

    async function flush(): Promise<void> {
        while (activeDrains.size > 0) {
            await Promise.all(Array.from(activeDrains))
        }
    }

    return {
        rootDir,
        resolveKey,
        readJson,
        writeJson,
        readText,
        writeText,
        removeFile,
        moveFile,
        copyFile,
        ensureDir,
        listFileNames,
        statFile,
        cleanupStaleTempFiles,
        flush
    }
}

/** Xóa file, bỏ qua mọi lỗi (file có thể đã biến mất). */
async function removeQuietly(fs: StorageFs, filePath: string): Promise<void> {
    try {
        await fs.remove(filePath)
    } catch {
        // Bỏ qua: file tạm không xóa được sẽ được dọn ở lần khởi động sau.
    }
}
