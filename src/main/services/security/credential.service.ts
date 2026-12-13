import { promises as fs } from 'node:fs'
import path from 'node:path'
import type { CredentialStatus } from '../../../renderer/src/shared/types/credential'
import type { Result } from '../../../renderer/src/shared/types/result'
import { fail, ok } from '../../../renderer/src/shared/utils/result'
import { apiKeyValueSchema } from '../../../renderer/src/shared/validators/apiKey.schema'
import {
    CREDENTIAL_DIR_MODE,
    CREDENTIAL_FILE_MODE,
    CREDENTIAL_FILE_NAME,
    CREDENTIAL_TEMP_SUFFIX,
    INVALID_INPUT_MESSAGE,
    NOT_CONFIGURED_MESSAGE,
    SECURE_STORAGE_UNAVAILABLE_MESSAGE,
    STORAGE_FAILURE_MESSAGE
} from './credential.constants'

/**
 * Cổng mã hóa mà service phụ thuộc vào.
 *
 * Cố tình tách khỏi `electron.safeStorage`: service chỉ làm logic thuần (validate → mã hóa →
 * ghi atomic → đọc/giải mã) nên test được bằng adapter giả, không cần chạy Electron thật.
 */
export interface CredentialEncryption {
    /** Kho mã hóa an toàn của OS có dùng được không (đã loại backend không an toàn). */
    isAvailable(): boolean
    /** Mã hóa plaintext thành buffer sẽ ghi xuống đĩa. */
    encrypt(plainText: string): Buffer
    /** Giải mã buffer đã lưu. Ném lỗi nếu dữ liệu hỏng hoặc không giải mã được. */
    decrypt(payload: Buffer): string
}

/** Cấu hình của service; mọi thứ phụ thuộc môi trường đều được inject. */
export interface CredentialServiceOptions {
    /** Đường dẫn tuyệt đối tới file credential đã mã hóa. */
    filePath: string
    /** Cổng mã hóa (thật: `safeStorage`; test: adapter giả). */
    encryption: CredentialEncryption
}

/**
 * Hợp đồng của service credential.
 *
 * `getKeyForMainUse` CHỈ dành cho Main (ví dụ F2 dựng header `Authorization`). Nó không được
 * đăng ký trên IPC và không được Preload expose.
 */
export interface CredentialService {
    /** Validate, mã hóa và ghi key xuống file. Trả về trạng thái mới. */
    set(apiKey: string): Promise<Result<CredentialStatus>>
    /** Đọc trạng thái không nhạy cảm; không bao giờ ném lỗi. */
    getStatus(): Promise<CredentialStatus>
    /** Xóa credential đã lưu (idempotent). */
    clear(): Promise<Result<CredentialStatus>>
    /** Getter nội bộ của Main: giải mã key khi cần dùng, không cache. */
    getKeyForMainUse(): Promise<Result<string>>
}

/** Đường dẫn file credential trong thư mục `userData` của app. */
export function credentialFilePath(userDataDir: string): string {
    return path.join(userDataDir, CREDENTIAL_FILE_NAME)
}

/** Nhận diện lỗi "file không tồn tại" mà không lộ kiểu lỗi ra ngoài. */
function isNotFoundError(error: unknown): boolean {
    return (
        typeof error === 'object' &&
        error !== null &&
        'code' in error &&
        (error as { code?: unknown }).code === 'ENOENT'
    )
}

/**
 * Ghi file atomic: tạo thư mục → ghi ra file tạm → rename đè file thật.
 *
 * Rename là thao tác nguyên tử nên người đọc không bao giờ thấy file ghi dở. Nếu bất kỳ bước nào
 * lỗi, file tạm được dọn và lỗi gốc được ném lại để service map sang `STORAGE_FAILURE`.
 */
async function writeAtomically(target: string, data: Buffer): Promise<void> {
    const directory = path.dirname(target)
    const temporary = `${target}${CREDENTIAL_TEMP_SUFFIX}`

    await fs.mkdir(directory, { recursive: true, mode: CREDENTIAL_DIR_MODE })
    try {
        await fs.writeFile(temporary, data, { mode: CREDENTIAL_FILE_MODE })
        await fs.rename(temporary, target)
    } catch (error: unknown) {
        await fs.rm(temporary, { force: true }).catch(() => undefined)
        throw error
    }
}

