/**
 * Trình tự thoát app DUY NHẤT, có trần thời gian (F8, A4).
 *
 * Mọi đường thoát (window cuối đóng trên Windows/Linux, menu Thoát, SIGINT/SIGTERM ở dev, lỗi
 * nghiêm trọng) đều đi qua một chuỗi bước có thứ tự:
 * abort streams → ghi `interrupted` → flush preferences/storage → flush window-state → dọn manager.
 * Chuỗi chỉ chạy một lần, và không bao giờ giữ tiến trình sống quá `timeoutMs`.
 */
import type { Logger } from '../services/logger/logger.service'
import { errorKindOf } from './redaction'
import { runWithTimeout, type TimeoutOutcome } from './timeout'

/** Một bước dọn dẹp. */
export interface QuitStep {
    /** Tên mã của bước (không chứa dữ liệu người dùng). */
    readonly name: string
    /** Việc cần làm; lỗi được log theo loại và bỏ qua để chạy bước kế tiếp. */
    run: () => Promise<unknown> | unknown
}

/** Tùy chọn của chuỗi thoát. */
export interface QuitSequenceOptions {
    /** Các bước theo đúng thứ tự. */
    steps: readonly QuitStep[]
    /** Logger của Main. */
    logger: Logger
    /** Trần thời gian toàn chuỗi (ms). */
    timeoutMs: number
    /** Đồng hồ (ms); inject để test. */
    now?: () => number
}

/** Kết quả một lần thoát. */
export type QuitOutcome = TimeoutOutcome | 'already'

/** Hợp đồng trình tự thoát. */
export interface QuitSequence {
    /** Chạy chuỗi (idempotent). */
    run(reason: string): Promise<QuitOutcome>
    /** Đang chạy hay chưa. */
    isRunning(): boolean
    /** Đã chạy xong hay chưa. */
    isFinished(): boolean
}

/**
 * createQuitSequence
 *
 * Chức năng chính: tạo chuỗi dọn dẹp chạy đúng một lần, có trần thời gian.
 *
 * @param options Danh sách bước, logger, trần thời gian và đồng hồ.
 * @returns Đối tượng điều khiển chuỗi thoát.
 *
 * @example
 * ```ts
 * const sequence = createQuitSequence({ steps, logger, timeoutMs: QUIT_STEP_TIMEOUT_MS })
 * app.on('before-quit', (event) => { event.preventDefault(); void sequence.run('before-quit').then(() => app.exit(0)) })
 * ```
 */
export function createQuitSequence(options: QuitSequenceOptions): QuitSequence {
    const { steps, logger, timeoutMs, now = Date.now } = options

    let state: 'idle' | 'running' | 'finished' = 'idle'

    async function execute(): Promise<void> {
        for (const step of steps) {
            const started = now()
            try {
                await step.run()
            } catch (error: unknown) {
                logger.error('quit', 'step_failed', {
                    step: step.name,
                    code: errorKindOf(error)
                })
            }
            logger.debug('quit', 'step_done', { step: step.name, ms: now() - started })
        }
    }

    return {
        run: async (reason: string): Promise<QuitOutcome> => {
            if (state !== 'idle') return 'already'
            state = 'running'

            const outcome = await runWithTimeout(execute, timeoutMs)
            state = 'finished'
            logger.info('quit', 'finished', { reason, outcome })
            return outcome
        },
        isRunning: () => state === 'running',
        isFinished: () => state === 'finished'
    }
}
