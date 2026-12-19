import { describe, expect, it } from 'vitest'
import { SESSION_MIGRATIONS, migrateToVersion } from '@main/services/storage/storage.migrations'
import {
    attachmentIdsSchema,
    attachmentMetaSchema,
    attachmentPrepareRequestSchema,
    storedAttachmentSchema
} from '@/shared/validators/attachments.schema'
import { chatSubmitRequestSchema } from '@/shared/validators/chatIpc.schema'
import {
    SESSION_SCHEMA_VERSION,
    storedMessageSchema,
    storedSessionSchema
} from '@/shared/validators/session.schema'

const WORKSPACE_ID = '11111111-1111-4111-8111-111111111111'
const SESSION_ID = '22222222-2222-4222-8222-222222222222'
const MESSAGE_ID = '33333333-3333-4333-8333-333333333333'
const AT = '2026-01-02T03:04:05.000Z'

function storedAttachment(overrides: Record<string, unknown> = {}): Record<string, unknown> {
    return {
        workspaceId: WORKSPACE_ID,
        path: 'src/app.ts',
        name: 'app.ts',
        language: 'typescript',
        range: null,
        totalLines: 10,
        sentLines: 10,
        sizeBytes: 100,
        tokenEstimate: 25,
        redactions: { count: 1, types: ['GENERIC_SECRET'] },
        ...overrides
    }
}

function userMessage(overrides: Record<string, unknown> = {}): Record<string, unknown> {
    return {
        id: MESSAGE_ID,
        role: 'user',
        content: 'Giải thích tệp này',
        status: 'complete',
        createdAt: AT,
        ...overrides
    }
}

function sessionV2(overrides: Record<string, unknown> = {}): Record<string, unknown> {
    return {
        schemaVersion: SESSION_SCHEMA_VERSION,
        id: SESSION_ID,
        title: 'Hội thoại',
        createdAt: AT,
        updatedAt: AT,
        messages: [],
        ...overrides
    }
}

describe('F10 stored attachment metadata schema', () => {
    it('chấp nhận metadata hợp lệ (không id/contentSha256)', () => {
        expect(storedAttachmentSchema.safeParse(storedAttachment()).success).toBe(true)
        expect(
            storedAttachmentSchema.safeParse(storedAttachment({ contentSha256: 'a'.repeat(64) }))
                .success
        ).toBe(true)
    })

    it('từ chối id, contentSha256 sai, nội dung, field lạ, secret type lạ', () => {
        const invalid: Record<string, unknown>[] = [
            storedAttachment({ id: MESSAGE_ID }),
            storedAttachment({ contentSha256: 'not-a-hash' }),
            storedAttachment({ content: 'nội dung tệp' }),
            storedAttachment({ extra: true }),
            storedAttachment({ redactions: { count: 1, types: ['NOT_A_TYPE'] } }),
            storedAttachment({ sizeBytes: -1 }),
            storedAttachment({ range: { startLine: 0, endLine: 1 } }),
            storedAttachment({ workspaceId: 'not-uuid' }),
            storedAttachment({ path: '' })
        ]
        for (const candidate of invalid) {
            expect(
                storedAttachmentSchema.safeParse(candidate).success,
                JSON.stringify(candidate)
            ).toBe(false)
        }
    })

    it('attachmentMetaSchema yêu cầu id UUID + contentSha256 hợp lệ', () => {
        expect(
            attachmentMetaSchema.safeParse({
                ...storedAttachment(),
                id: MESSAGE_ID,
                contentSha256: 'b'.repeat(64)
            }).success
        ).toBe(true)
        expect(
            attachmentMetaSchema.safeParse({ ...storedAttachment(), contentSha256: 'b'.repeat(64) })
                .success
        ).toBe(false)
    })

    it('message user có attachments hợp lệ; quá 8 tệp hoặc field lạ bị từ chối', () => {
        const attachments = Array.from({ length: 8 }, (_, i) =>
            storedAttachment({ path: `f${i}.ts`, name: `f${i}.ts` })
        )
        expect(storedMessageSchema.safeParse({ ...userMessage(), attachments }).success).toBe(true)
        expect(
            storedMessageSchema.safeParse({
                ...userMessage(),
                attachments: [...attachments, storedAttachment({ path: 'f8.ts' })]
            }).success
        ).toBe(false)
        expect(
            storedMessageSchema.safeParse({
                ...userMessage(),
                attachments: [storedAttachment({ content: 'x' })]
            }).success
        ).toBe(false)
    })

    it('session schema v2 chấp nhận tin nhắn có attachments; v1 không còn hợp lệ trực tiếp', () => {
        const session = sessionV2({
            messages: [
                userMessage({ attachments: [storedAttachment()] }),
                {
                    id: '44444444-4444-4444-8444-444444444444',
                    role: 'assistant',
                    content: 'Trả lời',
                    status: 'complete',
                    createdAt: AT
                }
            ]
        })
        expect(storedSessionSchema.safeParse(session).success).toBe(true)
        expect(storedSessionSchema.safeParse({ ...session, schemaVersion: 1 }).success).toBe(false)
    })
})

