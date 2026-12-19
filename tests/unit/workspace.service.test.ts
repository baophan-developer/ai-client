import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { randomUUID } from 'node:crypto'
import { afterEach, describe, expect, it } from 'vitest'
import { createLogger, silentLogger } from '@main/services/logger/logger.service'
import {
    createWorkspaceService,
    type WorkspaceService
} from '@main/services/workspace/workspace.service'
import { resolveStorageRoot } from '@main/services/storage/storage.paths'
import { createTempDir, removeTempDir } from '../mocks/temp-dir'

const tempDirs: string[] = []

afterEach(async () => {
    while (tempDirs.length > 0) {
        const dir = tempDirs.pop()
        if (dir) await removeTempDir(dir)
    }
})

async function makeTempDir(prefix = 'dsh-f9-service-'): Promise<string> {
    const dir = await createTempDir(prefix)
    tempDirs.push(dir)
    return dir
}

interface Harness {
    base: string
    userDataDir: string
    homeDir: string
    service: WorkspaceService
    ids: string[]
    advanceClock: (ms: number) => void
}

async function createHarness(
    options: { sameBase?: string; ids?: string[] } = {}
): Promise<Harness> {
    const base = options.sameBase ?? (await makeTempDir())
    const userDataDir = path.join(base, 'userData')
    const homeDir = path.join(base, 'home')
    if (!options.sameBase) {
        await mkdir(userDataDir, { recursive: true })
        await mkdir(homeDir, { recursive: true })
    } else {
        await mkdir(userDataDir, { recursive: true })
        await mkdir(homeDir, { recursive: true })
    }

    let clock = Date.parse('2026-01-02T03:04:05.000Z')
    let idIndex = 0
    const ids = options.ids ?? Array.from({ length: 30 }, () => randomUUID())
    const service = createWorkspaceService({
        userDataDir,
        homeDir,
        systemDirs: [],
        logger: silentLogger,
        now: () => clock,
        createId: () => {
            const value = ids[idIndex] ?? randomUUID()
            idIndex += 1
            return value
        }
    })
    return {
        base,
        userDataDir,
        homeDir,
        service,
        ids,
        advanceClock: (ms) => {
            clock += ms
        }
    }
}

