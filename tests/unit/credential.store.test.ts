import { beforeEach, describe, expect, it } from 'vitest'
import type { CredentialStatus } from '@/shared/types/credential'
import { useCredentialStore } from '@/features/settings/store/credential.store'
import { installMockApi } from '../mocks/api'

const API_KEY = 'nvapi-store-test-key-0001'

const CONFIGURED: CredentialStatus = {
    configured: true,
    secureStorageAvailable: true,
    updatedAt: '2026-01-02T03:04:05.000Z'
}

const NOT_CONFIGURED: CredentialStatus = { configured: false, secureStorageAvailable: true }

const SECURE_STORAGE_ERROR = {
    code: 'SECURE_STORAGE_UNAVAILABLE',
    message: 'Hệ thống không cung cấp kho lưu trữ mã hóa an toàn.'
} as const

describe('credential store', () => {
    let api: ReturnType<typeof installMockApi>

    beforeEach(() => {
        api = installMockApi()
        useCredentialStore.setState({ status: null, isLoading: false, error: null })
    })

    it('cập nhật status khi đọc trạng thái thành công', async () => {
        api.getStatus.mockResolvedValue({ ok: true, data: CONFIGURED })

        await useCredentialStore.getState().loadStatus()

        expect(useCredentialStore.getState().status).toEqual(CONFIGURED)
        expect(useCredentialStore.getState().error).toBeNull()
        expect(useCredentialStore.getState().isLoading).toBe(false)
    })

    it('ghi error khi đọc trạng thái thất bại', async () => {
        api.getStatus.mockResolvedValue({ ok: false, error: SECURE_STORAGE_ERROR })

        await useCredentialStore.getState().loadStatus()

        expect(useCredentialStore.getState().status).toBeNull()
        expect(useCredentialStore.getState().error).toMatchObject({
            code: 'SECURE_STORAGE_UNAVAILABLE'
        })
    })

    it('cập nhật status sang configured sau khi lưu key thành công', async () => {
        api.set.mockResolvedValue({ ok: true, data: CONFIGURED })

        const result = await useCredentialStore.getState().saveApiKey(API_KEY)

        expect(result.ok).toBe(true)
        expect(useCredentialStore.getState().status).toEqual(CONFIGURED)
    })

    it('gửi key đã trim tới Preload API', async () => {
        api.set.mockResolvedValue({ ok: true, data: CONFIGURED })

        await useCredentialStore.getState().saveApiKey(`  ${API_KEY}  `)

        expect(api.set).toHaveBeenCalledWith(API_KEY)
    })

    it('giữ nguyên status cũ và ghi error khi lưu thất bại', async () => {
        useCredentialStore.setState({ status: NOT_CONFIGURED, isLoading: false, error: null })
        api.set.mockResolvedValue({ ok: false, error: SECURE_STORAGE_ERROR })

        const result = await useCredentialStore.getState().saveApiKey(API_KEY)

        expect(result.ok).toBe(false)
        expect(useCredentialStore.getState().status).toEqual(NOT_CONFIGURED)
        expect(useCredentialStore.getState().error).toMatchObject({
            code: 'SECURE_STORAGE_UNAVAILABLE'
        })
    })

    it('cập nhật status về chưa cấu hình sau khi xóa key', async () => {
        useCredentialStore.setState({ status: CONFIGURED, isLoading: false, error: null })
        api.clear.mockResolvedValue({ ok: true, data: NOT_CONFIGURED })

        const result = await useCredentialStore.getState().clearApiKey()

        expect(result.ok).toBe(true)
        expect(useCredentialStore.getState().status).toEqual(NOT_CONFIGURED)
    })

    it('trả lỗi cho hook khi xóa thất bại', async () => {
        api.clear.mockResolvedValue({
            ok: false,
            error: { code: 'STORAGE_FAILURE', message: 'Không xóa được API Key.' }
        })

        const result = await useCredentialStore.getState().clearApiKey()

        expect(result.ok).toBe(false)
        expect(useCredentialStore.getState().error).toMatchObject({ code: 'STORAGE_FAILURE' })
    })

    it('không bao giờ chứa API Key trong state', async () => {
        api.getStatus.mockResolvedValue({ ok: true, data: CONFIGURED })
        api.set.mockResolvedValue({ ok: true, data: CONFIGURED })
        api.clear.mockResolvedValue({ ok: true, data: NOT_CONFIGURED })

        await useCredentialStore.getState().loadStatus()
        await useCredentialStore.getState().saveApiKey(API_KEY)
        await useCredentialStore.getState().clearApiKey()

        const serialized = JSON.stringify(useCredentialStore.getState())
        expect(serialized).not.toContain(API_KEY)
        expect(serialized).not.toContain('apiKey')
        expect(Object.keys(useCredentialStore.getState()).sort()).toEqual([
            'clearApiKey',
            'error',
            'isLoading',
            'loadStatus',
            'saveApiKey',
            'status'
        ])
    })

    it('bỏ qua lần đọc trạng thái trùng lặp khi đang tải', async () => {
        api.getStatus.mockResolvedValue({ ok: true, data: CONFIGURED })
        useCredentialStore.setState({ isLoading: true })

        await useCredentialStore.getState().loadStatus()

        expect(api.getStatus).not.toHaveBeenCalled()
    })

    it('đánh dấu isLoading trong lúc chờ Preload API', async () => {
        let resolveStatus: (value: Awaited<ReturnType<typeof api.getStatus>>) => void = () =>
            undefined
        api.getStatus.mockReturnValue(
            new Promise((resolve) => {
                resolveStatus = resolve
            })
        )

        const pending = useCredentialStore.getState().loadStatus()
        expect(useCredentialStore.getState().isLoading).toBe(true)

        resolveStatus({ ok: true, data: CONFIGURED })
        await pending

        expect(useCredentialStore.getState().isLoading).toBe(false)
    })
})
