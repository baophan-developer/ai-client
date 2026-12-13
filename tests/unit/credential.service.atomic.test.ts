import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
    createCredentialService,
    credentialFilePath,
    type CredentialService
} from '@main/services/security/credential.service'
import { createFakeEncryption, fakeEncryptedPayload } from '../mocks/credential-encryption'

const API_KEY = 'nvapi-atomic-test-key'

const fsMock = vi.hoisted(() => ({
    mkdir: vi.fn(),
    writeFile: vi.fn(),
    rename: vi.fn(),
    rm: vi.fn(),
    readFile: vi.fn(),
    stat: vi.fn()
}))

vi.mock('node:fs', () => ({ promises: fsMock }))

/** Lỗi hệ thống tối thiểu có `code`, giống lỗi thật của Node. */
function fileSystemError(code: string): Error & { code: string } {
    return Object.assign(new Error(`Lỗi file hệ thống: ${code}`), { code })
}

describe('credential service (ghi atomic, mock node:fs)', () => {
    let filePath: string
    let service: CredentialService

    beforeEach(() => {
        vi.clearAllMocks()
        fsMock.mkdir.mockResolvedValue(undefined)
        fsMock.writeFile.mockResolvedValue(undefined)
        fsMock.rename.mockResolvedValue(undefined)
        fsMock.rm.mockResolvedValue(undefined)
        fsMock.stat.mockResolvedValue({ mtime: new Date('2026-01-02T03:04:05.000Z') })
        fsMock.readFile.mockResolvedValue(fakeEncryptedPayload(API_KEY))

        filePath = credentialFilePath('D:\\userData')
        service = createCredentialService({
            filePath,
            encryption: createFakeEncryption().encryption
        })
    })

    it('ghi ra file tạm rồi rename sang file thật', async () => {
        const result = await service.set(API_KEY)

        expect(result.ok).toBe(true)
        const temporary = `${filePath}.tmp`
        expect(fsMock.writeFile).toHaveBeenCalledWith(temporary, expect.any(Buffer), {
            mode: 0o600
        })
        expect(fsMock.rename).toHaveBeenCalledWith(temporary, filePath)
        expect(fsMock.writeFile.mock.invocationCallOrder[0]).toBeLessThan(
            fsMock.rename.mock.invocationCallOrder[0]
        )
    })

    it('ghi file với quyền hạn chế và tạo thư mục nếu thiếu', async () => {
        await service.set(API_KEY)

        expect(fsMock.mkdir).toHaveBeenCalledWith('D:\\userData', {
            recursive: true,
            mode: 0o700
        })
        expect(fsMock.writeFile).toHaveBeenCalledWith(expect.any(String), expect.any(Buffer), {
            mode: 0o600
        })
    })

    it('trả STORAGE_FAILURE và dọn file tạm khi ghi thất bại', async () => {
        fsMock.writeFile.mockRejectedValue(fileSystemError('EACCES'))

        const result = await service.set(API_KEY)

        expect(result.ok).toBe(false)
        if (result.ok) return
        expect(result.error.code).toBe('STORAGE_FAILURE')
        expect(fsMock.rename).not.toHaveBeenCalled()
        expect(fsMock.rm).toHaveBeenCalledWith(`${filePath}.tmp`, { force: true })
    })

    it('không chạm đĩa khi kho mã hóa an toàn không khả dụng', async () => {
        const fake = createFakeEncryption({ available: false })
        const unavailableService = createCredentialService({
            filePath,
            encryption: fake.encryption
        })

        const result = await unavailableService.set(API_KEY)

        expect(result.ok).toBe(false)
        if (result.ok) return
        expect(result.error.code).toBe('SECURE_STORAGE_UNAVAILABLE')
        expect(fsMock.mkdir).not.toHaveBeenCalled()
        expect(fsMock.writeFile).not.toHaveBeenCalled()
        expect(fsMock.rename).not.toHaveBeenCalled()
    })

    it('không chạm đĩa khi key không hợp lệ', async () => {
        const result = await service.set('key có khoảng trắng')

        expect(result.ok).toBe(false)
        if (result.ok) return
        expect(result.error.code).toBe('INVALID_INPUT')
        expect(fsMock.writeFile).not.toHaveBeenCalled()
    })

    it('báo chưa cấu hình khi file chưa tồn tại', async () => {
        fsMock.stat.mockRejectedValue(fileSystemError('ENOENT'))

        expect(await service.getStatus()).toEqual({
            configured: false,
            secureStorageAvailable: true
        })
    })

    it('báo chưa cấu hình khi không giải mã được file đã lưu', async () => {
        fsMock.readFile.mockResolvedValue(Buffer.from('rác'))

        expect(await service.getStatus()).toMatchObject({ configured: false })
    })

    it('map lỗi đọc file (không phải ENOENT) của getter nội bộ sang STORAGE_FAILURE', async () => {
        fsMock.readFile.mockRejectedValue(fileSystemError('EIO'))

        const result = await service.getKeyForMainUse()

        expect(result.ok).toBe(false)
        if (result.ok) return
        expect(result.error.code).toBe('STORAGE_FAILURE')
    })

    it('clear vẫn thành công khi file không tồn tại', async () => {
        fsMock.stat.mockRejectedValue(fileSystemError('ENOENT'))

        const result = await service.clear()

        expect(result.ok).toBe(true)
        if (!result.ok) return
        expect(result.data.configured).toBe(false)
    })
})
