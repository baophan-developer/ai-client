import { describe, expect, it, vi } from 'vitest'
import { createRendererGuard } from '@main/app/renderer-guard'
import { silentLogger } from '@main/services/logger/logger.service'

/** Guard với đồng hồ điều khiển được. */
function createGuard(overrides: Partial<Parameters<typeof createRendererGuard>[0]> = {}): {
    guard: ReturnType<typeof createRendererGuard>
    reload: ReturnType<typeof vi.fn>
    exit: ReturnType<typeof vi.fn>
    advance: (ms: number) => void
} {
    let now = 0
    const reload = vi.fn()
    const exit = vi.fn()
    const guard = createRendererGuard({
        logger: silentLogger,
        reload,
        exit,
        reloadLimit: 2,
        reloadWindowMs: 1_000,
        now: () => now,
        confirmCrash: async () => 'quit',
        confirmUnresponsive: async () => 'reload',
        ...overrides
    })

    return {
        guard,
        reload,
        exit,
        advance: (ms: number) => {
            now += ms
        }
    }
}

describe('createRendererGuard (F8)', () => {
    it('reload trong giới hạn, quá giới hạn thì hỏi người dùng', async () => {
        const { guard, reload, exit } = createGuard()

        guard.handleRenderProcessGone({ reason: 'crashed' })
        guard.handleRenderProcessGone({ reason: 'crashed' })
        expect(reload).toHaveBeenCalledTimes(2)

        guard.handleRenderProcessGone({ reason: 'crashed' })
        expect(reload).toHaveBeenCalledTimes(2)

        // confirmCrash trả 'quit' → exit sau microtask.
        await vi.waitFor(() => expect(exit).toHaveBeenCalledTimes(1))
    })

    it('bỏ qua clean-exit', () => {
        const { guard, reload } = createGuard()

        guard.handleRenderProcessGone({ reason: 'clean-exit' })
        expect(reload).not.toHaveBeenCalled()
    })

    it('did-fail-load bỏ qua ERR_ABORTED và khung phụ', () => {
        const { guard, reload } = createGuard()

        guard.handleDidFailLoad({ errorCode: -3, isMainFrame: true })
        guard.handleDidFailLoad({ errorCode: -105, isMainFrame: false })
        expect(reload).not.toHaveBeenCalled()

        guard.handleDidFailLoad({ errorCode: -105, isMainFrame: true })
        expect(reload).toHaveBeenCalledTimes(1)
    })

    it('unresponsive hỏi người dùng; chọn reload thì tải lại', async () => {
        const { guard, reload } = createGuard()

        guard.handleUnresponsive()
        await vi.waitFor(() => expect(reload).toHaveBeenCalledTimes(1))
    })

    it('giới hạn reload được nới sau cửa sổ thời gian', () => {
        const { guard, reload, advance } = createGuard()

        guard.handleRenderProcessGone({ reason: 'crashed' })
        guard.handleRenderProcessGone({ reason: 'crashed' })
        expect(reload).toHaveBeenCalledTimes(2)

        advance(2_000)
        guard.handleRenderProcessGone({ reason: 'crashed' })
        expect(reload).toHaveBeenCalledTimes(3)
    })
})
