import { mkdir, rm, stat, symlink, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import {
    checkWorkspaceFiles,
    countWorkspaceFiles,
    listWorkspaceDirectory,
    readWorkspaceBranch,
    readWorkspaceFile,
    sameFileVersion,
    type WorkspaceFilesContext
} from '@main/services/workspace/workspace.files'
import { nodeWorkspaceFs, type WorkspaceFs } from '@main/services/workspace/workspace.fs'
import { createTempDir, removeTempDir } from '../mocks/temp-dir'

const tempDirs: string[] = []

afterEach(async () => {
    while (tempDirs.length > 0) {
        const dir = tempDirs.pop()
        if (dir) await removeTempDir(dir)
    }
})

async function makeRoot(): Promise<string> {
    const dir = await createTempDir('dsh-f9-files-')
    tempDirs.push(dir)
    return dir
}

function contextFor(root: string, fs: WorkspaceFs = nodeWorkspaceFs): WorkspaceFilesContext {
    return { root, fs }
}

describe('readWorkspaceFile — classification', () => {
    it('phát hiện UTF-8, UTF-8 BOM, UTF-16LE/BE, empty và binary', async () => {
        const root = await makeRoot()
        await writeFile(path.join(root, 'utf8.txt'), 'xin chào\n')
        await writeFile(
            path.join(root, 'bom.txt'),
            Buffer.from([0xef, 0xbb, 0xbf, ...Buffer.from('abc', 'utf8')])
        )
        await writeFile(
            path.join(root, 'le.txt'),
            Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from('hi', 'utf16le')])
        )
        await writeFile(
            path.join(root, 'be.txt'),
            Buffer.from([0xfe, 0xff, 0x00, 0x68, 0x00, 0x69])
        )
        await writeFile(path.join(root, 'empty.txt'), '')
        await writeFile(path.join(root, 'binary.bin'), Buffer.from([0x00, 0x01, 0x02, 0x61]))
        await writeFile(path.join(root, 'invalid.txt'), Buffer.from([0xc3, 0x28]))

        const utf8 = await readWorkspaceFile(contextFor(root), 'utf8.txt')
        expect(utf8).toMatchObject({
            ok: true,
            data: {
                kind: 'text',
                encoding: 'utf-8',
                lineEnding: 'lf',
                lineCount: 2,
                text: 'xin chào\n'
            }
        })

        const bom = await readWorkspaceFile(contextFor(root), 'bom.txt')
        expect(bom).toMatchObject({
            ok: true,
            data: { kind: 'text', encoding: 'utf-8-bom', text: 'abc' }
        })

        const le = await readWorkspaceFile(contextFor(root), 'le.txt')
        expect(le).toMatchObject({
            ok: true,
            data: { kind: 'text', encoding: 'utf-16le', text: 'hi' }
        })

        const be = await readWorkspaceFile(contextFor(root), 'be.txt')
        expect(be).toMatchObject({
            ok: true,
            data: { kind: 'text', encoding: 'utf-16be', text: 'hi' }
        })

        const empty = await readWorkspaceFile(contextFor(root), 'empty.txt')
        expect(empty).toMatchObject({
            ok: true,
            data: { kind: 'text', encoding: 'utf-8', text: '', lineCount: 0, lineEnding: 'none' }
        })

        expect(await readWorkspaceFile(contextFor(root), 'binary.bin')).toMatchObject({
            ok: true,
            data: { kind: 'binary' }
        })
        expect(await readWorkspaceFile(contextFor(root), 'invalid.txt')).toMatchObject({
            ok: true,
            data: { kind: 'unsupported-encoding' }
        })
    })

    it('phát hiện line ending lf/crlf/cr/mixed/none', async () => {
        const root = await makeRoot()
        await writeFile(path.join(root, 'lf.txt'), 'a\nb')
        await writeFile(path.join(root, 'crlf.txt'), 'a\r\nb')
        await writeFile(path.join(root, 'cr.txt'), 'a\rb')
        await writeFile(path.join(root, 'mixed.txt'), 'a\r\nb\nc')
        await writeFile(path.join(root, 'none.txt'), 'abc')

        const endings: Record<string, string> = {}
        for (const file of ['lf.txt', 'crlf.txt', 'cr.txt', 'mixed.txt', 'none.txt']) {
            const result = await readWorkspaceFile(contextFor(root), file)
            if (result.ok && result.data.kind === 'text') endings[file] = result.data.lineEnding
        }
        expect(endings).toEqual({
            'lf.txt': 'lf',
            'crlf.txt': 'crlf',
            'cr.txt': 'cr',
            'mixed.txt': 'mixed',
            'none.txt': 'none'
        })
    })

    it('cap kích thước, preview và cắt đúng biên ký tự nhiều byte', async () => {
        const root = await makeRoot()
        await writeFile(path.join(root, 'exact.txt'), 'abcdefghij')
        await writeFile(path.join(root, 'over.txt'), 'abcdefghijk')
        await writeFile(path.join(root, 'multi.txt'), 'é'.repeat(10))

        const exact = await readWorkspaceFile(contextFor(root), 'exact.txt', {
            maxFullViewBytes: 10,
            maxPreviewBytes: 6
        })
        expect(exact).toMatchObject({
            ok: true,
            data: { kind: 'text', text: 'abcdefghij', truncated: false }
        })

        const over = await readWorkspaceFile(contextFor(root), 'over.txt', {
            maxFullViewBytes: 10,
            maxPreviewBytes: 6
        })
        expect(over).toMatchObject({
            ok: true,
            data: { kind: 'text', text: 'abcdef', truncated: true, sizeBytes: 11 }
        })

        const multi = await readWorkspaceFile(contextFor(root), 'multi.txt', {
            maxFullViewBytes: 10,
            maxPreviewBytes: 5
        })
        expect(multi).toMatchObject({
            ok: true,
            data: { kind: 'text', text: 'éé', truncated: true }
        })
    })

    it('từ chối thư mục, không mở file ghi và trả NOT_A_FILE', async () => {
        const root = await makeRoot()
        await mkdir(path.join(root, 'folder'))
        expect(await readWorkspaceFile(contextFor(root), 'folder')).toMatchObject({
            ok: false,
            error: { code: 'NOT_A_FILE' }
        })
        expect(await readWorkspaceFile(contextFor(root), 'missing.txt')).toMatchObject({
            ok: false,
            error: { code: 'PATH_NOT_FOUND' }
        })
    })

    it('TOCTOU: mở nhầm inode khác thì fail closed', async () => {
        const root = await makeRoot()
        await writeFile(path.join(root, 'a.txt'), 'aaaaaaaa')
        await writeFile(path.join(root, 'b.txt'), 'bbbbbbbb')

        const swappingFs: WorkspaceFs = {
            ...nodeWorkspaceFs,
            async openRead(target: string) {
                if (target.endsWith('a.txt')) {
                    return nodeWorkspaceFs.openRead(path.join(root, 'b.txt'))
                }
                return nodeWorkspaceFs.openRead(target)
            }
        }

        expect(await readWorkspaceFile(contextFor(root, swappingFs), 'a.txt')).toMatchObject({
            ok: false,
            error: { code: 'READ_FAILED' }
        })
    })

    it('đóng handle trong mọi đường thành công/lỗi', async () => {
        const root = await makeRoot()
        await writeFile(path.join(root, 'a.txt'), 'abc')
        let opened = 0
        let closed = 0
        const trackingFs: WorkspaceFs = {
            ...nodeWorkspaceFs,
            async openRead(target: string) {
                opened += 1
                const handle = await nodeWorkspaceFs.openRead(target)
                return {
                    ...handle,
                    close: async () => {
                        closed += 1
                        await handle.close()
                    }
                }
            }
        }

        await readWorkspaceFile(contextFor(root, trackingFs), 'a.txt')
        await readWorkspaceFile(contextFor(root, trackingFs), 'missing.txt')

        expect(opened).toBe(1)
        expect(closed).toBe(1)
    })
})

