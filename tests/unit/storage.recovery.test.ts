import { mkdir, readFile, readdir, utimes, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { GENERATION_DEFAULTS } from '@/shared/constants/generation.constants'
import { STORAGE_LIMITS } from '@/shared/constants/storage.constants'
import { DEFAULT_APP_THEME } from '@/shared/constants/preferences.constants'
import {
    createDefaultPreferences,
    storedPreferencesSchema
} from '@/shared/validators/preferences.schema'
import {
    SESSION_INDEX_SCHEMA_VERSION,
    SESSION_SCHEMA_VERSION,
    type StoredSession
} from '@/shared/validators/session.schema'
import { createJsonFileStore } from '@main/services/storage/json.file-store'
import { createLogger, type Logger } from '@main/services/logger/logger.service'
import {
    createStorageRuntimeContext,
    loadStoredFile,
    loadStoredSession,
    runStorageStartup,
    type StorageRuntimeContext
} from '@main/services/storage/storage.recovery'
import { resolveStorageRoot } from '@main/services/storage/storage.paths'
import {
    createStorageStatusTracker,
    type StorageStatusTracker
} from '@main/services/storage/storage.status'
import { createTempDir, removeTempDir } from '../mocks/temp-dir'

const SESSION_A = '11111111-1111-4111-8111-111111111111'
const SESSION_B = '22222222-2222-4222-8222-222222222222'
const MESSAGE_ID = '33333333-3333-4333-8333-333333333333'
const AT = '2026-01-02T03:04:05.000Z'

const QUARANTINE_DIR = 'quarantine'

/** Fixture session hợp lệ (đóng băng thời gian để test ổn định). */
function createSession(id: string, overrides: Partial<StoredSession> = {}): StoredSession {
    return {
        schemaVersion: SESSION_SCHEMA_VERSION,
        id,
        title: `Session ${id.slice(0, 4)}`,
        createdAt: AT,
        updatedAt: AT,
        messages: [],
        ...overrides
    }
}

/** Bối cảnh test: thư mục tạm + runtime lưu trữ thật trên đĩa. */
interface Harness {
    userDataDir: string
    dataDir: string
    status: StorageStatusTracker
    context: StorageRuntimeContext
    logs: string[]
}

const tempDirs: string[] = []

afterEach(async () => {
    while (tempDirs.length > 0) {
        const dir = tempDirs.pop()
        if (dir) await removeTempDir(dir)
    }
})

async function createHarness(): Promise<Harness> {
    const userDataDir = await createTempDir()
    tempDirs.push(userDataDir)

    const dataDir = resolveStorageRoot(userDataDir)
    const logs: string[] = []
    const logger: Logger = createLogger({ sink: (_level, line) => logs.push(line) })
    const status = createStorageStatusTracker()
    const store = createJsonFileStore({ rootDir: dataDir, logger, startedAt: 0 })
    const context = createStorageRuntimeContext({ store, status, logger })

    return { userDataDir, dataDir, status, context, logs }
}

/** Đường dẫn tuyệt đối của một file trong `data/`. */
function dataPath(harness: Harness, ...segments: string[]): string {
    return path.join(harness.dataDir, ...segments)
}

/** Ghi một file JSON với thư mục cha tự tạo. */
async function seedJson(harness: Harness, relativePath: string, value: unknown): Promise<void> {
    const target = dataPath(harness, relativePath)
    await mkdir(path.dirname(target), { recursive: true })
    await writeFile(target, JSON.stringify(value, null, 2), 'utf8')
}

/** Ghi file thô (dùng để mô phỏng dữ liệu hỏng). */
async function seedRaw(harness: Harness, relativePath: string, raw: string): Promise<void> {
    const target = dataPath(harness, relativePath)
    await mkdir(path.dirname(target), { recursive: true })
    await writeFile(target, raw, 'utf8')
}

/** Đọc JSON của một file trong `data/`. */
async function readStoredJson(harness: Harness, relativePath: string): Promise<unknown> {
    return JSON.parse(await readFile(dataPath(harness, relativePath), 'utf8'))
}

/** Tên các file trong `quarantine/`. */
async function listQuarantine(harness: Harness): Promise<string[]> {
    try {
        return await readdir(dataPath(harness, QUARANTINE_DIR))
    } catch {
        return []
    }
}

describe('storage recovery', () => {
    it('khởi động lần đầu: mặc định an toàn, không có thông báo, tạo index rỗng', async () => {
        const harness = await createHarness()

        const result = await runStorageStartup(harness.context)

        expect(result.sessions).toEqual([])
        expect(result.preferences).toEqual(createDefaultPreferences())
        expect(result.indexRebuilt).toBe(false)
        expect(harness.status.snapshot().notices).toEqual([])
        expect(await readStoredJson(harness, 'sessions/index.json')).toEqual({
            schemaVersion: SESSION_INDEX_SCHEMA_VERSION,
            sessions: []
        })
    })

    it('preferences hỏng: dùng mặc định, cách ly file và báo PREFERENCES_RESET', async () => {
        const harness = await createHarness()
        await seedRaw(harness, 'preferences.json', '{"schemaVersion": 1, broken')

        const result = await runStorageStartup(harness.context)

        expect(result.preferences).toEqual(createDefaultPreferences())
        expect(result.preferences.generationSettings).toEqual({ ...GENERATION_DEFAULTS })
        expect(result.preferences.theme).toBe(DEFAULT_APP_THEME)
        expect(harness.status.snapshot().notices.map((notice) => notice.kind)).toContain(
            'PREFERENCES_RESET'
        )

        const quarantined = await listQuarantine(harness)
        expect(quarantined).toHaveLength(1)
        expect(quarantined[0]).toMatch(/^preferences\./)
        // File hỏng được giữ NGUYÊN nội dung, không bị xóa hay sửa.
        expect(await readFile(dataPath(harness, QUARANTINE_DIR, quarantined[0]), 'utf8')).toBe(
            '{"schemaVersion": 1, broken'
        )
        await expect(readFile(dataPath(harness, 'preferences.json'), 'utf8')).rejects.toThrow()
    })

    it('file session hỏng bị loại khỏi index và được cách ly (không xóa)', async () => {
        const harness = await createHarness()
        await seedRaw(harness, `sessions/${SESSION_A}.json`, '{"schemaVersion":1,"id":')

        const result = await runStorageStartup(harness.context)

        expect(result.sessions).toEqual([])
        expect(harness.status.snapshot().notices.map((notice) => notice.kind)).toContain(
            'DATA_QUARANTINED'
        )
        expect(await listQuarantine(harness)).toHaveLength(1)
    })

    it('index thiếu nhưng có session: dựng lại từ các file và báo INDEX_REBUILT', async () => {
        const harness = await createHarness()
        await seedJson(harness, `sessions/${SESSION_A}.json`, createSession(SESSION_A))
        await seedJson(harness, `sessions/${SESSION_B}.json`, createSession(SESSION_B))

        const result = await runStorageStartup(harness.context)

        expect(result.sessions.map((entry) => entry.id).sort()).toEqual([SESSION_A, SESSION_B])
        expect(result.indexRebuilt).toBe(true)
        expect(harness.status.snapshot().notices.map((notice) => notice.kind)).toContain(
            'INDEX_REBUILT'
        )

        const index = (await readStoredJson(harness, 'sessions/index.json')) as {
            sessions: Array<{ id: string }>
        }
        expect(index.sessions.map((entry) => entry.id).sort()).toEqual([SESSION_A, SESSION_B])
    })

    it('index hỏng: cách ly index, dựng lại từ file session và báo INDEX_REBUILT', async () => {
        const harness = await createHarness()
        await seedRaw(harness, 'sessions/index.json', 'not-json')
        await seedJson(harness, `sessions/${SESSION_A}.json`, createSession(SESSION_A))

        const result = await runStorageStartup(harness.context)

        expect(result.sessions.map((entry) => entry.id)).toEqual([SESSION_A])
        expect(result.indexRebuilt).toBe(true)
        expect(harness.status.snapshot().notices.map((notice) => notice.kind)).toEqual(
            expect.arrayContaining(['DATA_QUARANTINED', 'INDEX_REBUILT'])
        )
        expect((await listQuarantine(harness)).some((name) => name.startsWith('index.'))).toBe(true)
    })

    it('nhận (adopt) file session mồ côi không có trong index', async () => {
        const harness = await createHarness()
        await seedJson(harness, `sessions/${SESSION_A}.json`, createSession(SESSION_A))
        await seedJson(harness, `sessions/${SESSION_B}.json`, createSession(SESSION_B))
        await seedJson(harness, 'sessions/index.json', {
            schemaVersion: SESSION_INDEX_SCHEMA_VERSION,
            sessions: [entryOf(createSession(SESSION_A))]
        })

        const result = await runStorageStartup(harness.context)

        expect(result.sessions.map((entry) => entry.id).sort()).toEqual([SESSION_A, SESSION_B])
        expect(harness.status.snapshot().notices.map((notice) => notice.kind)).toContain(
            'INDEX_REBUILT'
        )
    })

    it('bỏ entry của index khi file session tương ứng không còn', async () => {
        const harness = await createHarness()
        await seedJson(harness, `sessions/${SESSION_A}.json`, createSession(SESSION_A))
        await seedJson(harness, 'sessions/index.json', {
            schemaVersion: SESSION_INDEX_SCHEMA_VERSION,
            sessions: [entryOf(createSession(SESSION_A)), entryOf(createSession(SESSION_B))]
        })

        const result = await runStorageStartup(harness.context)

        expect(result.sessions.map((entry) => entry.id)).toEqual([SESSION_A])
        expect(harness.status.snapshot().notices.map((notice) => notice.kind)).toContain(
            'INDEX_REBUILT'
        )
    })

    it('chuyển tin nhắn streaming thành interrupted và ghi lại khi khởi động', async () => {
        const harness = await createHarness()
        const streamingSession = createSession(SESSION_A, {
            messages: [
                {
                    id: MESSAGE_ID,
                    role: 'assistant',
                    content: 'Một nửa câu trả lời',
                    reasoning: 'Suy nghĩ dở',
                    status: 'streaming',
                    createdAt: AT
                }
            ]
        })
        await seedJson(harness, `sessions/${SESSION_A}.json`, streamingSession)

        await runStorageStartup(harness.context)

        const stored = (await readStoredJson(
            harness,
            `sessions/${SESSION_A}.json`
        )) as StoredSession
        expect(stored.messages[0].status).toBe('interrupted')
        expect(stored.messages[0].content).toBe('Một nửa câu trả lời')
        expect(stored.messages[0].reasoning).toBe('Suy nghĩ dở')
    })

    it('preferences của phiên bản mới hơn: chỉ đọc, không ghi đè, không cách ly', async () => {
        const harness = await createHarness()
        const newer = {
            schemaVersion: 99,
            generationSettings: { ...GENERATION_DEFAULTS, maxTokens: 512 },
            theme: 'navy'
        }
        await seedJson(harness, 'preferences.json', newer)

        const result = await runStorageStartup(harness.context)

        expect(result.preferences).toEqual(createDefaultPreferences())
        expect(harness.status.snapshot().readOnly).toBe(true)
        expect(harness.status.snapshot().notices.map((notice) => notice.kind)).toContain(
            'NEWER_VERSION_READ_ONLY'
        )
        expect(await listQuarantine(harness)).toEqual([])
        expect(await readStoredJson(harness, 'preferences.json')).toEqual(newer)
    })

    it('file session của phiên bản mới hơn: giữ entry, không ghi đè, không cách ly', async () => {
        const harness = await createHarness()
        const newerSession = { ...createSession(SESSION_A), schemaVersion: 99 }
        await seedJson(harness, `sessions/${SESSION_A}.json`, newerSession)
        await seedJson(harness, 'sessions/index.json', {
            schemaVersion: SESSION_INDEX_SCHEMA_VERSION,
            sessions: [entryOf(createSession(SESSION_A))]
        })

        const result = await runStorageStartup(harness.context)

        expect(result.sessions.map((entry) => entry.id)).toEqual([SESSION_A])
        expect(harness.status.snapshot().readOnly).toBe(true)
        expect(await readStoredJson(harness, `sessions/${SESSION_A}.json`)).toEqual(newerSession)
        expect(await listQuarantine(harness)).toEqual([])
    })

    it('migration thành công: sao lưu nguyên trạng vào quarantine trước khi ghi bản mới', async () => {
        const harness = await createHarness()
        const legacy = {
            schemaVersion: 0,
            generationSettings: { ...GENERATION_DEFAULTS, maxTokens: 777 },
            theme: 'navy'
        }
        await seedJson(harness, 'preferences.json', legacy)

        const outcome = await loadStoredFile(harness.context, {
            key: 'preferences.json',
            label: 'preferences',
            schema: storedPreferencesSchema,
            migrations: [
                {
                    from: 0,
                    to: 1,
                    migrate: (input) => ({ ...(input as object), schemaVersion: 1 })
                }
            ],
            targetVersion: 1,
            maxBytes: 64 * 1024
        })

        expect(outcome.status).toBe('ok')
        expect(
            (await readStoredJson(harness, 'preferences.json')) as { schemaVersion: number }
        ).toMatchObject({ schemaVersion: 1 })

        const quarantined = await listQuarantine(harness)
        expect(quarantined).toHaveLength(1)
        expect(quarantined[0]).toMatch(/^preferences\.v0\.backup\./)
        expect(await readFile(dataPath(harness, QUARANTINE_DIR, quarantined[0]), 'utf8')).toContain(
            '"schemaVersion": 0'
        )
        expect(harness.status.snapshot().notices.map((notice) => notice.kind)).toContain(
            'DATA_RECOVERED'
        )
    })

    it('migration lỗi: giữ nguyên file gốc tại chỗ và không cách ly', async () => {
        const harness = await createHarness()
        const legacy = {
            schemaVersion: 0,
            generationSettings: { ...GENERATION_DEFAULTS },
            theme: 'light'
        }
        await seedJson(harness, 'preferences.json', legacy)

        const outcome = await loadStoredFile(harness.context, {
            key: 'preferences.json',
            label: 'preferences',
            schema: storedPreferencesSchema,
            migrations: [
                {
                    from: 0,
                    to: 1,
                    migrate: () => {
                        throw new Error('migration nổ')
                    }
                }
            ],
            targetVersion: 1,
            maxBytes: 64 * 1024
        })

        expect(outcome).toEqual({ status: 'invalid', reason: 'MIGRATION_FAILED' })
        expect(await readStoredJson(harness, 'preferences.json')).toEqual(legacy)
        expect(await listQuarantine(harness)).toEqual([])
    })

    it('dọn quarantine theo hạn mức, giữ lại file vừa cách ly', async () => {
        const harness = await createHarness()

        await mkdir(dataPath(harness, QUARANTINE_DIR), { recursive: true })
        const now = Date.now()
        for (let index = 0; index < STORAGE_LIMITS.maxQuarantineFiles + 4; index += 1) {
            const name = `old-${String(index).padStart(2, '0')}.json`
            const target = dataPath(harness, QUARANTINE_DIR, name)
            await writeFile(target, '{}', 'utf8')
            const stamp = new Date(now - (index + 1) * 60_000)
            await utimes(target, stamp, stamp)
        }

        await seedRaw(harness, `sessions/${SESSION_A}.json`, '{"schemaVersion":1,')

        await runStorageStartup(harness.context)

        const quarantined = await listQuarantine(harness)
        expect(quarantined).toHaveLength(STORAGE_LIMITS.maxQuarantineFiles)
        expect(quarantined.some((name) => name.startsWith(`session-${SESSION_A}.`))).toBe(true)
    })

    it('khởi động luôn hoàn tất và trạng thái trả ra hợp lệ dù dữ liệu rác', async () => {
        const harness = await createHarness()
        await seedRaw(harness, 'sessions/index.json', '\u0000\u0001rác')
        await seedRaw(harness, 'sessions/notes.txt', 'không phải session')
        await seedRaw(harness, 'sessions/aaaaaaaa-1111-4111-8111-111111111111.json', '[]')
        await seedRaw(harness, 'preferences.json', 'null')

        const result = await runStorageStartup(harness.context)

        expect(result.sessions).toEqual([])
        expect(harness.status.snapshot()).toMatchObject({
            readOnly: false,
            writeHealthy: true
        })
        expect(Array.isArray(harness.status.snapshot().notices)).toBe(true)
        // Lỗi/log không được chứa nội dung file.
        expect(harness.logs.join('\n')).not.toContain('không phải session')
    })

    it('loadStoredSession trả null-style outcome khi file không tồn tại', async () => {
        const harness = await createHarness()

        const outcome = await loadStoredSession(harness.context, SESSION_A)

        expect(outcome).toEqual({ status: 'missing' })
    })

    it('loadStoredSession từ chối file có id khác tên file', async () => {
        const harness = await createHarness()
        await seedJson(harness, `sessions/${SESSION_A}.json`, createSession(SESSION_B))

        const outcome = await loadStoredSession(harness.context, SESSION_A)

        expect(outcome).toEqual({ status: 'invalid', reason: 'ID_MISMATCH' })
        expect(await listQuarantine(harness)).toHaveLength(1)
    })
})

/** Entry index suy ra từ session (dùng cho fixture). */
function entryOf(session: StoredSession): {
    id: string
    title: string
    createdAt: string
    updatedAt: string
    messageCount: number
} {
    return {
        id: session.id,
        title: session.title,
        createdAt: session.createdAt,
        updatedAt: session.updatedAt,
        messageCount: session.messages.length
    }
}
