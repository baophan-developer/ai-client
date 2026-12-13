import { create } from 'zustand'
import { toast } from 'sonner'
import type { StorageStatus } from '@/shared/types/storage'
import { storageClient } from '@/infrastructure/storage/storage.client'

/**
 * State trạng thái lưu trữ của Renderer.
 *
 * BẤT BIẾN: chỉ giữ `StorageStatus` (mã thông báo + cờ trạng thái) và cờ tải; không có đường dẫn
 * file, nội dung file hay dữ liệu chat.
 */
interface StorageState {
    /** Trạng thái mới nhất từ Main; `null` khi chưa đọc được lần nào. */
    status: StorageStatus | null
    /** Đang đọc trạng thái. */
    isLoading: boolean
    /** Đọc trạng thái từ Main (bỏ qua nếu đang đọc). */
    loadStatus: () => Promise<void>
    /** Bỏ một thông báo; giữ nguyên trạng thái trong bộ nhớ nếu gọi thất bại. */
    dismissNotice: (id: string) => Promise<void>
}

/**
 * useStorageState
 *
 * Chức năng chính: giữ trạng thái lưu trữ để banner khôi phục dữ liệu hiển thị.
 *
 * @example
 * ```ts
 * const status = useStorageState((state) => state.status)
 * ```
 */
export const useStorageState = create<StorageState>((set, get) => ({
    status: null,
    isLoading: false,

    loadStatus: async () => {
        // Tránh gọi trùng khi nhiều component mount cùng lúc.
        if (get().isLoading) return
        set({ isLoading: true })

        const result = await storageClient.getStatus()
        if (!result.ok) {
            // Đọc trạng thái lỗi không phải sự kiện cần làm phiền người dùng: ẩn banner.
            set({ isLoading: false })
            return
        }

        set({ isLoading: false, status: result.data })
    },

    dismissNotice: async (id) => {
        const result = await storageClient.dismissNotice([id])
        if (!result.ok) {
            toast.error(result.error.message)
            return
        }

        const current = get().status
        if (!current) return

        set({
            status: { ...current, notices: current.notices.filter((notice) => notice.id !== id) }
        })
    }
}))

/** Chọn trạng thái lưu trữ thô. */
export const selectStorageStatus = (state: StorageState): StorageStatus | null => state.status

/** Chọn cờ đang tải. */
export const selectStorageLoading = (state: StorageState): boolean => state.isLoading