describe('F10 migration v1 → v2 (fixture đóng băng của v1)', () => {
    const frozenV1 = {
        schemaVersion: 1,
        id: SESSION_ID,
        title: 'Hội thoại cũ',
        createdAt: AT,
        updatedAt: AT,
        messages: [
            {
                id: MESSAGE_ID,
                role: 'user',
                content: 'Xin chào',
                status: 'complete',
                createdAt: AT
            },
            {
                id: '44444444-4444-4444-8444-444444444444',
                role: 'assistant',
                content: 'Chào bạn',
                reasoning: 'suy luận',
                status: 'complete',
                createdAt: AT,
                finishReason: 'stop',
                usage: { promptTokens: 3, completionTokens: 4, totalTokens: 7 }
            }
        ]
    }

    it('migrate thuần đánh dấu schemaVersion 2, dữ liệu cũ giữ nguyên', () => {
        const inputSnapshot = structuredClone(frozenV1)
        const outcome = migrateToVersion(frozenV1, SESSION_SCHEMA_VERSION, SESSION_MIGRATIONS)
        expect(outcome.status).toBe('migrated')
        if (outcome.status !== 'migrated') return
        expect(outcome.value).toEqual({ ...frozenV1, schemaVersion: 2 })
        expect((outcome.value as { messages: unknown[] }).messages).toEqual(frozenV1.messages)
        expect(frozenV1).toEqual(inputSnapshot) // không mutate input
        expect(storedSessionSchema.safeParse(outcome.value).success).toBe(true)
    })

    it('file mới hơn (v3) → newer, không bị migrate ngầm', () => {
        const outcome = migrateToVersion(
            { ...frozenV1, schemaVersion: 3 },
            SESSION_SCHEMA_VERSION,
            SESSION_MIGRATIONS
        )
        expect(outcome).toEqual({ status: 'newer', version: 3 })
    })
})

describe('F10 IPC schemas', () => {
    it('attachmentIds: bounded, UUID, không trùng', () => {
        expect(attachmentIdsSchema.safeParse([]).success).toBe(true)
        expect(attachmentIdsSchema.safeParse([WORKSPACE_ID]).success).toBe(true)
        expect(attachmentIdsSchema.safeParse(['not-uuid']).success).toBe(false)
        expect(attachmentIdsSchema.safeParse([WORKSPACE_ID, WORKSPACE_ID]).success).toBe(false)
        expect(
            attachmentIdsSchema.safeParse(
                Array.from(
                    { length: 9 },
                    (_, i) => `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`
                )
            ).success
        ).toBe(false)
    })

    it('chat.submit chấp nhận attachmentIds tùy chọn, từ chối field lạ/trùng/quá số lượng', () => {
        const base = { sessionId: SESSION_ID, text: 'Xin chào' }
        expect(chatSubmitRequestSchema.safeParse(base).success).toBe(true)
        expect(
            chatSubmitRequestSchema.safeParse({ ...base, attachmentIds: [WORKSPACE_ID] }).success
        ).toBe(true)
        expect(
            chatSubmitRequestSchema.safeParse({
                ...base,
                attachmentIds: [WORKSPACE_ID, WORKSPACE_ID]
            }).success
        ).toBe(false)
        expect(chatSubmitRequestSchema.safeParse({ ...base, attachmentIds: 'nope' }).success).toBe(
            false
        )
        expect(chatSubmitRequestSchema.safeParse({ ...base, extra: true }).success).toBe(false)
    })

    it('attachments.prepare: token UUID, path bounded, range nullable/optional, strict', () => {
        const valid = {
            token: WORKSPACE_ID,
            path: 'src/app.ts',
            range: { startLine: 1, endLine: 2 }
        }
        expect(attachmentPrepareRequestSchema.safeParse(valid).success).toBe(true)
        expect(
            attachmentPrepareRequestSchema.safeParse({
                token: WORKSPACE_ID,
                path: 'a.ts',
                range: null
            }).success
        ).toBe(true)
        expect(
            attachmentPrepareRequestSchema.safeParse({ token: WORKSPACE_ID, path: 'a.ts' }).success
        ).toBe(true)
        expect(
            attachmentPrepareRequestSchema.safeParse({ token: 'bad', path: 'a.ts' }).success
        ).toBe(false)
        expect(attachmentPrepareRequestSchema.safeParse({ ...valid, content: 'x' }).success).toBe(
            false
        )
        expect(
            attachmentPrepareRequestSchema.safeParse({ ...valid, path: '/etc/passwd' }).success
        ).toBe(true) // việc từ chối đường dẫn tuyệt đối thuộc F9 confinement, schema chỉ giới hạn độ dài
    })
})
