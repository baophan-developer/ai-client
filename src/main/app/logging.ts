/**
 * Lắp đặt lớp log của app (F8, A3).
 *
 * Dev: ghi file + console. Production: chỉ ghi file. Mọi dòng log được khử nhạy cảm bởi
 * `logger.service` (sanitize) và bởi quy ước chỉ log kind/code/id/số lượng.
 */
import { setLoggerSink, type LogLevel } from '../services/logger/logger.service'
import { getLogsDirectory, createRotatingFileSink } from './log-file.sink'

/** Kết quả lắp đặt logging. */
export interface InstalledLogging {
    /** Thư mục log (Main tự dựng, không nhận từ Renderer). */
    readonly logsDirectory: string
}

/**
 * installAppLogging
 *
 * Chức năng chính: chuyển sink log toàn cục sang file (và console ở dev).
 *
 * @param options Đường dẫn `userData` và chế độ đóng gói.
 * @returns Thư mục log đã dùng.
 *
 * @example
 * ```ts
 * const { logsDirectory } = installAppLogging({ userDataPath: app.getPath('userData'), isPackaged: app.isPackaged })
 * ```
 */
export function installAppLogging(options: {
    userDataPath: string
    isPackaged: boolean
}): InstalledLogging {
    const logsDirectory = getLogsDirectory(options.userDataPath)

    setLoggerSink(
        createRotatingFileSink({
            directory: logsDirectory,
            consoleOutput: !options.isPackaged
        })
    )

    return { logsDirectory }
}

/** Ghi một dòng log khởi động (kind only) để xác nhận sink hoạt động. */
export function logStartupProfile(
    logger: {
        info: (
            scope: string,
            message: string,
            fields?: Record<string, string | number | boolean>
        ) => void
    },
    fields: { isPackaged: boolean; isDevProfile: boolean; version: string }
): void {
    logger.info('app', 'startup', {
        packaged: fields.isPackaged,
        devProfile: fields.isDevProfile,
        version: fields.version
    })
}

/** Re-export để test dễ đọc kiểu sink. */
export type { LogLevel }
