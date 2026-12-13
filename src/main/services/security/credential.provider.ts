import { app } from 'electron'
import {
    createCredentialService,
    credentialFilePath,
    type CredentialService
} from './credential.service'
import { safeStorageEncryption } from './safe-storage.adapter'

/** Instance dùng chung của cả app; tạo muộn để `app.getPath` chắc chắn đã sẵn sàng. */
let instance: CredentialService | null = null

/**
 * getCredentialService
 *
 * Chức năng chính: trả về service credential đã nối với `safeStorage` và thư mục `userData`
 * của app.
 *
 * Chỉ được gọi từ Main (IPC handler, và sau này là F2 khi dựng request NVIDIA). Instance được
 * cache để không phải tính lại đường dẫn mỗi lần, nhưng KHÔNG cache key.
 *
 * @returns Service credential dùng chung.
 *
 * @example
 * ```ts
 * const result = await getCredentialService().getStatus()
 * ```
 */
export function getCredentialService(): CredentialService {
    if (!instance) {
        instance = createCredentialService({
            filePath: credentialFilePath(app.getPath('userData')),
            encryption: safeStorageEncryption
        })
    }

    return instance
}
