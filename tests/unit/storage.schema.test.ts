import { describe, expect, it } from 'vitest'
import { STORAGE_LIMITS } from '@/shared/constants/storage.constants'
import {
    createDefaultPreferences,
    preferencesPatchSchema,
    storedPreferencesSchema
} from '@/shared/validators/preferences.schema'
import {
    SESSION_SCHEMA_VERSION,
    sessionIndexSchema,
    storedMessageSchema,
    storedSessionSchema,
    type StoredMessage,
    type StoredSession
} from '@/shared/validators/session.schema'
import {
    storageDismissRequestSchema,
    storageStatusSchema
} from '@/shared/validators/storage.schema'
import { GENERATION_DEFAULTS } from '@/shared/constants/generation.constants'

const SESSION_ID = '3fa85f64-5717-4562-b3fc-2c963f66afa6'
const MESSAGE_ID = 'a2b0d0e0-1111-4222-8333-444455556666'
const CREATED_AT = '2026-01-02T03:04:05.000Z'

/** Tin nhắn hợp lệ tối thiểu. */
function createMessage(overrides: Partial<StoredMessage> = {}): StoredMessage {
    return {
        id: MESSAGE_ID,
        role: 'user',
        content: 'Xin chào',
        status: 'complete',
        createdAt: CREATED_AT,
        ...overrides
    }
}

/** Session hợp lệ tối thiểu. */
function createSession(overrides: Partial<StoredSession> = {}): StoredSession {
    return {
        schemaVersion: SESSION_SCHEMA_VERSION,
        id: SESSION_ID,
        title: 'Cuộc trò chuyện',
        createdAt: CREATED_AT,
        updatedAt: CREATED_AT,
        messages: [createMessage()],
        ...overrides
    }
}

describe('session schema', () => {
    it('chấp nhận session hợp lệ có cả content và reasoning', () => {
        const session = createSession({
            messages: [
                createMessage({
                    role: 'assistant',
                    content: 'Trả lời',
                    reasoning: 'Suy nghĩ',
                    status: 'interrupted',
                    finishReason: 'length',
                    usage: { promptTokens: 1, completionTokens: 2, totalTokens: 3 },
                    error: { code: 'RATE_LIMITED' }
                })
            ]
        })

        expect(storedSessionSchema.safeParse(session).success).toBe(true)
    })

    it('từ chối field lạ ở mọi cấp', () => {
        const withExtraRoot = { ...createSession(), extra: true }
        const withExtraMessage = createSession({
            messages: [{ ...createMessage(), extra: true } as StoredMessage]
        })

        expect(storedSessionSchema.safeParse(withExtraRoot).success).toBe(false)
        expect(storedSessionSchema.safeParse(withExtraMessage).success).toBe(false)
    })

    it('từ chối __proto__ và constructor (prototype pollution)', () => {
        const polluted = JSON.parse(
            `{"schemaVersion":1,"id":"${SESSION_ID}","title":"x","createdAt":"${CREATED_AT}","updatedAt":"${CREATED_AT}","messages":[],"__proto__":{"polluted":true}}`
        )
        const pollutedConstructor = JSON.parse(
            `{"schemaVersion":1,"id":"${SESSION_ID}","title":"x","createdAt":"${CREATED_AT}","updatedAt":"${CREATED_AT}","messages":[],"constructor":{"prototype":{"polluted":true}}}`
        )

        const result = storedSessionSchema.safeParse(polluted)

        expect(result.success).toBe(false)
        expect(storedSessionSchema.safeParse(pollutedConstructor).success).toBe(false)
        expect(({} as { polluted?: boolean }).polluted).toBeUndefined()
    })

    it('từ chối sai kiểu, sai version và id không phải UUID', () => {
        expect(
            storedSessionSchema.safeParse({
                ...createSession(),
                schemaVersion: SESSION_SCHEMA_VERSION + 1
            }).success
        ).toBe(false)
        expect(
            storedSessionSchema.safeParse({ ...createSession(), id: 'not-a-uuid' }).success
        ).toBe(false)
        expect(
            storedSessionSchema.safeParse({ ...createSession(), messages: 'not-an-array' }).success
        ).toBe(false)
        expect(
            storedSessionSchema.safeParse({
                ...createSession(),
                messages: [{ ...createMessage(), createdAt: 123 }]
            }).success
        ).toBe(false)
    })

    it('từ chối tiêu đề rỗng và tiêu đề quá dài, nhưng trim tiêu đề hợp lệ', () => {
        expect(storedSessionSchema.safeParse({ ...createSession(), title: '   ' }).success).toBe(
            false
        )
        expect(
            storedSessionSchema.safeParse({
                ...createSession(),
                title: 'x'.repeat(STORAGE_LIMITS.maxSessionTitleLength + 1)
            }).success
        ).toBe(false)

        const trimmed = storedSessionSchema.safeParse({ ...createSession(), title: '  Tiêu đề  ' })
        expect(trimmed.success).toBe(true)
        if (!trimmed.success) return
        expect(trimmed.data.title).toBe('Tiêu đề')
    })

    it('từ chối nội dung vượt giới hạn thay vì cắt ngầm', () => {
        const tooLong = createMessage({
            content: 'x'.repeat(STORAGE_LIMITS.maxMessageContentLength + 1)
        })

        expect(storedMessageSchema.safeParse(tooLong).success).toBe(false)
    })

    it('giữ nguyên unicode tiếng Việt, CJK và emoji', () => {
        const content = 'Tiếng Việt — 你好 🚀'
        const parsed = storedMessageSchema.safeParse(createMessage({ content }))

        expect(parsed.success).toBe(true)
        if (!parsed.success) return
        expect(parsed.data.content).toBe(content)
    })

    it('từ chối quá số tin nhắn tối đa mỗi session', () => {
        const messages = Array.from(
            { length: STORAGE_LIMITS.maxMessagesPerSession + 1 },
            (_, index) =>
                createMessage({ id: `a2b0d0e0-1111-4222-8333-${String(index).padStart(12, '0')}` })
        )

        expect(storedSessionSchema.safeParse(createSession({ messages })).success).toBe(false)
    })

    it('index chấp nhận entry hợp lệ và từ chối field lạ', () => {
        const entry = {
            id: SESSION_ID,
            title: 'Cuộc trò chuyện',
            createdAt: CREATED_AT,
            updatedAt: CREATED_AT,
            messageCount: 1
        }
        const index = { schemaVersion: 1, sessions: [entry] }

        expect(sessionIndexSchema.safeParse(index).success).toBe(true)
        expect(
            sessionIndexSchema.safeParse({
                schemaVersion: 1,
                sessions: [{ ...entry, extra: true }]
            }).success
        ).toBe(false)
        expect(
            sessionIndexSchema.safeParse({
                schemaVersion: 1,
                sessions: [{ ...entry, messageCount: -1 }]
            }).success
        ).toBe(false)
    })
})

