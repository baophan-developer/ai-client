import { mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { createStorageRuntime } from '@main/services/storage/storage.provider'
import { resolveStorageRoot } from '@main/services/storage/storage.paths'
import { silentLogger } from '@main/services/logger/logger.service'
import { createTempDir, removeTempDir } from '../mocks/temp-dir'

const SESSION_ID = '11111111-1111-4111-8111-111111111111'
const AT = '2026-01-02T03:04:05.000Z'

const tempDirs: string[] = []

afterEach(async () => {
    while (tempDirs.length > 0) {
        const dir = tempDirs.pop()
        if (dir) await removeTempDir(dir)
    }
})

/** Tạo một file session hợp lệ trong thư mục dữ liệu. */
async function seedSession(userDataDir: string): Promise<void> {
    const sessionsDir = path.join(resolveStorageRoot(userDataDir), 'sessions')
    await mkdir(sessionsDir, { recursive: true })
    await writeFile(
        path.join(sessionsDir, `${SESSION_ID}.json`),
        JSON.stringify({
            schemaVersion: 1,
            id: SESSION_ID,
            title: 'Session có sẵn',
            createdAt: AT,
            updatedAt: AT,
            messages: []
        }),
        'utf8'
    )
}

describe('storage runtime (hook cho F5)', () => {
    it('báo index đã được dựng lại khi khởi động mà thiếu index nhưng có session', async () => {
        const userDataDir = await createTempDir()
        tempDirs.push(userDataDir)
        await seedSession(userDataDir)

        const runtime = createStorageRuntime(userDataDir, silentLogger)
        await runtime.initialize()

        expect(runtime.isInitialized()).toBe(true)
        expect(runtime.wasIndexRebuiltAtStartup()).toBe(true)
        expect(runtime.repository.listSessions().map((entry) => entry.id)).toEqual([SESSION_ID])
    })

    it('không báo dựng lại index ở lần chạy đầu tiên hoàn toàn trống', async () => {
        const userDataDir = await createTempDir()
        tempDirs.push(userDataDir)

        const runtime = createStorageRuntime(userDataDir, silentLogger)
        await runtime.initialize()

        expect(runtime.wasIndexRebuiltAtStartup()).toBe(false)
        await expect(runtime.flushAll()).resolves.toBeUndefined()
    })
})
