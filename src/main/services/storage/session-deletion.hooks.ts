/**
 * Hook chạy TRƯỚC khi một session bị xóa.
 *
 * Mục đích: F6 cần hủy luồng trả lời đang chạy của session và chờ nó ghi trạng thái `interrupted`
 * trước khi xóa (D7). F5 không được biết về chat, nên hai bên gặp nhau qua registry nhỏ này.
 *
 * Bất biến:
 * - Hook chạy TRƯỚC khi xóa, nhưng NGOÀI khóa của service session (tránh deadlock với khóa của
 *   orchestrator khi submit gọi auto-title).
 * - Hook lỗi không được chặn việc xóa: dữ liệu hỏng không được giữ lại vì một luồng treo.
 */

/** Một hook nhận id session sắp bị xóa. */
export type SessionDeleteHook = (sessionId: string) => Promise<void> | void

const hooks = new Set<SessionDeleteHook>()

/**
 * registerSessionDeleteHook
 *
 * Chức năng chính: đăng ký một hook xóa session.
 *
 * @param hook Hàm nhận `sessionId`.
 * @returns Hàm gỡ đăng ký.
 *
 * @example
 * ```ts
 * const unregister = registerSessionDeleteHook((id) => chatService.abortSessionAndWait(id))
 * ```
 */
export function registerSessionDeleteHook(hook: SessionDeleteHook): () => void {
    hooks.add(hook)
    return () => {
        hooks.delete(hook)
    }
}

/**
 * runSessionDeleteHooks
 *
 * Chức năng chính: chạy lần lượt mọi hook đã đăng ký; lỗi từng hook bị nuốt.
 *
 * @param sessionId Id session sắp xóa.
 */
export async function runSessionDeleteHooks(sessionId: string): Promise<void> {
    for (const hook of Array.from(hooks)) {
        try {
            await hook(sessionId)
        } catch {
            // Hook không được chặn xóa; lỗi chi tiết không log vì có thể chứa id/khóa nội bộ.
        }
    }
}

/**
 * clearSessionDeleteHooksForTests
 *
 * Chức năng chính: xóa mọi hook. Chỉ dùng trong test.
 */
export function clearSessionDeleteHooksForTests(): void {
    hooks.clear()
}