describe('listWorkspaceDirectory', () => {
    it('sắp xếp thư mục trước, số/không phân biệt hoa thường, ẩn dot/ignore và cấm .git', async () => {
        const root = await makeRoot()
        await mkdir(path.join(root, 'dirB'))
        await mkdir(path.join(root, 'dirA'))
        await mkdir(path.join(root, 'node_modules'))
        await mkdir(path.join(root, '.git'))
        await writeFile(path.join(root, '.git', 'HEAD'), 'ref: refs/heads/main\n')
        await writeFile(path.join(root, 'file10.txt'), '10')
        await writeFile(path.join(root, 'file2.txt'), '2')
        await writeFile(path.join(root, '.hidden'), 'hidden')
        await writeFile(path.join(root, 'node_modules', 'pkg.js'), 'x')

        const hidden = await listWorkspaceDirectory(contextFor(root), '', false)
        expect(hidden.ok).toBe(true)
        if (!hidden.ok) return
        expect(hidden.data.entries.map((entry) => entry.name)).toEqual([
            'dirA',
            'dirB',
            'file2.txt',
            'file10.txt'
        ])
        expect(hidden.data.entries.every((entry) => !entry.name.startsWith('.'))).toBe(true)
        expect(hidden.data.entries.some((entry) => entry.name === 'node_modules')).toBe(false)

        const shown = await listWorkspaceDirectory(contextFor(root), '', true)
        expect(shown.ok).toBe(true)
        if (!shown.ok) return
        const names = shown.data.entries.map((entry) => entry.name)
        expect(names).toContain('.hidden')
        expect(names).toContain('node_modules')
        expect(names).not.toContain('.git')
        expect(shown.data.entries.find((entry) => entry.name === 'node_modules')?.ignored).toBe(
            true
        )

        expect(await readWorkspaceFile(contextFor(root), '.git/HEAD')).toMatchObject({
            ok: false,
            error: { code: 'PATH_DENIED' }
        })
    })

    it('cắt bớt khi vượt số entry tối đa', async () => {
        const root = await makeRoot()
        await Promise.all(
            Array.from({ length: 1001 }, (_, index) =>
                writeFile(path.join(root, `f${index}.txt`), '')
            )
        )
        const result = await listWorkspaceDirectory(contextFor(root), '', false)
        expect(result).toMatchObject({
            ok: true,
            data: { truncated: true }
        })
        if (result.ok) expect(result.data.entries).toHaveLength(1000)
    })

    it('trả NOT_A_DIRECTORY cho file', async () => {
        const root = await makeRoot()
        await writeFile(path.join(root, 'a.txt'), 'a')
        expect(await listWorkspaceDirectory(contextFor(root), 'a.txt', false)).toMatchObject({
            ok: false,
            error: { code: 'NOT_A_DIRECTORY' }
        })
    })
})