describe('workspace service (F9)', () => {
    it('mở workspace, token đổi mỗi lần mở, id ổn định, stale token bị từ chối', async () => {
        const harness = await createHarness()
        const root = path.join(harness.base, 'projectA')
        await mkdir(root)
        await writeFile(path.join(root, 'a.txt'), 'abc')
        await mkdir(path.join(root, '.git'))
        await writeFile(path.join(root, '.git', 'HEAD'), 'ref: refs/heads/main\n')

        await harness.service.initialize()
        expect(harness.service.getCurrent()).toEqual({ ok: true, data: { workspace: null } })

        const first = await harness.service.openPath(root)
        expect(first.ok).toBe(true)
        if (!first.ok) return
        const firstInfo = first.data.workspace
        expect(firstInfo.name).toBe('projectA')
        expect(firstInfo.displayPath).not.toContain(harness.base)
        expect(firstInfo.id).toBe(harness.ids[0])

        const listed = await harness.service.listDirectory(firstInfo.token, '', false)
        expect(listed.ok).toBe(true)

        harness.advanceClock(1_000)
        const second = await harness.service.openPath(root)
        expect(second.ok).toBe(true)
        if (!second.ok) return
        expect(second.data.workspace.id).toBe(firstInfo.id)
        expect(second.data.workspace.token).not.toBe(firstInfo.token)
        expect(await harness.service.listDirectory(firstInfo.token, '', false)).toMatchObject({
            ok: false,
            error: { code: 'WORKSPACE_CHANGED' }
        })

        const read = await harness.service.readFile(second.data.workspace.token, 'a.txt')
        expect(read).toMatchObject({ ok: true, data: { kind: 'text', text: 'abc' } })

        const checked = await harness.service.checkFiles(second.data.workspace.token, [
            { path: 'a.txt', version: { mtimeMs: 0, size: 0 } }
        ])
        expect(checked).toMatchObject({ ok: true, data: { results: [{ state: 'changed' }] } })

        const status = await harness.service.getStatus(second.data.workspace.token)
        expect(status).toMatchObject({
            ok: true,
            data: { branch: { name: 'main', detached: false }, fileCount: { complete: true } }
        })
    })

    it('close/recents/openRecent và khôi phục ở startup', async () => {
        const harness = await createHarness()
        const root = path.join(harness.base, 'projectA')
        await mkdir(root)
        await harness.service.initialize()
        const opened = await harness.service.openPath(root)
        expect(opened.ok).toBe(true)
        if (!opened.ok) return
        const id = opened.data.workspace.id

        const recent = await harness.service.listRecent()
        expect(recent).toMatchObject({
            ok: true,
            data: { recent: [{ id, available: true }] }
        })

        expect(await harness.service.close()).toEqual({ ok: true, data: {} })
        expect(harness.service.getCurrent()).toEqual({ ok: true, data: { workspace: null } })
        expect(await harness.service.listRecent()).toMatchObject({
            ok: true,
            data: { recent: [{ id, available: true }] }
        })

        const reopened = await harness.service.openRecent(id)
        expect(reopened.ok).toBe(true)
        if (reopened.ok) expect(reopened.data.workspace.id).toBe(id)

        const second = await createHarness({ sameBase: harness.base })
        await second.service.initialize()
        expect(second.service.getCurrent()).toMatchObject({
            ok: true,
            data: { workspace: { id } }
        })

        // Sau khi close không còn currentId để restore.
        await second.service.close()
        const third = await createHarness({ sameBase: harness.base })
        await third.service.initialize()
        expect(third.service.getCurrent()).toEqual({ ok: true, data: { workspace: null } })
    })

    it('từ chối root không hợp lệ (home, userData), không đổi workspace hiện tại', async () => {
        const harness = await createHarness()
        const root = path.join(harness.base, 'projectA')
        await mkdir(root)
        await harness.service.initialize()
        expect((await harness.service.openPath(root)).ok).toBe(true)

        expect(await harness.service.openPath(harness.homeDir)).toMatchObject({
            ok: false,
            error: { code: 'WORKSPACE_INVALID' }
        })
        expect(
            await harness.service.openPath(path.join(harness.userDataDir, 'nested'))
        ).toMatchObject({ ok: false, error: { code: 'WORKSPACE_INVALID' } })
        expect(harness.service.getCurrent()).toMatchObject({
            ok: true,
            data: { workspace: { name: 'projectA' } }
        })
    })

    it('xóa thư mục đang mở → WORKSPACE_UNAVAILABLE', async () => {
        const harness = await createHarness()
        const root = path.join(harness.base, 'projectA')
        await mkdir(root)
        await writeFile(path.join(root, 'a.txt'), 'a')
        await harness.service.initialize()
        const opened = await harness.service.openPath(root)
        expect(opened.ok).toBe(true)
        if (!opened.ok) return
        const token = opened.data.workspace.token

        await rm(root, { recursive: true, force: true })
        expect(await harness.service.listDirectory(token, '', false)).toMatchObject({
            ok: false,
            error: { code: 'WORKSPACE_UNAVAILABLE' }
        })
        expect(await harness.service.readFile(token, 'a.txt')).toMatchObject({
            ok: false,
            error: { code: 'WORKSPACE_UNAVAILABLE' }
        })
        expect(await harness.service.getStatus(token)).toMatchObject({
            ok: false,
            error: { code: 'WORKSPACE_UNAVAILABLE' }
        })
    })

    it('khôi phục thất bại khi thư mục đã mất, mục gần đây vẫn còn và bị đánh dấu unavailable', async () => {
        const harness = await createHarness()
        const root = path.join(harness.base, 'projectA')
        await mkdir(root)
        await harness.service.initialize()
        const opened = await harness.service.openPath(root)
        expect(opened.ok).toBe(true)

        await rm(root, { recursive: true, force: true })
        const second = await createHarness({ sameBase: harness.base })
        await second.service.initialize()
        expect(second.service.getCurrent()).toEqual({ ok: true, data: { workspace: null } })
        expect(await second.service.listRecent()).toMatchObject({
            ok: true,
            data: { recent: [{ name: 'projectA', available: false }] }
        })
    })

    it('file workspaces.json hỏng được cách ly, file version mới hơn không bị ghi đè', async () => {
        const harness = await createHarness()
        const root = path.join(harness.base, 'projectA')
        await mkdir(root)
        await writeFile(path.join(root, 'a.txt'), 'a')
        await harness.service.initialize()
        expect((await harness.service.openPath(root)).ok).toBe(true)

        const dataDir = resolveStorageRoot(harness.userDataDir)
        const recentsFile = path.join(dataDir, 'workspaces.json')
        await writeFile(recentsFile, '{not json')

        const second = await createHarness({ sameBase: harness.base })
        await second.service.initialize()
        expect(second.service.getCurrent()).toEqual({ ok: true, data: { workspace: null } })
        const names = await readdir(path.join(dataDir, 'quarantine'))
        expect(names.some((name) => name.startsWith('workspaces.'))).toBe(true)

        const newer = {
            schemaVersion: 999,
            currentId: null,
            items: []
        }
        await writeFile(recentsFile, JSON.stringify(newer))
        const third = await createHarness({ sameBase: harness.base })
        await third.service.initialize()
        expect((await third.service.openPath(root)).ok).toBe(true)
        const raw = JSON.parse(await readFile(recentsFile, 'utf8')) as { schemaVersion: number }
        expect(raw.schemaVersion).toBe(999)
    })

    it('giữ tối đa số workspace gần đây và sắp xếp mới nhất trước', async () => {
        const harness = await createHarness()
        await harness.service.initialize()
        const ids: string[] = []

        for (let index = 0; index < 12; index += 1) {
            const root = path.join(harness.base, `project-${index}`)
            await mkdir(root)
            const opened = await harness.service.openPath(root)
            expect(opened.ok).toBe(true)
            if (opened.ok) ids.push(opened.data.workspace.id)
            harness.advanceClock(1_000)
        }

        const recent = await harness.service.listRecent()
        expect(recent.ok).toBe(true)
        if (!recent.ok) return
        expect(recent.data.recent).toHaveLength(10)
        expect(recent.data.recent[0]?.id).toBe(ids[11])
        expect(recent.data.recent.some((item) => item.id === ids[0])).toBe(false)
    })

    it('log không chứa đường dẫn tuyệt đối, tên file hay nội dung', async () => {
        const base = await makeTempDir()
        const userDataDir = path.join(base, 'userData')
        const homeDir = path.join(base, 'home')
        await mkdir(userDataDir, { recursive: true })
        await mkdir(homeDir, { recursive: true })
        const secretName = 'secret-project-name'
        const root = path.join(base, secretName)
        await mkdir(root)
        await writeFile(path.join(root, 'secret-file.txt'), 'secret-content-xyz')

        const lines: string[] = []
        const logger = createLogger({ sink: (_level, line) => lines.push(line) })
        const service = createWorkspaceService({
            userDataDir,
            homeDir,
            systemDirs: [],
            logger
        })
        await service.initialize()
        const opened = await service.openPath(root)
        expect(opened.ok).toBe(true)
        if (!opened.ok) return
        const token = opened.data.workspace.token
        await service.listDirectory(token, '', false)
        await service.readFile(token, 'secret-file.txt')
        await service.getStatus(token)
        await service.listRecent()

        const logText = lines.join('\n')
        expect(logText).not.toContain(base)
        expect(logText).not.toContain(secretName)
        expect(logText).not.toContain('secret-file.txt')
        expect(logText).not.toContain('secret-content-xyz')
    })
})
