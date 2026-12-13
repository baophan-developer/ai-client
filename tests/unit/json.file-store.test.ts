import path from 'node:path'
import { beforeEach, describe, expect, it } from 'vitest'
import { createJsonFileStore, type JsonFileStore } from '@main/services/storage/json.file-store'
import { silentLogger } from '@main/services/logger/logger.service'
import { FakeStorageFs } from '../mocks/storage-fs'

const ROOT = path.resolve('fake-json-store')
const TARGET = 'data.json'
const TARGET_PATH = path.join(ROOT, TARGET)

/** Tạo store + adapter giả; delay rename được thay bằng no-op để test không phải chờ. */
function createStore(options: { startedAt?: number; maxFileBytes?: number } = {}): {
    fs: FakeStorageFs
    store: JsonFileStore
} {
    const fs = new FakeStorageFs()
    const store = createJsonFileStore({
        rootDir: ROOT,
        fs,
        logger: silentLogger,
        delay: async () => undefined,
        limits: options.maxFileBytes ? { maxFileBytes: options.maxFileBytes } : undefined,
        startedAt: options.startedAt ?? 10_000
    })

    return { fs, store }
}

describe('json file store', () => {
    let fs: FakeStorageFs
    let store: JsonFileStore

    beforeEach(() => {
        ;({ fs, store } = createStore())
    })

    it('ghi atomic: ghi file tạm cùng thư mục rồi rename đè file thật', async () => {
        const result = await store.writeJson(TARGET, { hello: 'world' })

        expect(result).toEqual({ ok: true })
        expect(fs.renameCalls).toHaveLength(1)

        const { from, to } = fs.renameCalls[0]
        expect(to).toBe(TARGET_PATH)
        expect(path.dirname(from)).toBe(ROOT)
        expect(path.basename(from)).toMatch(/\.tmp-/)
        expect(JSON.parse(fs.contentOf(TARGET_PATH) ?? '')).toEqual({ hello: 'world' })
    })

    it('ghi lỗi thì xóa file tạm và giữ nguyên file cũ', async () => {
        fs.seedFile(TARGET_PATH, JSON.stringify({ old: true }))
        fs.writeFailure = 'EACCES'

        const result = await store.writeJson(TARGET, { new: true })

        expect(result).toEqual({ ok: false, reason: 'PERMISSION_DENIED' })
        expect(fs.renameCalls).toHaveLength(0)
        expect(JSON.parse(fs.contentOf(TARGET_PATH) ?? '')).toEqual({ old: true })
        expect(fs.paths().some((filePath) => filePath.includes('.tmp-'))).toBe(false)
    })

    it('thử lại rename khi Windows trả EPERM thoáng qua', async () => {
        fs.renameFailures = ['EPERM', 'EBUSY']

        const result = await store.writeJson(TARGET, { retried: true })

        expect(result).toEqual({ ok: true })
        expect(fs.renameCalls).toHaveLength(3)
        expect(JSON.parse(fs.contentOf(TARGET_PATH) ?? '')).toEqual({ retried: true })
    })

    it('trả lỗi chuẩn hóa khi hết lượt thử rename', async () => {
        fs.renameFailures = ['EPERM', 'EPERM', 'EPERM', 'EPERM']

        const result = await store.writeJson(TARGET, { never: true })

        expect(result).toEqual({ ok: false, reason: 'PERMISSION_DENIED' })
        expect(fs.renameCalls).toHaveLength(4)
        expect(fs.paths()).toEqual([])
    })

    it('map ENOSPC thành DISK_FULL', async () => {
        fs.openFailure = 'ENOSPC'

        const result = await store.writeJson(TARGET, { big: true })

        expect(result).toEqual({ ok: false, reason: 'DISK_FULL' })
        expect(fs.paths()).toEqual([])
    })

    it('map lỗi fsync thất bại và dọn file tạm', async () => {
        fs.syncFailure = 'EIO'

        const result = await store.writeJson(TARGET, { synced: false })

        expect(result.ok).toBe(false)
        expect(fs.paths()).toEqual([])
    })

    it('không ghi hai lần song song trên cùng một file', async () => {
        const first = store.writeJson(TARGET, { step: 1 })
        const second = store.writeJson(TARGET, { step: 2 })

        await Promise.all([first, second])

        expect(fs.maxConcurrentPerPath).toBe(1)
        expect(JSON.parse(fs.contentOf(TARGET_PATH) ?? '').step).toBe(2)
    })

    it('gộp (coalesce) các lần ghi cùng tick và giữ trạng thái cuối cùng', async () => {
        const writes = [
            store.writeJson(TARGET, { step: 1 }),
            store.writeJson(TARGET, { step: 2 }),
            store.writeJson(TARGET, { step: 3 })
        ]

        const results = await Promise.all(writes)

        expect(results.every((result) => result.ok)).toBe(true)
        expect(fs.writtenPaths).toHaveLength(1)
        expect(JSON.parse(fs.contentOf(TARGET_PATH) ?? '').step).toBe(3)
    })

    it('không bỏ rơi lần ghi gửi ngay sau khi lần trước vừa xong', async () => {
        for (let step = 1; step <= 5; step += 1) {
            const result = await store.writeJson(TARGET, { step })
            expect(result).toEqual({ ok: true })
        }

        expect(JSON.parse(fs.contentOf(TARGET_PATH) ?? '').step).toBe(5)
        expect(fs.paths()).toEqual([TARGET_PATH])
    })

    it('từ chối ghi khi payload vượt trần kích thước', async () => {
        const small = createJsonFileStore({
            rootDir: ROOT,
            fs: new FakeStorageFs(),
            logger: silentLogger,
            delay: async () => undefined,
            limits: { maxFileBytes: 16 }
        })

        const result = await small.writeJson(TARGET, { payload: 'x'.repeat(100) })

        expect(result).toEqual({ ok: false, reason: 'PAYLOAD_TOO_LARGE' })
    })

    it('đọc file hợp lệ và bỏ BOM', async () => {
        fs.seedFile(TARGET_PATH, `\uFEFF${JSON.stringify({ ok: 1 })}`)

        const result = await store.readJson(TARGET)

        expect(result.status).toBe('ok')
        if (result.status !== 'ok') return
        expect(result.value).toEqual({ ok: 1 })
    })

    it('phân biệt file rỗng, file cụt và file không tồn tại', async () => {
        fs.seedFile(path.join(ROOT, 'empty.json'), '   ')
        fs.seedFile(path.join(ROOT, 'truncated.json'), '{"a":')

        expect(await store.readJson('empty.json')).toEqual({ status: 'failed', reason: 'EMPTY' })
        expect(await store.readJson('truncated.json')).toEqual({
            status: 'failed',
            reason: 'PARSE_FAILED'
        })
        expect(await store.readJson('missing.json')).toEqual({ status: 'missing' })
    })

    it('không đọc file vượt trần kích thước', async () => {
        fs.seedFile(TARGET_PATH, JSON.stringify({ big: 'x'.repeat(200) }))

        const result = await store.readJson(TARGET, 16)

        expect(result).toEqual({ status: 'failed', reason: 'TOO_LARGE' })
    })

    it('parse JSON chứa __proto__ mà không làm bẩn prototype', async () => {
        fs.seedFile(TARGET_PATH, '{"__proto__":{"polluted":true},"ok":1}')

        const result = await store.readJson(TARGET)

        expect(result.status).toBe('ok')
        expect(({} as { polluted?: boolean }).polluted).toBeUndefined()
        expect(Object.getPrototypeOf({})).toBe(Object.prototype)
    })

    it('giữ nguyên vòng lặp unicode (tiếng Việt, CJK, emoji)', async () => {
        const value = {
            vietnamese: 'Tiếng Việt có dấu — Đường dẫn',
            cjk: '你好，世界',
            emoji: '🚀✨',
            long: 'x'.repeat(5_000)
        }

        await store.writeJson(TARGET, value)

        const result = await store.readJson(TARGET)
        expect(result.status).toBe('ok')
        if (result.status !== 'ok') return
        expect(result.value).toEqual(value)
    })

    it('sao chép nguyên trạng nội dung file', async () => {
        fs.seedFile(TARGET_PATH, '{"keep":"exact"}')

        expect(await store.copyFile(TARGET, 'backup.json')).toBe(true)
        expect(fs.contentOf(path.join(ROOT, 'backup.json'))).toBe('{"keep":"exact"}')
    })

    it('dọn file tạm còn sót từ lần chạy trước, không đụng file khác', async () => {
        const { fs: seededFs, store: seededStore } = createStore({ startedAt: 5_000 })
        const oldTemp = path.join(ROOT, 'preferences.json.tmp-00000000-0000-4000-8000-000000000000')
        const recentTemp = path.join(
            ROOT,
            'preferences.json.tmp-11111111-1111-4111-8111-111111111111'
        )
        const sessionTemp = path.join(
            ROOT,
            'sessions',
            'index.json.tmp-22222222-2222-4222-8222-222222222222'
        )
        const normal = path.join(ROOT, 'preferences.json')

        seededFs.seedFile(oldTemp, 'stale', 1_000)
        seededFs.seedFile(recentTemp, 'fresh', 6_000)
        seededFs.seedFile(sessionTemp, 'stale', 1_000)
        seededFs.seedFile(normal, '{"ok":true}', 1_000)

        const removed = await seededStore.cleanupStaleTempFiles()

        expect(removed).toBe(2)
        expect(seededFs.contentOf(oldTemp)).toBeUndefined()
        expect(seededFs.contentOf(sessionTemp)).toBeUndefined()
        expect(seededFs.contentOf(recentTemp)).toBe('fresh')
        expect(seededFs.contentOf(normal)).toBe('{"ok":true}')
    })

    it('từ chối khóa thoát khỏi thư mục dữ liệu khi đọc và ghi', async () => {
        await expect(store.readJson('../escape.json')).rejects.toThrow()
        await expect(store.writeJson('../escape.json', {})).rejects.toThrow()
    })

    it('xóa file không tồn tại không ném lỗi', async () => {
        await expect(store.removeFile('nope.json')).resolves.toBeUndefined()
    })
})
