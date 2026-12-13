/**
 * Một tác vụ "gộp rồi chạy" dùng chung cho Main và Renderer.
 *
 * Hành vi:
 * - `schedule()` đặt lại bộ đếm debounce; `run` chỉ chạy sau khi không có `schedule()` mới trong
 *   `delayMs`.
 * - `maxWaitMs` là trần: nếu thay đổi đến liên tục, `run` vẫn được gọi sau tối đa `maxWaitMs` kể
 *   từ lần `schedule()` đầu tiên. Nhờ vậy dữ liệu trên đĩa không bao giờ cũ quá ngưỡng này.
 * - `flush()` chạy ngay phần đang chờ và chờ tới khi xong (dùng khi thoát app).
 * - Không bao giờ chạy hai lần song song; thay đổi đến trong lúc đang chạy sẽ được chạy tiếp.
 */
export interface DebouncedTaskOptions {
    /** Thời gian chờ sau lần thay đổi cuối (ms). */
    delayMs: number
    /** Trần thời gian chờ tính từ lần thay đổi đầu (ms). */
    maxWaitMs: number
    /** Việc cần làm; không nên ném lỗi (lỗi được nuốt để hàng đợi tiếp tục sống). */
    run: () => Promise<void>
    /** Đồng hồ, có thể inject để test. */
    now?: () => number
}

/** Hợp đồng của một tác vụ debounce có trần chờ. */
export interface DebouncedTask {
    /** Đánh dấu có thay đổi mới và hẹn giờ chạy. */
    schedule: () => void
    /** Chạy ngay phần đang chờ; trả về khi mọi lần chạy đã hoàn tất. */
    flush: () => Promise<void>
    /** Hủy phần đang chờ (không hủy lần chạy đang diễn ra). */
    cancel: () => void
    /** Có thay đổi đang chờ chạy hay không. */
    isPending: () => boolean
}

/** `setTimeout` của Node trả object có `unref`; của trình duyệt/jsdom trả number. */
function unrefTimer(timer: ReturnType<typeof setTimeout>): void {
    const candidate = timer as unknown as { unref?: () => void }
    if (typeof candidate.unref === 'function') candidate.unref()
}

/**
 * createDebouncedTask
 *
 * Chức năng chính: tạo tác vụ debounce có trần chờ, dùng cho ghi session, ghi index và lưu
 * preferences.
 *
 * @param options Thời gian chờ, trần chờ và việc cần chạy.
 * @returns Tác vụ với `schedule`, `flush`, `cancel`, `isPending`.
 *
 * @example
 * ```ts
 * const task = createDebouncedTask({ delayMs: 300, maxWaitMs: 2_000, run: save })
 * task.schedule()
 * await task.flush()
 * ```
 */
export function createDebouncedTask(options: DebouncedTaskOptions): DebouncedTask {
    const { delayMs, maxWaitMs, run, now = Date.now } = options

    let timer: ReturnType<typeof setTimeout> | null = null
    let firstScheduledAt: number | null = null
    let dirty = false
    let worker: Promise<void> | null = null

    function clearTimer(): void {
        if (timer !== null) {
            clearTimeout(timer)
            timer = null
        }
    }

    /** Chạy hết các thay đổi đang chờ; thay đổi đến trong lúc chạy được chạy tiếp. */
    async function drain(): Promise<void> {
        if (!dirty) return
        dirty = false
        try {
            await run()
        } catch {
            // `run` phải tự bắt lỗi; nuốt ở đây để chuỗi không bị kẹt.
        }
        if (dirty) await drain()
    }

    function start(): void {
        if (worker) return
        worker = drain().finally(() => {
            worker = null
        })
    }

    function schedule(): void {
        dirty = true
        const current = now()
        if (firstScheduledAt === null) firstScheduledAt = current

        const remainingMaxWait = Math.max(0, maxWaitMs - (current - firstScheduledAt))
        const wait = Math.max(0, Math.min(delayMs, remainingMaxWait))

        clearTimer()
        timer = setTimeout(() => {
            timer = null
            firstScheduledAt = null
            start()
        }, wait)
        unrefTimer(timer)
    }

    async function flush(): Promise<void> {
        clearTimer()
        firstScheduledAt = null
        if (!dirty && !worker) return

        start()
        if (worker) await worker
    }

    function cancel(): void {
        clearTimer()
        firstScheduledAt = null
        dirty = false
    }

    return {
        schedule,
        flush,
        cancel,
        isPending: () => dirty || timer !== null
    }
}
