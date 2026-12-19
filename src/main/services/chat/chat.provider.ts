import { createChatService, type ChatService } from './chat.service'
import { getStreamManager } from '../ai/stream.provider'
import { getCredentialService } from '../security/credential.provider'
import { getSessionService } from '../storage/session.provider'
import { registerSessionDeleteHook } from '../storage/session-deletion.hooks'
import { getStorageRuntime } from '../storage/storage.provider'
import { getAttachmentService } from '../attachments/attachment.provider'

/**
 * Singleton của orchestrator chat ở Main.
 *
 * Tạo muộn để runtime lưu trữ (F4) và session service (F5) đã sẵn sàng. Đồng thời đăng ký hook để
 * F5 hủy luồng chat trước khi xóa session (D7).
 */

let instance: ChatService | null = null
let unregisterDeleteHook: (() => void) | null = null

/**
 * getChatService
 *
 * Chức năng chính: trả service chat đã nối với repository F4, session service F5, preferences,
 * credential service và stream manager F3.
 *
 * @returns Orchestrator chat dùng cho IPC/lifecycle.
 *
 * @example
 * ```ts
 * await getChatService().submit({ sessionId, text, target })
 * ```
 */
export function getChatService(): ChatService {
    if (instance) return instance

    const runtime = getStorageRuntime()

    instance = createChatService({
        repository: runtime.repository,
        sessions: getSessionService(),
        preferences: runtime.preferences,
        credentials: getCredentialService(),
        isStorageReadOnly: () => runtime.status.snapshot().readOnly,
        isStorageWritable: () => runtime.status.snapshot().writeHealthy,
        manager: getStreamManager(),
        attachments: getAttachmentService()
    })

    unregisterDeleteHook = registerSessionDeleteHook(async (sessionId) => {
        await instance?.abortSessionAndWait(sessionId)
    })

    return instance
}

/**
 * shutdownChatStreams
 *
 * Chức năng chính: hủy mọi luồng đang chạy, ghi `interrupted` trước khi F4 flush. Không bao giờ ném
 * lỗi; đã có trần thời gian bên trong service.
 */
export async function shutdownChatStreams(): Promise<void> {
    if (!instance) return

    try {
        await instance.shutdown()
    } catch {
        // Thoát app không được treo vì một luồng hỏng.
    }
}

/**
 * resetChatServiceForTests
 *
 * Chức năng chính: bỏ singleton và hook để test tạo service mới. Chỉ dùng trong test.
 */
export function resetChatServiceForTests(): void {
    unregisterDeleteHook?.()
    unregisterDeleteHook = null
    instance = null
}
