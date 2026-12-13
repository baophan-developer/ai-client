import { readFile, readdir } from 'node:fs/promises'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { GENERATION_DEFAULTS } from '@/shared/constants/generation.constants'
import { createDefaultPreferences } from '@/shared/validators/preferences.schema'
import { FakeStorageFs } from '../mocks/storage-fs'
import { createTempDir, removeTempDir } from '../mocks/temp-dir'
import {
    createPreferencesService,
    type PreferencesService
} from '@main/services/storage/preferences.service'
import { createJsonFileStore } from '@main/services/storage/json.file-store'
import { silentLogger } from '@main/services/logger/logger.service'
import { resolveStorageRoot } from '@main/services/storage/storage.paths'
import {
    createStorageStatusTracker,
    type StorageStatusTracker
} from '@main/services/storage/storage.status'

const PREFERENCES_KEY = 'preferences.json'

interface PreferencesHarness {
    dataDir: string
    service: PreferencesService
    status: StorageStatusTracker
    writeCount: () => number
}

const tempDirs: string[] = []

afterEach(async () => {
    vi.useRealTimers()
    while (tempDirs.length > 0) {
        const dir = tempDirs.pop()
        if (dir) await removeTempDir(dir)
    }
})

async function createHarness(): Promise<PreferencesHarness> {
    const userDataDir = await createTempDir()
    tempDirs.push(userDataDir)

    const dataDir = resolveStorageRoot(userDataDir)
    const status = createStorageStatusTracker()
    const store = createJsonFileStore({ rootDir: dataDir, logger: silentLogger, startedAt: 0 })
    const service = createPreferencesService({
        store,
        status,
        logger: silentLogger,
        debounceMs: 10,
        maxWaitMs: 40
    })
    service.initialize(createDefaultPreferences())

    const writeSpy = vi.spyOn(store, 'writeJson')

    return {
        dataDir,
        service,
        status,
        writeCount: () => writeSpy.mock.calls.filter(([key]) => key === PREFERENCES_KEY).length
    }
}

/** Đọc file preferences đã ghi (hoặc `null` nếu chưa có). */
async function readStoredPreferences(
    harness: PreferencesHarness
): Promise<Record<string, unknown> | null> {
    try {
        const raw = await readFile(path.join(harness.dataDir, PREFERENCES_KEY), 'utf8')
        return JSON.parse(raw) as Record<string, unknown>
    } catch {
        return null
    }
}