describe('preferences schema', () => {
    it('mặc định dùng đúng Generation defaults của F2 và theme sáng', () => {
        const defaults = createDefaultPreferences()

        expect(defaults.generationSettings).toEqual({ ...GENERATION_DEFAULTS })
        expect(defaults.theme).toBe('light')
        expect(storedPreferencesSchema.safeParse({ schemaVersion: 1, ...defaults }).success).toBe(
            true
        )
    })

    it('từ chối theme lạ và giá trị ngoài khoảng của F2', () => {
        const defaults = createDefaultPreferences()

        expect(
            storedPreferencesSchema.safeParse({ schemaVersion: 1, ...defaults, theme: 'purple' })
                .success
        ).toBe(false)
        expect(
            storedPreferencesSchema.safeParse({
                schemaVersion: 1,
                generationSettings: { ...defaults.generationSettings, temperature: 2 },
                theme: 'light'
            }).success
        ).toBe(false)
        expect(
            storedPreferencesSchema.safeParse({
                schemaVersion: 1,
                generationSettings: { ...defaults.generationSettings, maxTokens: 32_769 },
                theme: 'light'
            }).success
        ).toBe(false)
    })

    it('patch chấp nhận cập nhật một phần và từ chối field lạ', () => {
        expect(preferencesPatchSchema.safeParse({ theme: 'navy' }).success).toBe(true)
        expect(
            preferencesPatchSchema.safeParse({ generationSettings: { ...GENERATION_DEFAULTS } })
                .success
        ).toBe(true)
        expect(preferencesPatchSchema.safeParse({}).success).toBe(true)
        expect(preferencesPatchSchema.safeParse({ theme: 'navy', extra: 1 }).success).toBe(false)
        expect(
            preferencesPatchSchema.safeParse({
                generationSettings: { thinkingMode: 'on' }
            }).success
        ).toBe(false)
    })
})

describe('storage status schema', () => {
    it('chấp nhận status và notice hợp lệ', () => {
        const status = {
            readOnly: false,
            writeHealthy: true,
            notices: [
                { id: MESSAGE_ID, kind: 'INDEX_REBUILT', at: CREATED_AT },
                { id: SESSION_ID, kind: 'WRITE_FAILING', at: CREATED_AT }
            ]
        }

        expect(storageStatusSchema.safeParse(status).success).toBe(true)
    })

    it('từ chối kind lạ và field lạ (không lộ đường dẫn file)', () => {
        expect(
            storageStatusSchema.safeParse({
                readOnly: false,
                writeHealthy: true,
                notices: [{ id: MESSAGE_ID, kind: 'SOMETHING', at: CREATED_AT }]
            }).success
        ).toBe(false)
        expect(
            storageStatusSchema.safeParse({
                readOnly: false,
                writeHealthy: true,
                notices: [],
                filePath: 'C:\\secret\\data.json'
            }).success
        ).toBe(false)
    })

    it('payload dismiss chỉ nhận mảng UUID có giới hạn', () => {
        expect(storageDismissRequestSchema.safeParse({ notices: [MESSAGE_ID] }).success).toBe(true)
        expect(storageDismissRequestSchema.safeParse({ notices: ['x'] }).success).toBe(false)
        expect(storageDismissRequestSchema.safeParse({ notices: [] }).success).toBe(true)
        expect(storageDismissRequestSchema.safeParse({}).success).toBe(false)
        expect(
            storageDismissRequestSchema.safeParse({
                notices: Array.from(
                    { length: STORAGE_LIMITS.maxStorageNotices + 1 },
                    () => MESSAGE_ID
                )
            }).success
        ).toBe(false)
    })
})
