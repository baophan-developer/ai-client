/**
 * Logger tối giản của Main process.
 *
 * BẤT BIẾN (theo `rules/security.md` và yêu cầu F4): log KHÔNG BAO GIỜ chứa nội dung tin nhắn,
 * `reasoning`, tiêu đề session, API Key, đường dẫn tuyệt đối hay nội dung file. Chỉ được log:
 * - tên miền/kênh (`storage`, `chat.repository`, `preferences`, `credentials:set`...),
 * - mã lỗi đã chuẩn hóa (`ENOSPC`, `DATA_QUARANTINED`, `PARSE_FAILED`...),
 * - kích thước (byte) và số lượng.
 *
 * Vì vậy phần `fields` chỉ nhận primitive; muốn log object phải tự chuyển thành mã/số trước.
 */
import { sanitizeLogText } from '../../app/redaction'

/** Mức log. */
export type LogLevel = 'debug' | 'info' | 'warn' | 'error'

/** Field được phép log: chỉ primitive, không bao giờ là object chứa dữ liệu người dùng. */
export type LogFields = Record<string, string | number | boolean | undefined>

/** Cổng logger dùng trong service (inject được khi test). */
export interface Logger {
    debug(scope: string, message: string, fields?: LogFields): void
    info(scope: string, message: string, fields?: LogFields): void
    warn(scope: string, message: string, fields?: LogFields): void
    error(scope: string, message: string, fields?: LogFields): void
}

/** Tùy chọn logger. */
export interface LoggerOptions {
    /** Nơi nhận dòng log đã định dạng; mặc định ghi ra console. */
    sink?: (level: LogLevel, line: string) => void
    /** Đồng hồ dùng cho tiền tố thời gian; inject được khi test. */
    now?: () => Date
    /** Tắt log mức `debug`/`info` (mặc định giữ nguyên). */
    quiet?: boolean
}

/** Thứ tự mức log để lọc khi `quiet`. */
const LEVEL_ORDER: Record<LogLevel, number> = { debug: 10, info: 20, warn: 30, error: 40 }

/**
 * Định dạng một dòng log: `[ISO] LEVEL [scope] message key=value`.
 *
 * Mọi chuỗi đều đi qua {@link sanitizeLogText}: bỏ ký tự điều khiển/xuống dòng và giới hạn độ dài để
 * một field lỗi không thể phá định dạng hay ghi nội dung dài vào file log.
 */
function formatLine(
    level: LogLevel,
    scope: string,
    message: string,
    fields: LogFields,
    at: Date
): string {
    const parts = [
        `[${at.toISOString()}]`,
        level.toUpperCase(),
        `[${sanitizeLogText(scope)}]`,
        sanitizeLogText(message)
    ]

    for (const [key, value] of Object.entries(fields)) {
        if (value === undefined) continue
        const rendered = typeof value === 'string' ? sanitizeLogText(value) : String(value)
        parts.push(`${sanitizeLogText(key)}=${rendered}`)
    }

    return parts.join(' ')
}

/**
 * Sink hiện hành. Bắt đầu bằng console (dev); `installAppLogging` thay bằng sink ghi file + console
 * khi app khởi động. Cho phép thay muộn mà không phải sửa mọi import `logger`.
 */
let activeSink: (level: LogLevel, line: string) => void = consoleSink

/**
 * setLoggerSink
 *
 * Chức năng chính: thay nơi nhận log (file + console ở dev, file ở production).
 *
 * @param sink Hàm nhận một dòng log đã định dạng.
 */
export function setLoggerSink(sink: (level: LogLevel, line: string) => void): void {
    activeSink = sink
}

/**
 * resetLoggerSinkForTests
 *
 * Chức năng chính: trả sink về console. CHỈ dùng trong test.
 */
export function resetLoggerSinkForTests(): void {
    activeSink = consoleSink
}

/** Sink mặc định: `warn`/`error` ra stderr, còn lại ra stdout. */
function consoleSink(level: LogLevel, line: string): void {
    if (level === 'warn' || level === 'error') {
        console.warn(line)
        return
    }
    console.log(line)
}

/**
 * createLogger
 *
 * Chức năng chính: tạo logger với sink/đồng hồ inject được, dùng chung cho các service Main.
 *
 * @param options Sink, đồng hồ và cờ giảm tiếng ồn.
 * @returns Logger bốn mức.
 *
 * @example
 * ```ts
 * const logger = createLogger()
 * logger.warn('storage', 'write_failed', { code: 'ENOSPC', bytes: 8192 })
 * ```
 */
export function createLogger(options: LoggerOptions = {}): Logger {
    const {
        sink = (level: LogLevel, line: string) => activeSink(level, line),
        now = () => new Date(),
        quiet = false
    } = options

    function log(level: LogLevel, scope: string, message: string, fields: LogFields = {}): void {
        if (quiet && LEVEL_ORDER[level] < LEVEL_ORDER.warn) return
        sink(level, formatLine(level, scope, message, fields, now()))
    }

    return {
        debug: (scope, message, fields) => log('debug', scope, message, fields),
        info: (scope, message, fields) => log('info', scope, message, fields),
        warn: (scope, message, fields) => log('warn', scope, message, fields),
        error: (scope, message, fields) => log('error', scope, message, fields)
    }
}

/** Logger dùng chung của Main (ghi ra console theo định dạng ở trên). */
export const logger: Logger = createLogger()

/** Logger im lặng, dùng cho test hoặc nơi không muốn ghi gì. */
export const silentLogger: Logger = createLogger({ sink: () => undefined })