describe('checkWorkspaceFiles', () => {
    it('unchanged/changed/deleted và không đọc nội dung file', async () => {
        const root = await makeRoot()
        const file = path.join(root, 'a.txt')
        await writeFile(file, 'abc')
        const info = await stat(file)
        const version = { mtimeMs: info.mtimeMs, size: info.size }

        const noReadFs: WorkspaceFs = {
            ...nodeWorkspaceFs,
            async openRead() {
                throw new Error('checkFiles không được đọc nội dung')
            }
        }

        expect(
            await checkWorkspaceFiles(contextFor(root, noReadFs), [{ path: 'a.txt', version }])
        ).toMatchObject({ ok: true, data: { results: [{ path: 'a.txt', state: 'unchanged' }] } })

        await writeFile(file, 'abcd')
        expect(
            await checkWorkspaceFiles(contextFor(root), [{ path: 'a.txt', version }])
        ).toMatchObject({ ok: true, data: { results: [{ state: 'changed' }] } })

        await rm(file)
        expect(
            await checkWorkspaceFiles(contextFor(root), [{ path: 'a.txt', version }])
        ).toMatchObject({ ok: true, data: { results: [{ state: 'deleted' }] } })
    })

    it('sameFileVersion so khớp cả mtime và size', () => {
        expect(sameFileVersion({ mtimeMs: 1, size: 2 }, { mtimeMs: 1, size: 2 })).toBe(true)
        expect(sameFileVersion({ mtimeMs: 1, size: 2 }, { mtimeMs: 1, size: 3 })).toBe(false)
    })
})

