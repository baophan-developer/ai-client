import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { AppError, Result } from '@/shared/types/result'
import { CREDENTIAL_FILE_NAME } from '@main/services/security/credential.constants'
import {
    createCredentialService,
    credentialFilePath,
    type CredentialService
} from '@main/services/security/credential.service'
import { createFakeEncryption } from '../mocks/credential-encryption'

const API_KEY = 'nvapi-test-key-1234567890'
const OTHER_API_KEY = 'nvapi-replacement-key-987654321'

/** Lấy `data` của Result thành công, ném lỗi kèm mã lỗi nếu thất bại. */
function expectOk<T>(result: Result<T>): T {
    if (!result.ok) throw new Error(`Mong đợi thành công nhưng nhận lỗi ${result.error.code}`)
    return result.data
}

/** Lấy `error` của Result thất bại, ném lỗi nếu lại thành công. */
function expectFail<T>(result: Result<T>): AppError {
    if (result.ok) throw new Error('Mong đợi thất bại nhưng lại thành công')
    return result.error
}

describe('credential service (ghi đĩa thật trong thư mục tạm)', () => {
    let directory: string
    let filePath: string
    let service: CredentialService
    let setAvailable: (available: boolean) => void

    beforeEach(async () => {
        directory = await mkdtemp(path.join(tmpdir(), 'credential-service-'))
        filePath = credentialFilePath(directory)
        const fake = createFakeEncryption()
        setAvailable = fake.setAvailable
        service = createCredentialService({ filePath, encryption: fake.encryption })
    })

    afterEach(async () => {
        await rm(directory, { recursive: true, force: true })
    })

    it('lưu key và trả trạng thái configured', async () => {
        const status = expectOk(await service.set(API_KEY))

        expect(status.configured).toBe(true)
        expect(status.secureStorageAvailable).toBe(true)
        expect(Number.isNaN(Date.parse(status.updatedAt ?? ''))).toBe(false)
    })

    it('không ghi plaintext API Key xuống đĩa', async () => {
        expectOk(await service.set(API_KEY))

        const raw = await readFile(filePath, 'utf8')
        expect(raw).not.toContain(API_KEY)
    })

    it('không để lại file tạm sau khi ghi', async () => {
        expectOk(await service.set(API_KEY))

        expect(await readdir(directory)).toEqual([CREDENTIAL_FILE_NAME])
    })

    it('giải mã và trả đúng key qua getter nội bộ của Main', async () => {
        expectOk(await service.set(API_KEY))

        expect(expectOk(await service.getKeyForMainUse())).toBe(API_KEY)
    })

    it('thay thế key cũ khi lưu lần hai', async () => {
        expectOk(await service.set(API_KEY))
        expectOk(await service.set(OTHER_API_KEY))

        expect(expectOk(await service.getKeyForMainUse())).toBe(OTHER_API_KEY)
    })

    it('đọc lại được trạng thái và key sau khi tạo service mới (mô phỏng khởi động lại app)', async () => {
        expectOk(await service.set(API_KEY))

        const fake = createFakeEncryption()
        const restarted = createCredentialService({
            filePath,
            encryption: fake.encryption
        })

        expect((await restarted.getStatus()).configured).toBe(true)
        expect(expectOk(await restarted.getKeyForMainUse())).toBe(API_KEY)
    })

    it('xóa key và trả trạng thái chưa cấu hình', async () => {
        expectOk(await service.set(API_KEY))

        const status = expectOk(await service.clear())

        expect(status.configured).toBe(false)
        expect(await readdir(directory)).toEqual([])
    })

    it('xóa khi chưa có key vẫn thành công (idempotent)', async () => {
        const status = expectOk(await service.clear())

        expect(status.configured).toBe(false)
    })

    it('từ chối lưu và không ghi gì khi kho mã hóa an toàn không khả dụng', async () => {
        setAvailable(false)

        const error = expectFail(await service.set(API_KEY))

        expect(error.code).toBe('SECURE_STORAGE_UNAVAILABLE')
        expect(await readdir(directory)).toEqual([])
    })

    it('không giải mã được khi kho mã hóa không khả dụng', async () => {
        expectOk(await service.set(API_KEY))
        setAvailable(false)

        expect(expectFail(await service.getKeyForMainUse())).toMatchObject({
            code: 'SECURE_STORAGE_UNAVAILABLE'
        })
    })

    it('báo configured false khi file lưu bị hỏng', async () => {
        await writeFile(filePath, Buffer.from('dữ liệu rác, không giải mã được'))

        const status = await service.getStatus()

        expect(status.configured).toBe(false)
    })

    it('báo STORAGE_FAILURE khi đọc file hỏng và không ném lỗi ra ngoài', async () => {
        await writeFile(filePath, Buffer.from('dữ liệu rác, không giải mã được'))

        expect(expectFail(await service.getKeyForMainUse())).toMatchObject({
            code: 'STORAGE_FAILURE'
        })
    })

    it('cho phép ghi đè key mới sau khi file cũ hỏng', async () => {
        await writeFile(filePath, Buffer.from('dữ liệu rác, không giải mã được'))

        const status = expectOk(await service.set(API_KEY))

        expect(status.configured).toBe(true)
        expect(expectOk(await service.getKeyForMainUse())).toBe(API_KEY)
    })

    it('báo NOT_CONFIGURED khi chưa có key nào', async () => {
        expect(expectFail(await service.getKeyForMainUse())).toMatchObject({
            code: 'NOT_CONFIGURED'
        })
    })

    it('từ chối key không hợp lệ và không ghi file', async () => {
        const error = expectFail(await service.set('   '))

        expect(error.code).toBe('INVALID_INPUT')
        expect(await readdir(directory)).toEqual([])
    })

    it('trạng thái không chứa key hay trường nào suy ra từ key', async () => {
        const status = expectOk(await service.set(API_KEY))

        expect(JSON.stringify(status)).not.toContain(API_KEY)
        // Hợp đồng chỉ có 3 field: không có "masked", "last4", "length"...
        expect(Object.keys(status).sort()).toEqual([
            'configured',
            'secureStorageAvailable',
            'updatedAt'
        ])
    })

    it('message lỗi không chứa key người dùng nhập', async () => {
        const secret = `sk-${'x'.repeat(600)}`

        const error = expectFail(await service.set(secret))

        expect(error.code).toBe('INVALID_INPUT')
        expect(error.message).not.toContain(secret)
    })
})
