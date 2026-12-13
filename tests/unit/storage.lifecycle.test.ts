import { afterEach, describe, expect, it, vi } from 'vitest'
import { flushWithTimeout } from '@main/services/storage/storage.lifecycle'

describe('storage lifecycle flush', () => {
    afterEach(() => {
        vi.useRealTimers()
    })

    it('trả "flushed" khi dữ liệu được ghi kịp', async () => {
        vi.useFakeTimers()
        const flush = vi.fn(async () => undefined)

        const pending = flushWithTimeout(flush, 5_000)
        await vi.advanceTimersByTimeAsync(0)

        expect(await pending).toBe('flushed')
        expect(flush).toHaveBeenCalledTimes(1)
        // Timer trần thời gian phải được dọn để không giữ tiến trình.
        expect(vi.getTimerCount()).toBe(0)
    })

    it('trả "timeout" và không treo khi flush không bao giờ xong', async () => {
        vi.useFakeTimers()
        const flush = vi.fn(() => new Promise<void>(() => undefined))

        const pending = flushWithTimeout(flush, 1_000)
        await vi.advanceTimersByTimeAsync(1_000)

        expect(await pending).toBe('timeout')
    })

    it('trả "failed" khi flush ném lỗi (thoát vẫn tiếp tục)', async () => {
        vi.useFakeTimers()
        const flush = vi.fn(async () => {
            throw new Error('đĩa hỏng')
        })

        const pending = flushWithTimeout(flush, 5_000)
        await vi.advanceTimersByTimeAsync(0)

        expect(await pending).toBe('failed')
        expect(vi.getTimerCount()).toBe(0)
    })
})
