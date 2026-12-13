import { useCallback } from 'react'
import { selectStreamRequest, useStreamStore, type StreamRequestState } from '../store/stream.store'

/** Kết quả của `useStreamRequest`. */
export interface UseStreamRequestResult {
    /** Trạng thái hiện tại của yêu cầu, hoặc `undefined` nếu chưa có. */
    state: StreamRequestState | undefined
    /** Đang chờ/chạy stream. */
    isStreaming: boolean
    /** Hủy stream này (Main phát `aborted` khi xử lý xong). */
    abort: () => void
}

/**
 * useStreamRequest
 *
 * Chức năng chính: hook typed để UI (F6) đọc trạng thái streaming của MỘT yêu cầu và hủy nó.
 *
 * Hook chỉ đọc store và gọi `abort`; nó không tự đăng ký sự kiện. Việc bắt đầu stream do
 * `chatStreamService.start` đảm nhiệm (một subscription dùng chung).
 *
 * @param requestId `requestId` lấy từ `chatStreamService.start`, hoặc `null` khi chưa gửi.
 * @returns Trạng thái, cờ đang chạy và hàm hủy.
 *
 * @example
 * ```tsx
 * function Answer({ requestId }: { requestId: string }) {
 *   const { state, isStreaming, abort } = useStreamRequest(requestId)
 *   return (
 *     <>
 *       <p>{state?.content}</p>
 *       {isStreaming && <button onClick={abort}>Dừng</button>}
 *     </>
 *   )
 * }
 * ```
 */
export function useStreamRequest(requestId: string | null): UseStreamRequestResult {
    const state = useStreamStore(selectStreamRequest(requestId))
    // Suy ra từ `state` thay vì subscribe thêm lần nữa: một subscription cho hook là đủ.
    const isStreaming = state?.status === 'starting' || state?.status === 'streaming'

    const abort = useCallback((): void => {
        if (!requestId) return
        void useStreamStore.getState().abort(requestId)
    }, [requestId])

    return { state, isStreaming, abort }
}
