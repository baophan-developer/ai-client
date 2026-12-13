import { safeStorage } from 'electron'
import type { CredentialEncryption } from './credential.service'

/**
 * Các backend `safeStorage` trên Linux thực sự dựa vào secret store của OS.
 *
 * `basic_text` chỉ là "mã hóa" tượng trưng (khóa nằm ngay cạnh dữ liệu) nên bị coi là KHÔNG an
 * toàn; `unknown` nghĩa là app chưa `ready` nên cũng không dùng được. Danh sách lấy theo API
 * `safeStorage.getSelectedStorageBackend()` của Electron 44 (đã kiểm tra trong electron.d.ts).
 */
const SECURE_LINUX_BACKENDS = new Set(['gnome_libsecret', 'kwallet', 'kwallet5', 'kwallet6'])

/**
 * Kiểm tra backend đang được chọn có thực sự an toàn không.
 *
 * Trên Windows/macOS, DPAPI và Keychain luôn là kho an toàn nên chỉ cần `isEncryptionAvailable`.
 * Trên Linux phải kiểm tra thêm backend vì Electron có thể rơi về `basic_text`.
 */
function hasSecureBackend(): boolean {
    if (process.platform !== 'linux') return true

    try {
        return SECURE_LINUX_BACKENDS.has(safeStorage.getSelectedStorageBackend())
    } catch {
        // Gọi trước khi app `ready` hoặc API không khả dụng: không dùng được.
        return false
    }
}

/**
 * Adapter `safeStorage` của Electron cho `CredentialEncryption`.
 *
 * Không có nhánh fallback nào: khi kho mã hóa không an toàn, `isAvailable()` trả `false` và
 * service từ chối lưu key thay vì ghi plaintext.
 *
 * @example
 * ```ts
 * createCredentialService({ filePath, encryption: safeStorageEncryption })
 * ```
 */
export const safeStorageEncryption: CredentialEncryption = {
    isAvailable: () => safeStorage.isEncryptionAvailable() && hasSecureBackend(),
    encrypt: (plainText) => safeStorage.encryptString(plainText),
    decrypt: (payload) => safeStorage.decryptString(payload)
}
