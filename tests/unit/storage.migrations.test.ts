import { describe, expect, it } from 'vitest'
import {
    migrateToVersion,
    readSchemaVersion,
    type MigrationStep
} from '@main/services/storage/storage.migrations'

/**
 * Fixture đóng băng (không dùng Date.now) để test migration ổn định vĩnh viễn.
 *
 * Đây là migration MẪU chỉ tồn tại trong test: v0 -> v1 thêm `status` cho tin nhắn "legacy".
 */
const FROZEN_V0 = Object.freeze({
    schemaVersion: 0,
    id: '3fa85f64-5717-4562-b3fc-2c963f66afa6',
    title: 'Cuộc trò chuyện cũ',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    messages: Object.freeze([
        Object.freeze({
            id: 'a2b0d0e0-1111-4222-8333-444455556666',
            role: 'user',
            content: 'Xin chào',
            createdAt: '2026-01-01T00:00:00.000Z'
        })
    ])
})

/** Bước mẫu: thêm `status: 'complete'` cho mọi tin nhắn và nâng version. */
const V0_TO_V1: MigrationStep = {
    from: 0,
    to: 1,
    migrate: (input) => {
        const value = input as { messages: Array<Record<string, unknown>> }
        return {
            ...(input as Record<string, unknown>),
            schemaVersion: 1,
            messages: value.messages.map((message) => ({ ...message, status: 'complete' }))
        }
    }
}

describe('storage migrations', () => {
    it('đọc schemaVersion và từ chối giá trị không hợp lệ', () => {
        expect(readSchemaVersion({ schemaVersion: 1 })).toBe(1)
        expect(readSchemaVersion({ schemaVersion: 0 })).toBe(0)
        expect(readSchemaVersion({ schemaVersion: '1' })).toBeNull()
        expect(readSchemaVersion({ schemaVersion: 1.5 })).toBeNull()
        expect(readSchemaVersion({})).toBeNull()
        expect(readSchemaVersion(null)).toBeNull()
        expect(readSchemaVersion([])).toBeNull()
    })

    it('trả nguyên dữ liệu khi đã đúng version hiện tại', () => {
        const outcome = migrateToVersion({ schemaVersion: 1, value: 'x' }, 1, [V0_TO_V1])

        expect(outcome).toEqual({ status: 'current', value: { schemaVersion: 1, value: 'x' } })
    })

    it('chạy bước migration và trả fromVersion', () => {
        const outcome = migrateToVersion(FROZEN_V0, 1, [V0_TO_V1])

        expect(outcome.status).toBe('migrated')
        if (outcome.status !== 'migrated') return
        expect(outcome.fromVersion).toBe(0)
        expect(outcome.value).toMatchObject({
            schemaVersion: 1,
            messages: [{ content: 'Xin chào', status: 'complete' }]
        })
    })

    it('không sửa fixture gốc (migration là hàm thuần)', () => {
        migrateToVersion(FROZEN_V0, 1, [V0_TO_V1])

        expect(FROZEN_V0.schemaVersion).toBe(0)
        expect(FROZEN_V0.messages[0]).not.toHaveProperty('status')
    })

    it('chạy được chuỗi nhiều bước từ version cũ nhất', () => {
        const steps: MigrationStep[] = [
            {
                from: 0,
                to: 1,
                migrate: (input) => ({ ...(input as object), schemaVersion: 1, step1: true })
            },
            {
                from: 1,
                to: 2,
                migrate: (input) => ({ ...(input as object), schemaVersion: 2, step2: true })
            }
        ]

        const outcome = migrateToVersion({ schemaVersion: 0 }, 2, steps)

        expect(outcome).toMatchObject({
            status: 'migrated',
            value: { schemaVersion: 2, step1: true, step2: true }
        })
    })

    it('coi file của version mới hơn là "newer" và không chạm dữ liệu', () => {
        const source = { schemaVersion: 99, keep: true }
        const outcome = migrateToVersion(source, 1, [V0_TO_V1])

        expect(outcome).toEqual({ status: 'newer', version: 99 })
        expect(source).toEqual({ schemaVersion: 99, keep: true })
    })

    it('báo lỗi khi thiếu schemaVersion', () => {
        expect(migrateToVersion({ id: 'x' }, 1, [V0_TO_V1])).toEqual({
            status: 'invalid',
            reason: 'MISSING_VERSION'
        })
    })

    it('báo lỗi khi không có đường migrate', () => {
        expect(migrateToVersion({ schemaVersion: 0 }, 1, [])).toEqual({
            status: 'invalid',
            reason: 'NO_PATH'
        })
    })

    it('báo lỗi và không trả dữ liệu nửa vời khi một bước migrate ném lỗi', () => {
        const broken: MigrationStep = {
            from: 0,
            to: 1,
            migrate: () => {
                throw new Error('boom')
            }
        }

        expect(migrateToVersion({ schemaVersion: 0 }, 1, [broken])).toEqual({
            status: 'invalid',
            reason: 'MIGRATION_FAILED'
        })
    })

    it('báo lỗi khi một bước migrate quên nâng schemaVersion', () => {
        const wrongStep: MigrationStep = {
            from: 0,
            to: 1,
            migrate: (input) => ({ ...(input as object) })
        }

        expect(migrateToVersion({ schemaVersion: 0 }, 1, [wrongStep])).toEqual({
            status: 'invalid',
            reason: 'MIGRATION_FAILED'
        })
    })
})
