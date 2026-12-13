import type { CredentialStatus } from '../renderer/src/shared/types/credential'
import type { Result } from '../renderer/src/shared/types/result'

/**
 * Hình dạng API mà Preload expose cho Renderer qua `window.api`.
 *
 * Nguyên tắc bất biến: chỉ có các thao tác tường minh dưới đây. Không expose `ipcRenderer`,
 * không có `invoke(channel, ...)` chung, và không có thao tác nào đọc lại API Key — Renderer chỉ
 * được lưu, xem trạng thái và xóa.
 */
export interface AppApi {
    /** Ba thao tác credential. Không có thao tác nào trả key về Renderer. */
    credentials: {
        /** Gửi key một lần để Main validate và lưu (đã mã hóa). */
        set(apiKey: string): Promise<Result<CredentialStatus>>
        /** Hỏi trạng thái không nhạy cảm (không chứa key). */
        getStatus(): Promise<Result<CredentialStatus>>
        /** Xóa key đã lưu; gọi lại nhiều lần vẫn thành công. */
        clear(): Promise<Result<CredentialStatus>>
    }
}
