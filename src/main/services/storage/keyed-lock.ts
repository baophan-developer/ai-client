/**
 * Khóa tuần tự theo khóa (keyed lock) cho các thao tác cùng một session.
 *
 * Lý do: hai IPC gần nhau (ví dụ đổi tên và xóa cùng một session) có thể chạy chồng nhau và cho
 * kết quả phụ thuộc timing. Với khóa này, các thao tác trên CÙNG một id chạy tuần tự theo đúng thứ
 * tự gọi; các id khác nhau vẫn chạy song song.
 *
 * Không dùng thư viện ngoài: chỉ một chuỗi Promise đã settle (không bao giờ reject) làm hàng đợi.
 */

/** Hợp đồng của khóa. */
export interface KeyedLock {
    /**
     * Chạy `task` sau khi mọi thao tác trước đó trên cùng khóa đã xong.
     *
     * @param key Khóa (ví dụ id session).
     * @param task Việc cần chạy.
     * @returns Promise của `task` (giữ nguyên lỗi/kết quả của task).
     */
    run<T>(key: string, task: () => Promise<T>): Promise<T>
}

/**
 * createKeyedLock
 *
 * Chức năng chính: tạo một bộ khóa tuần tự theo khóa.
 *
 * @returns Khóa dùng cho service session.
 *
 * @example
 * ```ts
 * const lock = createKeyedLock()
 * await lock.run(sessionId, () => rename(sessionId))
 * ```
 */
export function createKeyedLock(): KeyedLock {
    /** Chuỗi promise đã settle (luôn resolve) đại diện cho thao tác cuối của mỗi khóa. */
    const tails = new Map<string, Promise<void>>()

    return {
        run<T>(key: string, task: () => Promise<T>): Promise<T> {
            const previous = tails.get(key) ?? Promise.resolve()
            const result = previous.then(task)

            // Lưu bản "đã nuốt lỗi" để một thao tác lỗi không chặn các thao tác sau.
            const tail = result.then(
                () => undefined,
                () => undefined
            )
            tails.set(key, tail)
            void tail.then(() => {
                // Chỉ xóa khi không có thao tác mới hơn thay thế hàng đợi.
                if (tails.get(key) === tail) tails.delete(key)
            })

            return result
        }
    }
}
