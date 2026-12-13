import { describe, expect, it } from 'vitest'
import type { ZodType } from 'zod'
import { apiKeySchema } from '@/features/settings/schemas/apiKey.schema'
import { MAX_API_KEY_LENGTH } from '@/shared/constants/credential.constants'
import { credentialsSetRequestSchema } from '@main/services/security/credential.schema'

/**
 * Trả về message của lỗi validate đầu tiên; ném lỗi nếu giá trị lại hợp lệ (để test không âm
 * thầm pass khi schema sai).
 */
function rejectionMessage<T>(schema: ZodType<T>, value: unknown): string {
    const result = schema.safeParse(value)
    if (result.success) throw new Error('Schema lẽ ra phải từ chối giá trị này')
    return result.error.issues[0]?.message ?? ''
}

describe('credentialsSetRequestSchema (validate ở biên IPC của Main)', () => {
    it('chấp nhận API Key hợp lệ', () => {
        expect(credentialsSetRequestSchema.parse({ apiKey: 'nvapi-abc123' }).apiKey).toBe(
            'nvapi-abc123'
        )
    })

    it('trim khoảng trắng hai đầu trước khi trả về', () => {
        expect(credentialsSetRequestSchema.parse({ apiKey: '  nvapi-abc123  ' }).apiKey).toBe(
            'nvapi-abc123'
        )
    })

    it('từ chối chuỗi rỗng', () => {
        expect(rejectionMessage(credentialsSetRequestSchema, { apiKey: '' })).toBe(
            'Vui lòng nhập API Key.'
        )
    })

    it('từ chối chuỗi chỉ gồm khoảng trắng', () => {
        expect(rejectionMessage(credentialsSetRequestSchema, { apiKey: '     ' })).toBe(
            'Vui lòng nhập API Key.'
        )
    })

    it('từ chối khoảng trắng ở giữa key', () => {
        expect(rejectionMessage(credentialsSetRequestSchema, { apiKey: 'abc def' })).toBe(
            'API Key không được chứa khoảng trắng hoặc ký tự điều khiển.'
        )
    })

    it('từ chối tab và xuống dòng bên trong key', () => {
        expect(rejectionMessage(credentialsSetRequestSchema, { apiKey: 'abc\tdef' })).toBe(
            'API Key không được chứa khoảng trắng hoặc ký tự điều khiển.'
        )
        expect(rejectionMessage(credentialsSetRequestSchema, { apiKey: 'abc\ndef' })).toBe(
            'API Key không được chứa khoảng trắng hoặc ký tự điều khiển.'
        )
    })

    it('từ chối ký tự điều khiển C0, DEL và C1', () => {
        for (const value of ['abc\u0000def', 'abc\u007Fdef', 'abc\u0090def']) {
            expect(rejectionMessage(credentialsSetRequestSchema, { apiKey: value })).toBe(
                'API Key không được chứa khoảng trắng hoặc ký tự điều khiển.'
            )
        }
    })

    it('từ chối key dài quá giới hạn', () => {
        expect(
            rejectionMessage(credentialsSetRequestSchema, {
                apiKey: 'a'.repeat(MAX_API_KEY_LENGTH + 1)
            })
        ).toBe(`API Key không được dài quá ${MAX_API_KEY_LENGTH} ký tự.`)
    })

    it('chấp nhận key đúng độ dài tối đa', () => {
        const apiKey = 'a'.repeat(MAX_API_KEY_LENGTH)
        expect(credentialsSetRequestSchema.parse({ apiKey }).apiKey).toBe(apiKey)
    })

    it('từ chối payload không phải object', () => {
        for (const payload of [null, undefined, 'nvapi-abc', 42, []]) {
            expect(credentialsSetRequestSchema.safeParse(payload).success).toBe(false)
        }
    })

    it('từ chối payload có field lạ', () => {
        const payload = { apiKey: 'nvapi-abc123', extra: 1 }
        expect(credentialsSetRequestSchema.safeParse(payload).success).toBe(false)
    })

    it('không để key người dùng nhập lọt vào message lỗi', () => {
        const secret = `sk-${'x'.repeat(MAX_API_KEY_LENGTH)}`
        expect(rejectionMessage(credentialsSetRequestSchema, { apiKey: secret })).not.toContain(
            secret
        )
    })
})

describe('apiKeySchema (form Renderer)', () => {
    it('dùng cùng luật với Main: từ chối chuỗi rỗng', () => {
        expect(rejectionMessage(apiKeySchema, { apiKey: '' })).toBe('Vui lòng nhập API Key.')
    })

    it('chấp nhận key hợp lệ và trim khoảng trắng hai đầu', () => {
        expect(apiKeySchema.parse({ apiKey: '  nvapi-abc123  ' }).apiKey).toBe('nvapi-abc123')
    })

    it('trả message tiếng Việt cho lỗi khoảng trắng', () => {
        expect(rejectionMessage(apiKeySchema, { apiKey: 'nvapi abc' })).toBe(
            'API Key không được chứa khoảng trắng hoặc ký tự điều khiển.'
        )
    })
})
