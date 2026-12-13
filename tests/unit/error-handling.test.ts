import { describe, expect, it, vi } from 'vitest'
import {
    createFatalErrorHandler,
    createRejectionTracker,
    installProcessErrorHandlers
} from '@main/app/error-handling'

/** Logger ghi lại dòng log. */
function createLogRecorder(): {
    lines: string[]
    logger: {
        debug: () => void
        info: () => void
        warn: (...args: unknown[]) => void
        error: (...args: unknown[]) => void
    }
} {
    const lines: string[] = []
    return {
        lines,
        logger: {
            debug: () => undefined,
            info: () => undefined,
            warn: (...args: unknown[]) => lines.push(args.map(String).join(' ')),
            error: (...args: unknown[]) => lines.push(args.map(String).join(' '))
        }
    }
}

describe('createFatalErrorHandler (F8)', () => {
    it('thứ tự cleanup → dialog → exit', async () => {
        const order: string[] = []
        const recorder = createLogRecorder()
        const handler = createFatalErrorHandler({
            logger: recorder.logger,
            cleanupTimeoutMs: 1_000,
            cleanup: async () => {
                order.push('cleanup')
            },
            promptFatal: async (errorId) => {
                order.push(`prompt:${errorId}`)
                return 'quit'
            },
            exit: (action) => order.push(`exit:${action}`),
            createId: () => 'err_testid'
        })

        await handler.handle(new Error('API KEY nvapi-sentinel-bí-mật'))

        expect(order).toEqual(['cleanup', 'prompt:err_testid', 'exit:quit'])
        expect(recorder.lines.join('\n')).not.toContain('nvapi-sentinel')
        expect(recorder.lines.join('\n')).not.toContain('bí-mật')
    })

    it('không tái nhập khi lỗi xảy ra trong lúc đang xử lý', async () => {
        const cleanup = vi.fn(async () => undefined)
        const promptFatal = vi.fn(async () => 'quit' as const)
        const exit = vi.fn()
        const handler = createFatalErrorHandler({
            logger: createLogRecorder().logger,
            cleanupTimeoutMs: 1_000,
            cleanup,
            promptFatal,
            exit
        })

        const first = handler.handle(new Error('a'))
        const second = handler.handle(new Error('b'))
        await Promise.all([first, second])

        expect(cleanup).toHaveBeenCalledTimes(1)
        expect(promptFatal).toHaveBeenCalledTimes(1)
        expect(exit).toHaveBeenCalledTimes(1)
    })

    it('vẫn thoát trong trần thời gian khi cleanup treo', async () => {
        const recorder = createLogRecorder()
        const promptFatal = vi.fn(async () => 'restart' as const)
        const exit = vi.fn()
        const handler = createFatalErrorHandler({
            logger: recorder.logger,
            cleanupTimeoutMs: 20,
            cleanup: () => new Promise<void>(() => undefined),
            promptFatal,
            exit
        })

        await handler.handle(new Error('x'))

        expect(promptFatal).toHaveBeenCalledTimes(1)
        expect(exit).toHaveBeenCalledWith('restart')
        expect(recorder.lines.join('\n')).toContain('fatal_cleanup_incomplete')
    })
})

describe('createRejectionTracker (F8)', () => {
    it('chỉ nhắc khi đạt ngưỡng và không lặp trong cùng cửa sổ', () => {
        let now = 0
        const tracker = createRejectionTracker({ threshold: 3, windowMs: 1_000, now: () => now })

        expect(tracker.record().shouldNotify).toBe(false)
        expect(tracker.record().shouldNotify).toBe(false)

        now = 10
        expect(tracker.record().shouldNotify).toBe(true)
        expect(tracker.record().shouldNotify).toBe(false)

        now = 2_000
        const record = tracker.record()
        expect(record.count).toBe(1)
    })
})

describe('installProcessErrorHandlers (F8)', () => {
    it('uncaught giao cho fatal; rejection log + nhắc đúng ngưỡng', () => {
        const handlers: Record<string, (value: unknown) => void> = {}
        const fatal = { handle: vi.fn(async () => undefined), isHandling: () => false }
        const recorder = createLogRecorder()
        const onRejected = vi.fn()

        const uninstall = installProcessErrorHandlers({
            fatal,
            logger: recorder.logger,
            tracker: createRejectionTracker({ threshold: 2, windowMs: 60_000 }),
            onRejected,
            processSource: {
                on: (event: string, listener: (value: unknown) => void) => {
                    handlers[event] = listener
                }
            }
        })

        handlers.uncaughtException?.(new Error('secret'))
        expect(fatal.handle).toHaveBeenCalledTimes(1)

        handlers.unhandledRejection?.('lý do bí mật')
        handlers.unhandledRejection?.('lý do bí mật')

        expect(onRejected).toHaveBeenCalledTimes(1)
        expect(recorder.lines.join('\n')).not.toContain('bí mật')
        expect(recorder.lines.filter((line) => line.includes('unhandled_rejection'))).toHaveLength(
            2
        )

        uninstall()
    })
})
