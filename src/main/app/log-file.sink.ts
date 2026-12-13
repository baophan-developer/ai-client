/**
 * Ghi log ra file với xoay vòng và giới hạn lưu trữ (F8, A3).
 *
 * BẤT BIẾN:
 * - Log nằm trong `<userData>/logs` do Main tự dựng đường dẫn (không bao giờ từ Renderer).
 * - Mỗi file tối đa `maxFileBytes`; giữ tối đa `maxFiles` file (main.log, main.1.log, …).
 * - Ghi file không bao giờ ném lỗi: lỗi đĩa khi log không được làm hỏng app.
 */
import { appendFileSync, existsSync, mkdirSync, renameSync, rmSync, statSync } from 'node:fs'
import path from 'node:path'
import type { LogLevel } from '../services/logger/logger.service'
import { LOG_MAX_FILES, LOG_MAX_FILE_BYTES, LOGS_DIRECTORY_NAME } from './app.constants'

/** Tên file log hiện hành. */
export const MAIN_LOG_FILE = 'main.log'

/**
 * getLogsDirectory
 *
 * Chức năng chính: thư mục log chuẩn của app.
 *
 * @param userDataPath Đường dẫn `userData` đã resolve.
 * @returns `<userData>/logs`.
 */
export function getLogsDirectory(userDataPath: string): string {
    return path.join(userDataPath, LOGS_DIRECTORY_NAME)
}

/** Tên file log đã xoay vòng thứ `index` (1-based). */
function rotatedFileName(index: number): string {
    return `main.${index}.log`
}

/** Kích thước file hiện tại; 0 khi chưa tồn tại. */
function sizeOf(filePath: string): number {
    try {
        if (!existsSync(filePath)) return 0
        return statSync(filePath).size
    } catch {
        return 0
    }
}

/** Xoay vòng: bỏ file cũ nhất, dồn tên, file hiện tại thành `.1`. */
function rotate(directory: string, maxFiles: number): void {
    try {
        rmSync(path.join(directory, rotatedFileName(maxFiles - 1)), { force: true })
    } catch {
        // Không xóa được file cũ nhất không chặn việc ghi.
    }

    for (let index = maxFiles - 2; index >= 1; index -= 1) {
        const from = path.join(directory, rotatedFileName(index))
        const to = path.join(directory, rotatedFileName(index + 1))
        try {
            if (existsSync(from)) renameSync(from, to)
        } catch {
            // Bỏ qua: tên file có thể đang bị giữ.
        }
    }

    try {
        const current = path.join(directory, MAIN_LOG_FILE)
        if (existsSync(current)) renameSync(current, path.join(directory, rotatedFileName(1)))
    } catch {
        // Bỏ qua: lần ghi sau sẽ tạo file mới khi có thể.
    }
}

/** Tùy chọn sink file. */
export interface RotatingFileSinkOptions {
    /** Thư mục log tuyệt đối. */
    directory: string
    /** Trần byte mỗi file. */
    maxFileBytes?: number
    /** Số file giữ lại (gồm file hiện hành). */
    maxFiles?: number
    /** Đồng thời ghi ra console (chỉ nên bật ở dev). */
    consoleOutput?: boolean
}

/**
 * createRotatingFileSink
 *
 * Chức năng chính: tạo sink log ghi file có xoay vòng.
 *
 * @param options Thư mục, giới hạn dung lượng và cờ console.
 * @returns Hàm nhận `(level, line)`; không bao giờ ném lỗi.
 *
 * @example
 * ```ts
 * setLoggerSink(createRotatingFileSink({ directory: getLogsDirectory(userData), consoleOutput: true }))
 * ```
 */
export function createRotatingFileSink(
    options: RotatingFileSinkOptions
): (level: LogLevel, line: string) => void {
    const {
        directory,
        maxFileBytes = LOG_MAX_FILE_BYTES,
        maxFiles = LOG_MAX_FILES,
        consoleOutput = false
    } = options
    const currentPath = path.join(directory, MAIN_LOG_FILE)

    return (level: LogLevel, line: string): void => {
        if (consoleOutput) {
            // Ở dev, console là nơi xem log tiện nhất; production chỉ ghi file.
            const write = level === 'warn' || level === 'error' ? console.warn : console.log
            write(line)
        }

        try {
            mkdirSync(directory, { recursive: true })

            const bytes = Buffer.byteLength(line, 'utf8') + 1
            if (sizeOf(currentPath) + bytes > maxFileBytes) rotate(directory, Math.max(2, maxFiles))

            appendFileSync(currentPath, `${line}\n`, { encoding: 'utf8', mode: 0o600 })
        } catch {
            // Ghi log lỗi không bao giờ được làm hỏng ứng dụng.
        }
    }
}
