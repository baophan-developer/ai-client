import { describe, expect, it } from 'vitest'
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
} from '@main/services/ai/ai.constants'
import {
    classifyRequestError,
    mapHttpStatus,
    mapTransportFailure
} from '@main/services/ai/nvidia.errors'

/** Bảng ánh xạ HTTP → mã lỗi ổn định, kèm message tiếng Việt tương ứng. */
const HTTP_CASES: Array<{ status: number; code: string; message: string }> = [
    { status: 400, code: 'BAD_REQUEST', message: BAD_REQUEST_MESSAGE },
    { status: 401, code: 'AUTH_FAILED', message: AUTH_FAILED_MESSAGE },
    { status: 402, code: 'QUOTA_EXCEEDED', message: QUOTA_EXCEEDED_MESSAGE },
    { status: 403, code: 'FORBIDDEN', message: FORBIDDEN_MESSAGE },
    { status: 404, code: 'MODEL_NOT_FOUND', message: MODEL_NOT_FOUND_MESSAGE },
    { status: 408, code: 'TIMEOUT', message: TIMEOUT_MESSAGE },
    { status: 422, code: 'BAD_REQUEST', message: BAD_REQUEST_MESSAGE },
    { status: 429, code: 'RATE_LIMITED', message: RATE_LIMITED_MESSAGE },
    { status: 500, code: 'SERVER_ERROR', message: SERVER_ERROR_MESSAGE },
    { status: 502, code: 'SERVER_ERROR', message: SERVER_ERROR_MESSAGE },
    { status: 503, code: 'SERVER_ERROR', message: SERVER_ERROR_MESSAGE },
    { status: 418, code: 'BAD_REQUEST', message: BAD_REQUEST_MESSAGE },
    { status: 302, code: 'UNKNOWN', message: UNKNOWN_API_ERROR_MESSAGE }
]

describe('mapHttpStatus', () => {
    it.each(HTTP_CASES)('HTTP $status → $code', ({ status, code, message }) => {
        expect(mapHttpStatus(status)).toEqual({ code, message })
    })

    it('429 là RATE_LIMITED, không phải lỗi key', () => {
        expect(mapHttpStatus(429).code).toBe('RATE_LIMITED')
    })
})

describe('mapTransportFailure', () => {
    it('timeout → TIMEOUT', () => {
        expect(mapTransportFailure({ kind: 'timeout' })).toEqual({
            code: 'TIMEOUT',
            message: TIMEOUT_MESSAGE
        })
    })

    it('lỗi mạng → NETWORK_ERROR', () => {
        expect(mapTransportFailure({ kind: 'network', code: 'ENOTFOUND' })).toEqual({
            code: 'NETWORK_ERROR',
            message: NETWORK_ERROR_MESSAGE
        })
    })

    it('phản hồi quá lớn → RESPONSE_PARSE_ERROR', () => {
        expect(mapTransportFailure({ kind: 'response-too-large' })).toEqual({
            code: 'RESPONSE_PARSE_ERROR',
            message: RESPONSE_PARSE_ERROR_MESSAGE
        })
    })

    it('lỗi HTTP dùng chung bảng ánh xạ', () => {
        expect(mapTransportFailure({ kind: 'http', status: 401 }).code).toBe('AUTH_FAILED')
    })
})

describe('classifyRequestError', () => {
    it('đọc mã HTTP từ error.response.status', () => {
        expect(classifyRequestError({ response: { status: 429 } })).toEqual({
            kind: 'http',
            status: 429
        })
    })

    it('nhận diện timeout của Axios/Node', () => {
        expect(classifyRequestError({ code: 'ECONNABORTED' })).toEqual({ kind: 'timeout' })
        expect(classifyRequestError({ code: 'ETIMEDOUT' })).toEqual({ kind: 'timeout' })
    })

    it('lỗi còn lại là lỗi mạng, giữ mã lỗi để phân biệt khi cần', () => {
        expect(classifyRequestError({ code: 'ENOTFOUND' })).toEqual({
            kind: 'network',
            code: 'ENOTFOUND'
        })
        expect(classifyRequestError(new Error('socket hang up'))).toEqual({
            kind: 'network',
            code: null
        })
        expect(classifyRequestError(null)).toEqual({ kind: 'network', code: null })
    })

    it('nhận diện phản hồi vượt giới hạn kích thước', () => {
        expect(
            classifyRequestError(new Error('maxContentLength size of 4194304 exceeded'))
        ).toEqual({ kind: 'response-too-large' })
    })

    it('không trả về bất kỳ trường nào khác của object lỗi', () => {
        const failure = classifyRequestError({
            response: { status: 500, data: '<html>Bí mật</html>' },
            config: { headers: { Authorization: 'Bearer nvapi-secret' } },
            message: 'Request failed with status code 500'
        })

        expect(failure).toEqual({ kind: 'http', status: 500 })
        expect(JSON.stringify(failure)).not.toContain('nvapi-secret')
        expect(JSON.stringify(failure)).not.toContain('Bí mật')
    })
})
