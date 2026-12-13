import { useCallback, useEffect } from 'react'
import type { StorageStatus } from '@/shared/types/storage'
import { selectStorageLoading, selectStorageStatus, useStorageState } from '../store/storage.store'

/** Giá trị `useStorageStatus` trả về. */
interface UseStorageStatusResult {
    /** Trạng thái lưu trữ hiện tại; `null` khi chưa đọc xong. */
    status: StorageStatus | null
    /** Đang đọc trạng thái. */
    isLoading: boolean
    /** Bỏ một thông báo theo id. */
    dismissNotice: (id: string) => void
}

/**
 * useStorageStatus
 *
 * Chức năng chính: đọc trạng thái lưu trữ khi mount và cung cấp thao tác đóng thông báo.
 *
 * F4 chưa có kênh push trạng thái từ Main, nên trạng thái được đọc một lần lúc mount (và đọc lại
 * khi một component khác gọi `loadStatus`).
 *
 * @returns `status`, `isLoading`, `dismissNotice`.
 *
 * @example
 * ```ts
 * const { status, dismissNotice } = useStorageStatus()
 * ```
 */
export function useStorageStatus(): UseStorageStatusResult {
    const status = useStorageState(selectStorageStatus)
    const isLoading = useStorageState(selectStorageLoading)
    const loadStatus = useStorageState((state) => state.loadStatus)
    const dismiss = useStorageState((state) => state.dismissNotice)

    useEffect(() => {
        void loadStatus()
    }, [loadStatus])

    const dismissNotice = useCallback(
        (id: string): void => {
            void dismiss(id)
        },
        [dismiss]
    )

    return { status, isLoading, dismissNotice }
}
