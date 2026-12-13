import { credentialClient } from '@/infrastructure/ai/credential.client'
import type { CredentialStatus } from '@/shared/types/credential'
import type { Result } from '@/shared/types/result'

/**
 * credentialService
 *
 * Chức năng chính: nghiệp vụ credential của feature Settings, nói chuyện với Main qua
 * `credentialClient`.
 *
 * Không giữ key ở bất kỳ đâu: key chỉ đi qua tham số của `saveApiKey` rồi rời khỏi Renderer.
 */
export const credentialService = {
    /**
     * Lưu NVIDIA API Key. Trim trước khi gửi để khớp luật validate của Main.
     *
     * @param apiKey Key người dùng vừa nhập.
     * @returns Trạng thái mới sau khi lưu, hoặc lỗi an toàn để hiển thị.
     */
    saveApiKey: (apiKey: string): Promise<Result<CredentialStatus>> =>
        credentialClient.set(apiKey.trim()),

    /**
     * Đọc trạng thái credential hiện tại.
     *
     * @returns Trạng thái không nhạy cảm (không chứa key).
     */
    getStatus: (): Promise<Result<CredentialStatus>> => credentialClient.getStatus(),

    /**
     * Xóa key đã lưu. Gọi khi chưa có key vẫn thành công.
     *
     * @returns Trạng thái mới sau khi xóa.
     */
    clearApiKey: (): Promise<Result<CredentialStatus>> => credentialClient.clear()
}
