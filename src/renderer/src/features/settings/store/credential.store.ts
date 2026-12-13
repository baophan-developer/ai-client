import { create } from 'zustand'
import type { CredentialStatus } from '@/shared/types/credential'
import type { AppError, Result } from '@/shared/types/result'
import { credentialService } from '../services/credential.service'

/**
 * State của credential trong Renderer.
 *
 * BẤT BIẾN: store chỉ giữ `CredentialStatus` (metadata không nhạy cảm) + trạng thái UI. API Key
 * không bao giờ được lưu vào store, kể cả tạm thời, ở bất kỳ dạng nào.
 */
interface CredentialState {
    /** Trạng thái mới nhất từ Main; `null` khi chưa đọc lần nào. */
    status: CredentialStatus | null
    /** Đang có request credential chạy hay không. */
    isLoading: boolean
    /** Lỗi gần nhất của lần đọc/lưu/xóa, để hiển thị inline. */
    error: AppError | null
    /** Đọc trạng thái từ Main; bỏ qua nếu đang có request chạy. */
    loadStatus: () => Promise<void>
    /** Lưu key qua service; trả nguyên `Result` để hook quyết định toast. */
    saveApiKey: (apiKey: string) => Promise<Result<CredentialStatus>>
    /** Xóa key qua service; trả nguyên `Result` để hook quyết định toast. */
    clearApiKey: () => Promise<Result<CredentialStatus>>
}

/**
 * useCredentialStore
 *
 * Chức năng chính: giữ trạng thái credential của app và điều phối ba thao tác lưu/đọc/xóa qua
 * service. Không giữ hay suy ra bất kỳ dữ liệu nào từ API Key.
 *
 * @example
 * ```ts
 * const status = useCredentialStore((s) => s.status)
 * await useCredentialStore.getState().loadStatus()
 * ```
 */
export const useCredentialStore = create<CredentialState>((set, get) => ({
    status: null,
    isLoading: false,
    error: null,

    loadStatus: async () => {
        // Tránh gọi trùng khi nhiều component mount cùng lúc.
        if (get().isLoading) return
        set({ isLoading: true, error: null })

        const result = await credentialService.getStatus()
        if (!result.ok) {
            set({ isLoading: false, error: result.error })
            return
        }

        set({ isLoading: false, status: result.data, error: null })
    },

    saveApiKey: async (apiKey) => {
        set({ isLoading: true, error: null })

        const result = await credentialService.saveApiKey(apiKey)
        if (!result.ok) {
            set({ isLoading: false, error: result.error })
            return result
        }

        set({ isLoading: false, status: result.data, error: null })
        return result
    },

    clearApiKey: async () => {
        set({ isLoading: true, error: null })

        const result = await credentialService.clearApiKey()
        if (!result.ok) {
            set({ isLoading: false, error: result.error })
            return result
        }

        set({ isLoading: false, status: result.data, error: null })
        return result
    }
}))

/** Chọn trạng thái credential thô. */
export const selectCredentialStatus = (state: CredentialState): CredentialStatus | null =>
    state.status

/** Chọn cờ đã cấu hình (dẫn xuất, không lưu riêng trong store). */
export const selectIsConfigured = (state: CredentialState): boolean =>
    state.status?.configured === true
