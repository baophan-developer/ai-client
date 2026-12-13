import type { AppError } from '../../../renderer/src/shared/types/result'
import {
    AUTH_FAILED_MESSAGE,
    BAD_REQUEST_MESSAGE,
    FORBIDDEN_MESSAGE,
    MODEL_NOT_FOUND_MESSAGE,
    NETWORK_ERROR_MESSAGE,
    QUOTA_EXCEEDED_MESSAGE,
    RATE_LIMITED_MESSAGE,
    RESPONSE_PARSE_ERROR_MESSAGE,
    SERVER_ERROR_MESSAGE,
    TIMEOUT_MESSAGE,
    UNKNOWN_API_ERROR_MESSAGE
} from './ai.constants'

/**
 * Mô tả thất bại ở tầng HTTP sau khi đã khử mọi thứ nhạy cảm.
 *
 * Đây là kiểu duy nhất được phép rời khỏi tầng transport: không có header, không có body, không
 * có object lỗi của Axios (vốn chứa `config.headers.Authorization`).
 */
export type TransportFailure =
    | { kind: 'http'; status: number }
    | { kind: 'timeout' }
    | { kind: 'network'; code: string | null }
    | { kind: 'response-too-large' }
    /** Server trả 200 nhưng body không phải một stream đọc được (ví dụ JSON thay vì SSE). */
    | { kind: 'unexpected-response' }

/** Nhận diện object kiểu record mà không cần `as`. */
function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null
}

/** Đọc một trường chuỗi ở cấp ngoài cùng của object lỗi (không đi sâu vào `config`). */
function readStringProperty(value: unknown, key: string): string | null {
    if (!isRecord(value)) return null
    const field = value[key]
    return typeof field === 'string' ? field : null
}

/** Đọc `error.response.status` nếu có. */
function readHttpStatus(error: unknown): number | null {
    if (!isRecord(error)) return null
    const response = error.response
    if (!isRecord(response)) return null
    const status = response.status
    return typeof status === 'number' && Number.isFinite(status) ? status : null
}

/**
 * classifyRequestError
 *
 * Chức năng chính: chuyển một lỗi bất kỳ của Axios/Node thành `TransportFailure`.
 *
 * Chỉ đọc `response.status`, `code` và `message`; không đọc, không giữ, không log bất kỳ trường
 * nào khác. Nhờ vậy object lỗi gốc có thể bị bỏ ngay sau lời gọi hàm này.
 *
 * @param error Lỗi thô từ lớp HTTP.
 * @returns Mô tả thất bại đã khử secret.
 *
 * @example
 * ```ts
 * classifyRequestError({ response: { status: 401 } }) // { kind: 'http', status: 401 }
 * ```
 */
export function classifyRequestError(error: unknown): TransportFailure {
    const status = readHttpStatus(error)
    if (status !== null) return { kind: 'http', status }

    const code = readStringProperty(error, 'code')
    if (code === 'ECONNABORTED' || code === 'ETIMEDOUT') return { kind: 'timeout' }

    const message = readStringProperty(error, 'message')
    if (message !== null && message.toLowerCase().includes('maxcontentlength')) {
        return { kind: 'response-too-large' }
    }

    return { kind: 'network', code }
}

/**
 * mapHttpStatus
 *
 * Chức năng chính: ánh xạ mã HTTP của NVIDIA sang mã lỗi ổn định của app.
 *
 * Thứ tự nhánh quan trọng: 429 phải thành `RATE_LIMITED` (không phải key sai), 401 và 403 tách
 * riêng để người dùng biết cần làm gì.
 *
 * @param status Mã HTTP nhận được.
 * @returns `AppError` với message tiếng Việt đã viết sẵn.
 *
 * @example
 * ```ts
 * mapHttpStatus(429).code // 'RATE_LIMITED'
 * ```
 */
export function mapHttpStatus(status: number): AppError {
    if (status === 400) return { code: 'BAD_REQUEST', message: BAD_REQUEST_MESSAGE }
    if (status === 401) return { code: 'AUTH_FAILED', message: AUTH_FAILED_MESSAGE }
    if (status === 402) return { code: 'QUOTA_EXCEEDED', message: QUOTA_EXCEEDED_MESSAGE }
    if (status === 403) return { code: 'FORBIDDEN', message: FORBIDDEN_MESSAGE }
    if (status === 404) return { code: 'MODEL_NOT_FOUND', message: MODEL_NOT_FOUND_MESSAGE }
    if (status === 408) return { code: 'TIMEOUT', message: TIMEOUT_MESSAGE }
    if (status === 422) return { code: 'BAD_REQUEST', message: BAD_REQUEST_MESSAGE }
    if (status === 429) return { code: 'RATE_LIMITED', message: RATE_LIMITED_MESSAGE }
    if (status >= 500 && status <= 599) {
        return { code: 'SERVER_ERROR', message: SERVER_ERROR_MESSAGE }
    }
    if (status >= 400 && status <= 499) {
        return { code: 'BAD_REQUEST', message: BAD_REQUEST_MESSAGE }
    }
    return { code: 'UNKNOWN', message: UNKNOWN_API_ERROR_MESSAGE }
}

/**
 * mapTransportFailure
 *
 * Chức năng chính: hàm THUẦN ánh xạ mọi thất bại của tầng HTTP sang `AppError`.
 *
 * @param failure Mô tả thất bại đã khử secret.
 * @returns `AppError` an toàn để trả qua IPC.
 *
 * @example
 * ```ts
 * mapTransportFailure({ kind: 'timeout' }).code // 'TIMEOUT'
 * ```
 */
export function mapTransportFailure(failure: TransportFailure): AppError {
    switch (failure.kind) {
        case 'http':
            return mapHttpStatus(failure.status)
        case 'timeout':
            return { code: 'TIMEOUT', message: TIMEOUT_MESSAGE }
        case 'response-too-large':
            return { code: 'RESPONSE_PARSE_ERROR', message: RESPONSE_PARSE_ERROR_MESSAGE }
        case 'unexpected-response':
            return { code: 'RESPONSE_PARSE_ERROR', message: RESPONSE_PARSE_ERROR_MESSAGE }
        case 'network':
            return { code: 'NETWORK_ERROR', message: NETWORK_ERROR_MESSAGE }
    }
}
