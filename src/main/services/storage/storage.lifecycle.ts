/**
 * Flush khi thoát app, có trần thời gian.
 *
 * Thoát app không bao giờ được treo vì đĩa chậm hoặc một promise không bao giờ xong: sau
 * `timeoutMs` ta bỏ chờ và cho phép tiến trình thoát. Ghi atomic bảo đảm file trên đĩa luôn là
 * một trong hai trạng thái nguyên vẹn (bản cũ hoặc bản mới), không bao giờ là bản ghi dở.
 */

/** Kết quả flush khi thoát. */
export type FlushOutcome = 'flushed' | 'timeout' | 'failed'

/** Trần an toàn cho `setTimeout` để không giữ tiến trình sống. */
function unrefTimer(timer: ReturnType<typeof setTimeout>): void {
    const candidate = timer as unknown as { unref?: () => void }
    if (typeof candidate.unref === 'function') candidate.unref()
}

/**
 * flushWithTimeout
 *
 * Chức năng chính: chạy flush và bỏ chờ sau `timeoutMs`.
 *
 * @param flush Việc flush (không được ném lỗi; nếu ném sẽ trả `failed`).
 * @param timeoutMs Trần thời gian chờ (ms).
 * @returns `flushed` khi xong kịp, `timeout` khi hết giờ, `failed` khi flush ném lỗi.
 *
 * @example
 * ```ts
 * const outcome = await flushWithTimeout(() => flushStorage(), STORAGE_LIMITS.shutdownFlushTimeoutMs)
 * ```
 */
export async function flushWithTimeout(
    flush: () => Promise<void>,
    timeoutMs: number
): Promise<FlushOutcome> {
    let timer: ReturnType<typeof setTimeout> | null = null

    const timeout = new Promise<FlushOutcome>((resolve) => {
        timer = setTimeout(() => resolve('timeout'), timeoutMs)
        unrefTimer(timer)
    })

    const work: Promise<FlushOutcome> = flush().then(
        () => 'flushed' as const,
        () => 'failed' as const
    )

    try {
        return await Promise.race([work, timeout])
    } finally {
        if (timer !== null) clearTimeout(timer)
    }
}