describe('preferences service', () => {
    beforeEach(() => {
        vi.useFakeTimers()
    })

    it('trả mặc định khi chưa có thay đổi nào', async () => {
        const harness = await createHarness()

        expect(harness.service.get()).toEqual(createDefaultPreferences())
        expect(await readStoredPreferences(harness)).toBeNull()
    })

    it('cập nhật theme: ghi preferences đầy đủ và giữ Generation settings', async () => {
        const harness = await createHarness()

        const pending = harness.service.update({ theme: 'navy' })
        await vi.advanceTimersByTimeAsync(10)
        const result = await pending

        expect(result.ok).toBe(true)
        if (!result.ok) return
        expect(result.data.theme).toBe('navy')
        expect(result.data.generationSettings).toEqual({ ...GENERATION_DEFAULTS })
        expect(await readStoredPreferences(harness)).toMatchObject({
            schemaVersion: 1,
            theme: 'navy',
            generationSettings: { ...GENERATION_DEFAULTS }
        })
    })

    it('cập nhật Generation settings: giữ theme hiện tại', async () => {
        const harness = await createHarness()
        const first = harness.service.update({ theme: 'navy' })
        await vi.advanceTimersByTimeAsync(10)
        await first

        const pending = harness.service.update({
            generationSettings: { thinkingMode: 'off', temperature: 0.5, topP: 0.7, maxTokens: 512 }
        })
        await vi.advanceTimersByTimeAsync(10)
        const result = await pending

        expect(result.ok).toBe(true)
        if (!result.ok) return
        expect(result.data.theme).toBe('navy')
        expect(result.data.generationSettings.maxTokens).toBe(512)
    })

    it('gộp hai lần cập nhật trong cùng một cửa sổ debounce thành một lần ghi', async () => {
        const harness = await createHarness()

        const first = harness.service.update({ theme: 'navy' })
        const second = harness.service.update({ theme: 'light' })
        await vi.advanceTimersByTimeAsync(10)

        const results = await Promise.all([first, second])

        expect(results.every((result) => result.ok)).toBe(true)
        expect(harness.writeCount()).toBe(1)
        expect(await readStoredPreferences(harness)).toMatchObject({ theme: 'light' })
    })

    it('từ chối payload sai và KHÔNG chạm đĩa', async () => {
        const harness = await createHarness()

        const invalidPatches: unknown[] = [
            { theme: 'purple' },
            { theme: 'navy', extra: 1 },
            { generationSettings: { ...GENERATION_DEFAULTS, temperature: 2 } },
            { generationSettings: { ...GENERATION_DEFAULTS, maxTokens: 32_769 } },
            { generationSettings: { ...GENERATION_DEFAULTS, maxTokens: 1.5 } },
            { generationSettings: { thinkingMode: 'on' } },
            'not-an-object'
        ]

        for (const patch of invalidPatches) {
            const result = await harness.service.update(patch as never)
            expect(result).toMatchObject({ ok: false, error: { code: 'INVALID_INPUT' } })
        }

        await vi.advanceTimersByTimeAsync(10)
        expect(harness.writeCount()).toBe(0)
        expect(await readStoredPreferences(harness)).toBeNull()
        expect(harness.service.get()).toEqual(createDefaultPreferences())
    })

    it('không ghi đĩa khi patch không thay đổi giá trị', async () => {
        const harness = await createHarness()

        const result = await harness.service.update({ theme: 'light' })
        await vi.advanceTimersByTimeAsync(10)

        expect(result.ok).toBe(true)
        expect(harness.writeCount()).toBe(0)
    })

    it('trả STORAGE_READ_ONLY và không ghi khi file thuộc phiên bản mới hơn', async () => {
        const harness = await createHarness()
        harness.status.markReadOnly(PREFERENCES_KEY)

        const result = await harness.service.update({ theme: 'navy' })
        await vi.advanceTimersByTimeAsync(10)

        expect(result).toMatchObject({ ok: false, error: { code: 'STORAGE_READ_ONLY' } })
        expect(harness.writeCount()).toBe(0)
    })

    it('flushAll ghi phần đang chờ và hoàn tất lời gọi update', async () => {
        const harness = await createHarness()

        const pending = harness.service.update({ theme: 'navy' })
        await harness.service.flushAll()

        expect((await pending).ok).toBe(true)
        expect(await readStoredPreferences(harness)).toMatchObject({ theme: 'navy' })
    })

    it('ghi lỗi: trả STORAGE_WRITE_FAILED nhưng giữ giá trị trong bộ nhớ', async () => {
        const fakeFs = new FakeStorageFs()
        const dataDir = path.resolve('fake-preferences-root')
        const status = createStorageStatusTracker()
        const store = createJsonFileStore({
            rootDir: dataDir,
            fs: fakeFs,
            logger: silentLogger,
            startedAt: 0,
            onWriteFailure: (reason, key) => status.markWriteFailure(reason, key),
            onWriteSuccess: (key) => status.markWriteSuccess(key)
        })
        const service = createPreferencesService({
            store,
            status,
            logger: silentLogger,
            debounceMs: 10,
            maxWaitMs: 40
        })
        service.initialize(createDefaultPreferences())

        fakeFs.writeFailure = 'ENOSPC'
        const pending = service.update({ theme: 'navy' })
        await vi.advanceTimersByTimeAsync(10)
        const result = await pending

        expect(result).toMatchObject({ ok: false, error: { code: 'STORAGE_WRITE_FAILED' } })
        expect(service.get().theme).toBe('navy')
        expect(status.snapshot().writeHealthy).toBe(false)
    })

    it('không tạo file tạm hay file lạ sau các lần cập nhật', async () => {
        const harness = await createHarness()
        const pending = harness.service.update({ theme: 'navy' })
        await vi.advanceTimersByTimeAsync(10)
        await pending

        const files = await readdir(harness.dataDir)

        expect(files).toEqual([PREFERENCES_KEY])
    })
})
