import type { CredentialEncryption } from '@main/services/security/credential.service'

/** Tiền tố đánh dấu payload của adapter giả, để phát hiện dữ liệu không do adapter này tạo ra. */
const PAYLOAD_PREFIX = 'fake-enc:'

/**
 * Tạo adapter mã hóa giả cho test.
 *
 * Không phải mã hóa thật: chỉ base64 + tiền tố, nhưng đủ để chứng minh "(a) plaintext không được
 * ghi xuống đĩa, (b) dữ liệu hỏng thì giải mã thất bại". Có thể bật/tắt `isAvailable` để mô
 * phỏng máy không có kho mã hóa an toàn.
 *
 * @param options.available Trạng thái ban đầu của kho mã hóa (mặc định `true`).
 * @returns Adapter giả và hàm đổi trạng thái khả dụng.
 *
 * @example
 * ```ts
 * const { encryption } = createFakeEncryption()
 * const service = createCredentialService({ filePath, encryption })
 * ```
 */
export function createFakeEncryption(options: { available?: boolean } = {}): {
    encryption: CredentialEncryption
    setAvailable: (available: boolean) => void
} {
    let available = options.available ?? true

    const encryption: CredentialEncryption = {
        isAvailable: () => available,
        encrypt: (plainText) =>
            Buffer.from(
                `${PAYLOAD_PREFIX}${Buffer.from(plainText, 'utf8').toString('base64')}`,
                'utf8'
            ),
        decrypt: (payload) => {
            const raw = payload.toString('utf8')
            if (!raw.startsWith(PAYLOAD_PREFIX)) throw new Error('Payload không hợp lệ')
            return Buffer.from(raw.slice(PAYLOAD_PREFIX.length), 'base64').toString('utf8')
        }
    }

    return {
        encryption,
        setAvailable: (value: boolean) => {
            available = value
        }
    }
}

/** Payload mà adapter giả sinh ra cho một key — dùng để mock `readFile`. */
export function fakeEncryptedPayload(apiKey: string): Buffer {
    return Buffer.from(`${PAYLOAD_PREFIX}${Buffer.from(apiKey, 'utf8').toString('base64')}`, 'utf8')
}
