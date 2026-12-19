import { mkdtempSync, existsSync, readFileSync, rmSync, writeFileSync, mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { createJsonFileStore } from '@main/services/storage/json.file-store'
import { createStorageStatusTracker } from '@main/services/storage/storage.status'
import { createConsentService } from '@main/services/attachments/consent.service'
import { silentLogger } from '@main/services/logger/logger.service'
import {
    ATTACHMENT_CONSENT_FILE_KEY,
    ATTACHMENT_CONSENT_SCHEMA_VERSION,
    ATTACHMENT_CONSENT_TEXT_VERSION
} from '@/shared/constants/attachments.constants'
import { storedConsentSchema } from '@main/services/attachments/consent.service'

const temps: string[] = []

function makeTemp(): string {
    const dir = mkdtempSync(path.join(tmpdir(), 'f10-consent-'))
    temps.push(dir)
    return dir
}

afterEach(() => {
    while (temps.length > 0) {
        const dir = temps.pop()
        if (dir) rmSync(dir, { recursive: true, force: true })
    }
})

const NOW = Date.parse('2026-01-02T03:04:05.000Z')

function makeService(rootDir: string): {
    service: ReturnType<typeof createConsentService>
    store: ReturnType<typeof createJsonFileStore>
    status: ReturnType<typeof createStorageStatusTracker>
} {
    const store = createJsonFileStore({ rootDir, logger: silentLogger })
    const status = createStorageStatusTracker()
    const service = createConsentService({ store, status, logger: silentLogger, now: () => NOW })
    return { service, store, status }
}

describe('F10 consent record (file riêng, F4 atomic/quarantine)', () => {
    it('chưa có file → chưa đồng ý; grant ghi đúng schema; service mới đọc lại được', async () => {
        const dir = makeTemp()
        const first = makeService(dir)
        await first.service.initialize()
        expect(first.service.getStatus()).toEqual({
            consented: false,
            textVersion: ATTACHMENT_CONSENT_TEXT_VERSION
        })

        const granted = await first.service.grant()
        expect(granted.ok).toBe(true)
        if (!granted.ok) return
        expect(granted.data).toEqual({
            consentedAt: '2026-01-02T03:04:05.000Z',
            textVersion: ATTACHMENT_CONSENT_TEXT_VERSION
        })
        expect(first.service.hasValidConsent()).toBe(true)

        const file = path.join(dir, ATTACHMENT_CONSENT_FILE_KEY)
        expect(existsSync(file)).toBe(true)
        const raw = JSON.parse(readFileSync(file, 'utf8')) as Record<string, unknown>
        expect(raw).toEqual({
            schemaVersion: ATTACHMENT_CONSENT_SCHEMA_VERSION,
            textVersion: ATTACHMENT_CONSENT_TEXT_VERSION,
            consentedAt: '2026-01-02T03:04:05.000Z'
        })
        // File chỉ có ba trường metadata đồng ý — không có nội dung tệp.
        expect(Object.keys(raw).sort()).toEqual(['consentedAt', 'schemaVersion', 'textVersion'])

        const second = makeService(dir)
        await second.service.initialize()
        expect(second.service.hasValidConsent()).toBe(true)
        expect(second.service.getStatus()).toEqual({
            consented: true,
            consentedAt: granted.data.consentedAt,
            textVersion: ATTACHMENT_CONSENT_TEXT_VERSION
        })
    })

    it('textVersion khác hiện tại → không tính là đồng ý (sẽ hỏi lại)', async () => {
        const dir = makeTemp()
        writeFileSync(
            path.join(dir, ATTACHMENT_CONSENT_FILE_KEY),
            JSON.stringify({
                schemaVersion: ATTACHMENT_CONSENT_SCHEMA_VERSION,
                textVersion: ATTACHMENT_CONSENT_TEXT_VERSION + 1,
                consentedAt: '2026-01-02T03:04:05.000Z'
            }),
            'utf8'
        )
        const { service } = makeService(dir)
        await service.initialize()
        expect(service.hasValidConsent()).toBe(false)
        expect(service.getStatus().consented).toBe(false)
    })

    it('file hỏng bị cách ly (quarantine), không crash', async () => {
        const dir = makeTemp()
        writeFileSync(path.join(dir, ATTACHMENT_CONSENT_FILE_KEY), '{not-json', 'utf8')
        const { service } = makeService(dir)
        await service.initialize()
        expect(service.hasValidConsent()).toBe(false)
        expect(existsSync(path.join(dir, ATTACHMENT_CONSENT_FILE_KEY))).toBe(false)
        const quarantineDir = path.join(dir, 'quarantine')
        const files = existsSync(quarantineDir) ? readFileSync : null
        expect(files).not.toBeNull()
        expect(existsSync(quarantineDir)).toBe(true)
    })

    it('schema sai bị từ chối', () => {
        expect(
            storedConsentSchema.safeParse({
                schemaVersion: 1,
                textVersion: 1,
                consentedAt: 'not-a-date'
            }).success
        ).toBe(false)
        expect(
            storedConsentSchema.safeParse({
                schemaVersion: 1,
                textVersion: 1,
                consentedAt: '2026-01-02T03:04:05.000Z',
                content: 'secret'
            }).success
        ).toBe(false)
    })

    it('reset xóa file và trạng thái; grant lại hoạt động', async () => {
        const dir = makeTemp()
        const { service } = makeService(dir)
        await service.initialize()
        expect((await service.grant()).ok).toBe(true)
        expect((await service.reset()).ok).toBe(true)
        expect(service.hasValidConsent()).toBe(false)
        expect(existsSync(path.join(dir, ATTACHMENT_CONSENT_FILE_KEY))).toBe(false)
        const restarted = makeService(dir)
        await restarted.service.initialize()
        expect(restarted.service.hasValidConsent()).toBe(false)
        expect((await service.grant()).ok).toBe(true)
    })

    it('file của phiên bản schema mới hơn → không đồng ý, không ghi đè (read-only)', async () => {
        const dir = makeTemp()
        const file = path.join(dir, ATTACHMENT_CONSENT_FILE_KEY)
        writeFileSync(
            file,
            JSON.stringify({
                schemaVersion: ATTACHMENT_CONSENT_SCHEMA_VERSION + 1,
                textVersion: ATTACHMENT_CONSENT_TEXT_VERSION,
                consentedAt: '2026-01-02T03:04:05.000Z'
            }),
            'utf8'
        )
        const before = readFileSync(file, 'utf8')
        const { service } = makeService(dir)
        await service.initialize()
        expect(service.hasValidConsent()).toBe(false)
        const grant = await service.grant()
        expect(grant).toMatchObject({ ok: false, error: { code: 'STORAGE_READ_ONLY' } })
        expect(readFileSync(file, 'utf8')).toBe(before)
        void mkdirSync
    })
})