describe('readWorkspaceBranch (D9)', () => {
    async function withHead(content: string | null): Promise<string> {
        const root = await makeRoot()
        if (content !== null) {
            await mkdir(path.join(root, '.git'))
            await writeFile(path.join(root, '.git', 'HEAD'), content)
        }
        return root
    }

    it('ref, detached hash, garbage và thiếu .git', async () => {
        const refRoot = await withHead('ref: refs/heads/feature/x\n')
        expect(await readWorkspaceBranch(contextFor(refRoot))).toEqual({
            name: 'feature/x',
            detached: false
        })

        const hashRoot = await withHead('0123456789abcdef0123456789abcdef01234567\n')
        expect(await readWorkspaceBranch(contextFor(hashRoot))).toEqual({
            name: '0123456',
            detached: true
        })

        const garbageRoot = await withHead('not a ref\n')
        expect(await readWorkspaceBranch(contextFor(garbageRoot))).toBeUndefined()

        const missingRoot = await makeRoot()
        expect(await readWorkspaceBranch(contextFor(missingRoot))).toBeUndefined()
    })

    it('HEAD quá lớn hoặc .git là file thì không có branch', async () => {
        const bigRoot = await withHead(`ref: refs/heads/${'x'.repeat(300)}`)
        expect(await readWorkspaceBranch(contextFor(bigRoot))).toBeUndefined()

        const fileRoot = await makeRoot()
        await writeFile(path.join(fileRoot, '.git'), 'gitdir: elsewhere\n')
        expect(await readWorkspaceBranch(contextFor(fileRoot))).toBeUndefined()
    })

    it('.git là junction/symlink thì không đọc branch', async () => {
        const root = await makeRoot()
        const realGit = path.join(root, 'real-git')
        await mkdir(realGit)
        await writeFile(path.join(realGit, 'HEAD'), 'ref: refs/heads/main\n')
        try {
            await symlink(
                realGit,
                path.join(root, '.git'),
                process.platform === 'win32' ? 'junction' : 'dir'
            )
        } catch {
            return
        }
        expect(await readWorkspaceBranch(contextFor(root))).toBeUndefined()
    })

    it('làm sạch branch độc hại', async () => {
        const root = await withHead('ref: refs/heads/\u202e\u200bfeature\n')
        expect(await readWorkspaceBranch(contextFor(root))).toEqual({
            name: 'feature',
            detached: false
        })
    })
})

describe('countWorkspaceFiles (D10)', () => {
    it('bỏ ignore/dot, không đi theo link, có xét cap/hủy/yield', async () => {
        const root = await makeRoot()
        await mkdir(path.join(root, 'src'))
        await mkdir(path.join(root, 'node_modules'))
        await writeFile(path.join(root, 'src', 'a.ts'), 'a')
        await writeFile(path.join(root, 'src', 'b.ts'), 'b')
        await writeFile(path.join(root, 'root.txt'), 'r')
        await writeFile(path.join(root, '.hidden'), 'h')
        await writeFile(path.join(root, 'node_modules', 'x.js'), 'x')
        await mkdir(path.join(root, '.git'))
        await writeFile(path.join(root, '.git', 'HEAD'), 'ref: refs/heads/main\n')

        let yields = 0
        const result = await countWorkspaceFiles(contextFor(root), {
            yieldEvery: 1,
            yieldToEventLoop: async () => {
                yields += 1
            }
        })
        expect(result).toEqual({ count: 3, complete: true, cancelled: false })
        expect(yields).toBeGreaterThan(0)

        const capped = await countWorkspaceFiles(contextFor(root), { maxEntries: 1 })
        expect(capped.complete).toBe(false)

        const controller = new AbortController()
        controller.abort()
        const cancelled = await countWorkspaceFiles(contextFor(root), {
            signal: controller.signal
        })
        expect(cancelled.cancelled).toBe(true)

        let clock = 0
        const timedOut = await countWorkspaceFiles(contextFor(root), {
            timeBudgetMs: 10,
            now: () => {
                clock += 100
                return clock
            }
        })
        expect(timedOut.complete).toBe(false)
    })
})