/**
 * createCredentialService
 *
 * Chức năng chính: tạo service credential với phụ thuộc được inject, dùng cho cả production và
 * unit test.
 *
 * Quy tắc bất biến:
 * - Không bao giờ ghi plaintext: key chỉ được ghi sau khi mã hóa, và bị từ chối nếu kho mã hóa
 *   an toàn không khả dụng.
 * - Không bao giờ trả key qua `getStatus`/`set`/`clear`; chỉ `getKeyForMainUse` trả key và nó
 *   không được expose ra IPC/Preload.
 * - Không log, không cache plaintext.
 *
 * @param options Đường dẫn file và cổng mã hóa.
 * @returns Service credential.
 *
 * @example
 * ```ts
 * const service = createCredentialService({
 *     filePath: credentialFilePath(app.getPath('userData')),
 *     encryption: safeStorageEncryption
 * })
 * ```
 */
export function createCredentialService(options: CredentialServiceOptions): CredentialService {
    const { filePath, encryption } = options

    /**
     * Đọc trạng thái không nhạy cảm.
     *
     * Giải mã thử một lần để phát hiện file hỏng/không giải mã được: một file như vậy KHÔNG được
     * coi là "đã cấu hình" vì nó không còn là key lưu an toàn. Mọi lỗi đều được nuốt và quy về
     * `configured: false` để app không bao giờ crash vì credential.
     */
    async function getStatus(): Promise<CredentialStatus> {
        const secureStorageAvailable = encryption.isAvailable()

        let updatedAt: string | undefined
        try {
            const info = await fs.stat(filePath)
            updatedAt = info.mtime.toISOString()
        } catch {
            // Không stat được (thường là file chưa tồn tại): chưa cấu hình.
            return { configured: false, secureStorageAvailable }
        }

        if (!secureStorageAvailable) {
            return { configured: false, secureStorageAvailable: false, updatedAt }
        }

        try {
            const payload = await fs.readFile(filePath)
            encryption.decrypt(payload)
            return { configured: true, secureStorageAvailable, updatedAt }
        } catch {
            return { configured: false, secureStorageAvailable, updatedAt }
        }
    }

    async function set(apiKey: string): Promise<Result<CredentialStatus>> {
        const parsed = apiKeyValueSchema.safeParse(apiKey)
        if (!parsed.success) return fail('INVALID_INPUT', INVALID_INPUT_MESSAGE)

        if (!encryption.isAvailable()) {
            return fail('SECURE_STORAGE_UNAVAILABLE', SECURE_STORAGE_UNAVAILABLE_MESSAGE)
        }

        // Xác minh vòng mã hóa NGAY TRONG BỘ NHỚ trước khi chạm đĩa: nếu backend hỏng, người dùng
        // nhận lỗi thay vì một file không giải mã được.
        let payload: Buffer
        try {
            payload = encryption.encrypt(parsed.data)
            if (encryption.decrypt(payload) !== parsed.data) {
                return fail('STORAGE_FAILURE', STORAGE_FAILURE_MESSAGE)
            }
        } catch {
            return fail('STORAGE_FAILURE', STORAGE_FAILURE_MESSAGE)
        }

        try {
            await writeAtomically(filePath, payload)
        } catch {
            return fail('STORAGE_FAILURE', STORAGE_FAILURE_MESSAGE)
        }

        return ok(await getStatus())
    }

    async function clear(): Promise<Result<CredentialStatus>> {
        try {
            // `force: true` làm thao tác idempotent: xóa khi chưa có key vẫn thành công.
            await fs.rm(filePath, { force: true })
            await fs.rm(`${filePath}${CREDENTIAL_TEMP_SUFFIX}`, { force: true })
        } catch {
            return fail('STORAGE_FAILURE', STORAGE_FAILURE_MESSAGE)
        }

        return ok(await getStatus())
    }

    async function getKeyForMainUse(): Promise<Result<string>> {
        if (!encryption.isAvailable()) {
            return fail('SECURE_STORAGE_UNAVAILABLE', SECURE_STORAGE_UNAVAILABLE_MESSAGE)
        }

        let payload: Buffer
        try {
            payload = await fs.readFile(filePath)
        } catch (error: unknown) {
            if (isNotFoundError(error)) return fail('NOT_CONFIGURED', NOT_CONFIGURED_MESSAGE)
            return fail('STORAGE_FAILURE', STORAGE_FAILURE_MESSAGE)
        }

        try {
            // Key chỉ tồn tại trong biến cục bộ của lời gọi này; không lưu lại ở đâu khác.
            return ok(encryption.decrypt(payload))
        } catch {
            return fail('STORAGE_FAILURE', STORAGE_FAILURE_MESSAGE)
        }
    }

    return { set, getStatus, clear, getKeyForMainUse }
}
