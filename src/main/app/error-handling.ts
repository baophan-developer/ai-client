/**
 * Xử lý lỗi nghiêm trọng và unhandled rejection ở Main (F8, A2).
 *
 * Nguyên tắc:
 * - Lỗi không bắt được (`uncaughtException`) → dọn dẹp có trần thời gian → dialog báo mã lỗi →
 *   thoát. Không tiếp tục chạy với state không xác định.
 * - `unhandledRejection` → log kind + đếm; quá ngưỡng trong một cửa sổ thời gian thì nhắc người dùng,
 *   nhưng KHÔNG thoát.
 * - Chống tái nhập: lỗi xảy ra trong chính handler không kích hoạt handler lần hai.
 * - Log/dialog chỉ có kind + error id; không có message, stack hay nội dung người dùng.
 */
import type { Logger } from '../services/logger/logger.service'
import { UNHANDLED_REJECTION_THRESHOLD, UNHANDLED_REJECTION_WINDOW_MS } from './app.constants'
import { createErrorId, errorKindOf } from './redaction'
import { runWithTimeout } from './timeout'

/** Hành động sau khi hiện dialog lỗi nghiêm trọng. */
export type FatalAction = 'restart' | 'quit'

/** Tùy chọn của handler lỗi nghiêm trọng. */
export interface FatalErrorHandlerOptions {
    /** Logger Main. */
    logger: Logger
    /** Dọn dẹp: hủy stream, ghi `interrupted`, flush dữ liệu. */
    cleanup: () => Promise<unknown>
    /** Hiện dialog kèm mã lỗi và trả hành động người dùng chọn. */
    promptFatal: (errorId: string) => Promise<FatalAction>
    /** Thoát tiến trình (đã bao gồm relaunch nếu cần). */
    exit: (action: FatalAction) => void
    /** Trần thời gian dọn dẹp (ms). */
    cleanupTimeoutMs: number
    /** Sinh mã lỗi (inject để test). */
    createId?: () => string
}

/** Hợp đồng handler lỗi nghiêm trọng. */
export interface FatalErrorHandler {
    /** Xử lý lỗi; chạy đúng một lần. */
    handle(error: unknown): Promise<void>
    /** Đang xử lý lỗi hay không. */
    isHandling(): boolean
}

/**
 * createFatalErrorHandler
 *
 * Chức năng chính: tạo handler lỗi nghiêm trọng an toàn, không tái nhập.
 *
 * @param options Logger, dọn dẹp, dialog và hàm thoát.
 * @returns Handler dùng cho `process.on('uncaughtException')`.
 */
export function createFatalErrorHandler(options: FatalErrorHandlerOptions): FatalErrorHandler {
    const {
        logger,
        cleanup,
        promptFatal,
        exit,
        cleanupTimeoutMs,
        createId = createErrorId
    } = options
    let handling = false

    return {
        isHandling: () => handling,
        handle: async (error: unknown): Promise<void> => {
            if (handling) return
            handling = true

            const errorId = createId()
            logger.error('app', 'uncaught_exception', {
                kind: errorKindOf(error),
                errorId
            })

            const outcome = await runWithTimeout(cleanup, cleanupTimeoutMs)
            if (outcome !== 'done') {
                logger.warn('app', 'fatal_cleanup_incomplete', { outcome, errorId })
            }

            let action: FatalAction = 'quit'
            try {
                action = await promptFatal(errorId)
            } catch {
                // Dialog lỗi không được chặn việc thoát.
            }

            logger.info('app', 'fatal_exit', { action, errorId })
            try {
                exit(action)
            } catch {
                // Cùng lý do: thoát là bước cuối, không còn gì để cứu.
            }
        }
    }
}

/** Kết quả ghi nhận một unhandled rejection. */
export interface RejectionRecord {
    /** Số rejection trong cửa sổ hiện tại. */
    readonly count: number
    /** Có nên nhắc người dùng hay không (đã vượt ngưỡng và chưa nhắc trong cửa sổ này). */
    readonly shouldNotify: boolean
}

/** Bộ đếm unhandled rejection. */
export interface RejectionTracker {
    /** Ghi nhận một rejection. */
    record(): RejectionRecord
}

/**
 * createRejectionTracker
 *
 * Chức năng chính: đếm unhandled rejection theo cửa sổ thời gian và quyết định khi nào nhắc.
 *
 * Ngưỡng mặc định: 5 rejection / 60 giây (một lỗi lẻ thường do thư viện/UI race và không nghiêm
 * trọng; lặp lại nhanh mới đáng báo).
 *
 * @param options Ngưỡng, cửa sổ thời gian, đồng hồ.
 * @returns Tracker.
 *
 * @example
 * ```ts
 * const tracker = createRejectionTracker({})
 * const { shouldNotify } = tracker.record()
 * ```
 */
export function createRejectionTracker(
    options: {
        threshold?: number
        windowMs?: number
        now?: () => number
    } = {}
): RejectionTracker {
    const {
        threshold = UNHANDLED_REJECTION_THRESHOLD,
        windowMs = UNHANDLED_REJECTION_WINDOW_MS,
        now = Date.now
    } = options

    const timestamps: number[] = []
    let lastNotifiedAt = Number.NEGATIVE_INFINITY

    return {
        record: (): RejectionRecord => {
            const current = now()
            while (timestamps.length > 0 && current - timestamps[0] > windowMs) timestamps.shift()
            timestamps.push(current)

            const shouldNotify =
                timestamps.length >= threshold && current - lastNotifiedAt > windowMs
            if (shouldNotify) lastNotifiedAt = current

            return { count: timestamps.length, shouldNotify }
        }
    }
}

/** Nguồn sự kiện process tối thiểu (inject để test). */
export interface ProcessErrorSource {
    on(event: 'uncaughtException', listener: (error: unknown) => void): unknown
    on(event: 'unhandledRejection', listener: (reason: unknown) => void): unknown
}

/**
 * installProcessErrorHandlers
 *
 * Chức năng chính: gắn handler process cho lỗi nghiêm trọng và unhandled rejection.
 *
 * @param options Handler nghiêm trọng, tracker, logger và cờ báo lặp.
 * @returns Hàm gỡ handler (test/gọn app).
 *
 * @example
 * ```ts
 * installProcessErrorHandlers({ fatal, tracker, logger, onRejected: (record) => {...} })
 * ```
 */
export function installProcessErrorHandlers(options: {
    fatal: FatalErrorHandler
    tracker: RejectionTracker
    logger: Logger
    processSource?: ProcessErrorSource
    onRejected?: (record: RejectionRecord) => void
}): () => void {
    const source = options.processSource ?? process

    const onUncaught = (error: unknown): void => {
        void options.fatal.handle(error)
    }

    const onRejected = (reason: unknown): void => {
        const record = options.tracker.record()
        options.logger.warn('app', 'unhandled_rejection', {
            kind: errorKindOf(reason),
            count: record.count
        })
        if (record.shouldNotify) options.onRejected?.(record)
    }

    source.on('uncaughtException', onUncaught)
    source.on('unhandledRejection', onRejected)

    return () => {
        const target = source as unknown as {
            removeListener?: (event: string, listener: (value: unknown) => void) => void
        }
        target.removeListener?.('uncaughtException', onUncaught)
        target.removeListener?.('unhandledRejection', onRejected)
    }
}
