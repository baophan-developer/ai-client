import { readFile, readdir } from 'node:fs/promises'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import {
    createCredentialService,
    credentialFilePath
} from '@main/services/security/credential.service'
import { createLogger } from '@main/services/logger/logger.service'
import { createStorageRuntime } from '@main/services/storage/storage.provider'
import { createTempDir, removeTempDir } from '../mocks/temp-dir'
import { createFakeEncryption } from '../mocks/credential-encryption'

const API_KEY = 'nvapi-secret-hygiene-key-987654'
const SESSION_ID = '77777777-7777-4777-8777-777777777777'
const MESSAGE_ID = '88888888-8888-4888-8888-888888888888'
const AT = '2026-01-02T03:04:05.000Z'
const TITLE = 'Ghi chú bảo mật nội bộ'
const CONTENT = 'Nội dung trò chuyện bí mật — 你好 🚀'

/** Liệt kê mọi file dưới một thư mục (đệ quy). */
async function listFilesRecursively(root: string): Promise<string[]> {
    const entries = await readdir(root, { withFileTypes: true })
    const files: string[] = []

    for (const entry of entries) {
        const fullPath = path.join(root, entry.name)
        if (entry.isDirectory()) {
            files.push(...(await listFilesRecursively(fullPath)))
            continue
        }
        files.push(fullPath)
    }

    return files
}

describe('secret hygiene (F1 + F4 cùng chạy)', () => {
    const tempDirs: string[] = []

    afterEach(async () => {
        while (tempDirs.length > 0) {
            const dir = tempDirs.pop()
            if (dir) await removeTempDir(dir)
        }
    })

    it('không có dữ liệu credential trong file hay log do F4 tạo ra', async () => {
        const userDataDir = await createTempDir()
        tempDirs.push(userDataDir)

        // F1: lưu key đã mã hóa (adapter giả) vào userData.
        const encryption = createFakeEncryption()
        const credentialService = createCredentialService({
            filePath: credentialFilePath(userDataDir),
            encryption: encryption.encryption
        })
        const saved = await credentialService.set(API_KEY)
        expect(saved.ok).toBe(true)

        // F4: chạy cùng userData đó.
        const logLines: string[] = []
        const logger = createLogger({ sink: (_level, line) => logLines.push(line) })
        const runtime = createStorageRuntime(userDataDir, logger)
        await runtime.initialize()

        const created = await runtime.repository.createSession({ id: SESSION_ID, title: TITLE })
        expect(created.ok).toBe(true)

        const appended = await runtime.repository.appendMessage(SESSION_ID, {
            id: MESSAGE_ID,
            role: 'assistant',
            content: CONTENT,
            reasoning: 'Suy luận nội bộ — 🚀',
            status: 'complete',
            createdAt: AT
        })
        expect(appended.ok).toBe(true)

        const preferenceUpdate = await runtime.preferences.update({ theme: 'navy' })
        expect(preferenceUpdate.ok).toBe(true)

        await runtime.flushAll()

        const files = await listFilesRecursively(path.join(userDataDir, 'data'))
        expect(files.length).toBeGreaterThan(0)

        const base64Key = Buffer.from(API_KEY, 'utf8').toString('base64')

        for (const filePath of files) {
            const content = await readFile(filePath, 'utf8')

            expect(content).not.toContain(API_KEY)
            expect(content).not.toContain(base64Key)
            expect(content).not.toContain('nvapi-')
            expect(content).not.toContain('apiKey')
            // Không lưu đường dẫn tuyệt đối trong JSON.
            expect(content).not.toContain(userDataDir)
        }

        // Log F4 không chứa key, nội dung chat hay tiêu đề.
        const logText = logLines.join('\n')
        expect(logText).not.toContain(API_KEY)
        expect(logText).not.toContain(base64Key)
        expect(logText).not.toContain(CONTENT)
        expect(logText).not.toContain(TITLE)

        // File credential của F1 vẫn là file mã hóa duy nhất có mặt, và không chứa plaintext.
        const credentialFile = await readFile(credentialFilePath(userDataDir), 'utf8')
        expect(credentialFile).not.toContain(API_KEY)
        expect(credentialFile.startsWith('fake-enc:')).toBe(true)
    })

    it('mọi file F4 tạo ra đều là JSON hợp lệ (trừ file credential)', async () => {
        const userDataDir = await createTempDir()
        tempDirs.push(userDataDir)

        const encryption = createFakeEncryption()
        const credentialService = createCredentialService({
            filePath: credentialFilePath(userDataDir),
            encryption: encryption.encryption
        })
        await credentialService.set(API_KEY)

        const runtime = createStorageRuntime(userDataDir, createLogger({ sink: () => undefined }))
        await runtime.initialize()
        await runtime.repository.createSession({ id: SESSION_ID, title: TITLE })
        await runtime.preferences.update({ theme: 'navy' })
        await runtime.flushAll()

        const files = await listFilesRecursively(path.join(userDataDir, 'data'))
        expect(files.length).toBeGreaterThan(0)

        for (const filePath of files) {
            const content = await readFile(filePath, 'utf8')
            expect(() => JSON.parse(content) as unknown).not.toThrow()
        }
    })
})
