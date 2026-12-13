import { z } from 'zod'
import { API_KEY_PATTERN, MAX_API_KEY_LENGTH } from '../constants/credential.constants'

/**
 * Schema Zod của MỘT giá trị API Key, dùng chung cho form Renderer và IPC handler ở Main.
 *
 * Luật validate (giữ đồng bộ tuyệt đối giữa hai phía):
 * - `trim` trước: dán kèm khoảng trắng/xuống dòng ở hai đầu vẫn được chấp nhận.
 * - Không rỗng sau khi trim.
 * - Không dài quá `MAX_API_KEY_LENGTH`.
 * - Không chứa khoảng trắng hoặc ký tự điều khiển (`API_KEY_PATTERN`).
 * - Không áp prefix/regex đặc thù nhà cung cấp vì định dạng key chưa được xác nhận.
 */
export const apiKeyValueSchema = z
    .string()
    .trim()
    .min(1, 'Vui lòng nhập API Key.')
    .max(MAX_API_KEY_LENGTH, `API Key không được dài quá ${MAX_API_KEY_LENGTH} ký tự.`)
    .regex(API_KEY_PATTERN, 'API Key không được chứa khoảng trắng hoặc ký tự điều khiển.')
