import { getCredentialService } from '../security/credential.provider'
import type { ChatProvider } from './chat.provider'
import { createNvidiaChatProvider } from './nvidia.service'
import { createNvidiaTransport } from './nvidia.transport'

/** Instance dùng chung của cả app; tạo muộn và chỉ giữ provider, KHÔNG giữ key. */
let instance: ChatProvider | null = null

/**
 * getChatProvider
 *
 * Chức năng chính: trả về provider chat đã nối với credential service của F1 và tầng HTTP Axios.
 *
 * Chỉ được gọi từ Main (IPC handler). Provider được cache vì nó không giữ trạng thái nào; API Key
 * vẫn được đọc lại từ credential service ở MỖI yêu cầu.
 *
 * @returns Provider chat dùng chung.
 *
 * @example
 * ```ts
 * const result = await getChatProvider().send(request)
 * ```
 */
export function getChatProvider(): ChatProvider {
    if (!instance) {
        // Một transport duy nhất dựng header Authorization cho cả chat thường và streaming.
        const transport = createNvidiaTransport()
        instance = createNvidiaChatProvider({
            getApiKey: () => getCredentialService().getKeyForMainUse(),
            transport,
            streamTransport: transport
        })
    }

    return instance
}
