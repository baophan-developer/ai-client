/**
 * Chờ một công việc với trần thời gian (F8).
 *
 * Dùng cho các bước dọn dẹp/thoát app: dù bước đó treo, app vẫn phải dừng trong thời gian hữu hạn.
 */

/** Kết quả chờ. */
export type TimeoutOutcome = 'done' | 'timeout' | 'failed'

/** Tắt unref cho timer khi môi trường hỗ trợ. */
function unref(timer: ReturnType<typeof setTimeout>): void {
    const candidate = timer as unknown as { unref?: () => void }
    if (typeof candidate.unref === 'function') candidate.unref()
}

/**
 * runWithTimeout
 *
 * Chức năng chính: chạy `work` và bỏ chờ sau `timeoutMs`.
 *
 * @param work Việc cần chạy (nếu ném lỗi → `failed`).
 * @param timeoutMs Trần thời gian (ms).
 * @returns `done` khi xong kịp, `timeout` khi hết giờ, `failed` khi ném lỗi.
 *
 * @example
 * ```ts
 * const outcome = await runWithTimeout(() => flushStorage(), 2_000)
 * ```
 */
export async function runWithTimeout(
    work: () => Promise<unknown>,
    timeoutMs: number
): Promise<TimeoutOutcome> {
    let timer: ReturnType<typeof setTimeout> | null = null

    const timeout = new Promise<TimeoutOutcome>((resolve) => {
        timer = setTimeout(() => resolve('timeout'), timeoutMs)
        unref(timer)
    })

    const task: Promise<TimeoutOutcome> = work().then(
        () => 'done' as const,
        () => 'failed' as const
    )

    try {
        return await Promise.race([task, timeout])
    } finally {
        if (timer !== null) clearTimeout(timer)
    }
}
