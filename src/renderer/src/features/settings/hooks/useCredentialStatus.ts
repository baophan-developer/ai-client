import { useEffect } from 'react'
import type { CredentialStatus } from '@/shared/types/credential'
import type { AppError } from '@/shared/types/result'
import { selectCredentialStatus, useCredentialStore } from '../store/credential.store'

/** Giá trị `useCredentialStatus` trả về. */
interface UseCredentialStatusResult {
    /** Trạng thái credential hiện tại; `null` khi chưa đọc xong. */
    status: CredentialStatus | null
    /** Đang đọc trạng thái. */
    isLoading: boolean
    /** Lỗi của lần đọc gần nhất (nếu có). */
    error: AppError | null
}

/**
 * useCredentialStatus
 *
 * Chức năng chính: đọc trạng thái credential khi component mount và trả state đã chọn từ store.
 *
 * Việc đọc chỉ diễn ra một lần cho mỗi lần mount; store tự bỏ qua các lần gọi trùng lặp.
 *
 * @returns `status`, `isLoading`, `error`.
 *
 * @example
 * ```tsx
 * const { status, isLoading } = useCredentialStatus()
 * ```
 */
export function useCredentialStatus(): UseCredentialStatusResult {
    const status = useCredentialStore(selectCredentialStatus)
    const isLoading = useCredentialStore((state) => state.isLoading)
    const error = useCredentialStore((state) => state.error)
    const loadStatus = useCredentialStore((state) => state.loadStatus)

    useEffect(() => {
        void loadStatus()
    }, [loadStatus])

    return { status, isLoading, error }
}
