import path from 'node:path'
import {
    DATA_DIR_NAME,
    SESSION_FILE_EXTENSION,
    SESSION_FILE_KEY_PREFIX,
    TEMP_FILE_PATTERN
} from './storage.constants'

/**
 * Quy tắc đường dẫn của tầng lưu trữ.
 *
 * BẤT BIẾN:
 * - Mọi đường dẫn đều được suy ra từ `userData` + hằng số ở `storage.constants.ts`. Không có
 *   đường dẫn nào đến từ Renderer.
 * - Id session PHẢI là UUID trước khi được dùng làm tên file. Nhờ vậy `../`, đường dẫn tuyệt đối,
 *   dấu phân cách, ký tự NUL và tên dành riêng của Windows (`CON`, `NUL`...) đều bị từ chối.
 * - Mọi đường dẫn tuyệt đối đều được kiểm tra còn nằm trong thư mục dữ liệu trước khi chạm đĩa.
 */

/** Regex UUID (mọi phiên bản 1-8) dùng cho id session và id tin nhắn. */
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

/** Trần độ dài id trước khi so regex (chặn input khổng lồ). */
const MAX_ID_LENGTH = 64

/**
 * isValidSessionId
 *
 * Chức năng chính: kiểm tra một giá trị có phải id session hợp lệ để đặt tên file.
 *
 * @param candidate Giá trị cần kiểm tra (thường đến từ IPC hoặc từ đĩa).
 * @returns `true` khi là chuỗi UUID đúng định dạng.
 *
 * @example
 * ```ts
 * if (!isValidSessionId(id)) return fail('INVALID_INPUT', INVALID_INPUT_MESSAGE)
 * ```
 */
export function isValidSessionId(candidate: unknown): candidate is string {
    if (typeof candidate !== 'string') return false
    if (candidate.length === 0 || candidate.length > MAX_ID_LENGTH) return false
    return UUID_PATTERN.test(candidate)
}

/**
 * assertSessionId
 *
 * Chức năng chính: ném lỗi khi id không hợp lệ; dùng ở biên giới trước khi tạo đường dẫn.
 *
 * @param candidate Giá trị cần kiểm tra.
 * @returns Chính id khi hợp lệ.
 * @throws Error khi id không phải UUID.
 */
export function assertSessionId(candidate: unknown): string {
    if (!isValidSessionId(candidate)) throw new Error('Invalid session id')
    return candidate
}

/**
 * resolveStorageRoot
 *
 * Chức năng chính: trả về thư mục dữ liệu tuyệt đối từ `userData`.
 *
 * @param userDataDir Đường dẫn `app.getPath('userData')`.
 * @returns Đường dẫn tuyệt đối của `<userData>/data`.
 */
export function resolveStorageRoot(userDataDir: string): string {
    return path.resolve(path.join(userDataDir, DATA_DIR_NAME))
}

/**
 * resolveStoragePath
 *
 * Chức năng chính: đổi khóa tương đối thành đường dẫn tuyệt đối và khẳng định nó nằm trong thư
 * mục dữ liệu.
 *
 * @param rootDir Thư mục dữ liệu tuyệt đối.
 * @param key Khóa tương đối (dùng `/` làm dấu phân cách).
 * @returns Đường dẫn tuyệt đối an toàn.
 * @throws Error khi khóa rỗng, chứa NUL, là đường dẫn tuyệt đối hoặc thoát ra ngoài `rootDir`.
 */
export function resolveStoragePath(rootDir: string, key: string): string {
    if (typeof key !== 'string' || key.length === 0) throw new Error('Empty storage key')
    if (key.includes('\0')) throw new Error('Invalid storage key')

    const root = path.resolve(rootDir)
    const target = path.resolve(root, key)

    if (target !== root && !target.startsWith(root + path.sep)) {
        throw new Error('Storage path escapes data directory')
    }

    return target
}

/**
 * sessionFileKey
 *
 * Chức năng chính: tạo khóa tương đối của file session từ id đã validate.
 *
 * @param id Id session (phải là UUID).
 * @returns Khóa dạng `sessions/<uuid>.json`.
 * @throws Error khi id không hợp lệ.
 */
export function sessionFileKey(id: string): string {
    return `${SESSION_FILE_KEY_PREFIX}${assertSessionId(id)}${SESSION_FILE_EXTENSION}`
}

/**
 * isSessionFileName
 *
 * Chức năng chính: nhận diện tên file session hợp lệ trong thư mục `sessions/`.
 *
 * Dùng khi quét thư mục để bỏ qua `index.json`, file tạm và file lạ.
 *
 * @param fileName Tên file (không kèm thư mục).
 * @returns `true` khi là `<uuid>.json`.
 */
export function isSessionFileName(fileName: string): boolean {
    if (!fileName.endsWith(SESSION_FILE_EXTENSION)) return false
    return isValidSessionId(fileName.slice(0, -SESSION_FILE_EXTENSION.length))
}

/**
 * sessionIdFromFileName
 *
 * Chức năng chính: lấy id từ tên file session hợp lệ.
 *
 * @param fileName Tên file (không kèm thư mục).
 * @returns Id UUID, hoặc `null` khi tên file không hợp lệ.
 */
export function sessionIdFromFileName(fileName: string): string | null {
    if (!isSessionFileName(fileName)) return null
    return fileName.slice(0, -SESSION_FILE_EXTENSION.length)
}

/**
 * isTempFileName
 *
 * Chức năng chính: nhận diện file tạm do ghi atomic tạo ra (chỉ những file này mới bị dọn).
 *
 * @param fileName Tên file (không kèm thư mục).
 * @returns `true` khi khớp mẫu file tạm của app.
 */
export function isTempFileName(fileName: string): boolean {
    return TEMP_FILE_PATTERN.test(fileName)
}
