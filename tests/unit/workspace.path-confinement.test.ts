import { mkdir, symlink, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { nodeWorkspaceFs } from '@main/services/workspace/workspace.fs'
import {
    createDisplayPath,
    isAddressableEntryName,
    isPathEqualOrInside,
    resolveInWorkspace,
    sanitizeBranchName,
    sanitizeDisplayName,
    validateRelativePath,
    validateWorkspaceRoot
} from '@main/services/workspace/path-confinement'
import { createTempDir, removeTempDir } from '../mocks/temp-dir'

const tempDirs: string[] = []

afterEach(async () => {
    while (tempDirs.length > 0) {
        const dir = tempDirs.pop()
        if (dir) await removeTempDir(dir)
    }
})

async function makeTempDir(): Promise<string> {
    const dir = await createTempDir('dsh-f9-confinement-')
    tempDirs.push(dir)
    return dir
}

describe('validateRelativePath (abuse suite)', () => {
    it('chấp nhận tên thường, Unicode và gốc rỗng', () => {
        expect(validateRelativePath('')).toEqual({ ok: true, data: { segments: [] } })
        expect(validateRelativePath('src/app.tsx')).toEqual({
            ok: true,
            data: { segments: ['src', 'app.tsx'] }
        })
        expect(validateRelativePath('tài-liệu/你好/🚀.md')).toMatchObject({ ok: true })
        // Phần trăm được coi là literal, không decode.
        expect(validateRelativePath('%2e%2e')).toMatchObject({
            ok: true,
            data: { segments: ['%2e%2e'] }
        })
    })

    it.each([
        '..',
        '../',
        'a/../../b',
        '/etc/passwd',
        'C:\\Windows\\win.ini',
        'C:/Windows/win.ini',
        '\\\\server\\share\\x',
        '//server/share/x',
        'a//b',
        'a/',
        'a\\b',
        'a/\0b',
        'a/\u001fb',
        'a/file ',
        'file.txt:stream',
        'CON',
        'con.txt',
        'NUL',
        'COM1',
        'lpt9.log',
        'trailing.',
        'trailing ',
        'a/b/c/d/e/f/g/h/i/j/k/l/m/n/o/p/q/r/s/t/u/v/w/x/y/z/aa/bb/cc/dd/ee/ff/gg'
    ])('từ chối %j', (candidate) => {
        expect(validateRelativePath(candidate)).toMatchObject({
            ok: false,
            error: { code: 'PATH_INVALID' }
        })
    })

    it('từ chối path/segment quá dài và ký tự Windows cấm', () => {
        expect(validateRelativePath('a'.repeat(1_025))).toMatchObject({ ok: false })
        expect(validateRelativePath('a'.repeat(256))).toMatchObject({ ok: false })
        for (const character of ['<', '>', ':', '"', '|', '?', '*']) {
            expect(validateRelativePath(`a${character}b`), character).toMatchObject({ ok: false })
        }
        expect(validateRelativePath('\\\\?\\C:\\secret')).toMatchObject({ ok: false })
    })
})

describe('tên hiển thị và containment', () => {
    it('không cho sibling-prefix lọt qua containment', () => {
        expect(isPathEqualOrInside('/work/app', '/work/app-evil', 'linux')).toBe(false)
        expect(isPathEqualOrInside('/work/app', '/work/app/sub', 'linux')).toBe(true)
        expect(isPathEqualOrInside('/work/app', '/work/app', 'linux')).toBe(true)
        expect(isPathEqualOrInside('/work/app', '/work/APP/sub', 'win32')).toBe(true)
    })

    it('làm sạch tên/branch khỏi điều khiển, bidi, zero-width', () => {
        expect(sanitizeDisplayName('a\u202eb\u200bc\u0000d')).toBe('abcd')
        expect(sanitizeBranchName('feature/\u202e\u200bsecret\n')).toBe('feature/secret')
        expect(sanitizeDisplayName('x'.repeat(300), 10)).toHaveLength(10)
    })

    it('displayPath rút gọn home và không lộ đường dẫn tuyệt đối ngoài home', () => {
        expect(createDisplayPath('/home/u/project', '/home/u', 'linux')).toBe('~/project')
        expect(createDisplayPath('/home/u', '/home/u', 'linux')).toBe('~')
        expect(createDisplayPath('/opt/secret/project', '/home/u', 'linux')).toBe(
            '…/secret/project'
        )
    })

    it('entry name an toàn để gửi ngược', () => {
        expect(isAddressableEntryName('normal.ts')).toBe(true)
        expect(isAddressableEntryName('CON')).toBe(false)
        expect(isAddressableEntryName('a:b')).toBe(false)
        expect(isAddressableEntryName('trailing.')).toBe(false)
        expect(isAddressableEntryName('hello\u202e')).toBe(true)
    })
})

describe('resolveInWorkspace', () => {
    it('resolve root, file thường và từ chối .git/escape', async () => {
        const root = await makeTempDir()
        await writeFile(path.join(root, 'hello.txt'), 'héllo')
        await mkdir(path.join(root, '.git'), { recursive: true })
        await writeFile(path.join(root, '.git', 'HEAD'), 'ref: refs/heads/main\n')

        const rootResult = await resolveInWorkspace({
            root,
            relativePath: '',
            fs: nodeWorkspaceFs
        })
        expect(rootResult).toMatchObject({ ok: true, data: { relativePath: '' } })

        const fileResult = await resolveInWorkspace({
            root,
            relativePath: 'hello.txt',
            fs: nodeWorkspaceFs
        })
        expect(fileResult.ok).toBe(true)
        if (fileResult.ok) {
            expect(fileResult.data.realPath).toBe(
                await nodeWorkspaceFs.realpath(path.join(root, 'hello.txt'))
            )
        }

        for (const candidate of ['../outside', 'a/../../b', '/etc/passwd']) {
            expect(
                await resolveInWorkspace({ root, relativePath: candidate, fs: nodeWorkspaceFs })
            ).toMatchObject({ ok: false, error: { code: 'PATH_INVALID' } })
        }

        expect(
            await resolveInWorkspace({
                root,
                relativePath: '.git/HEAD',
                fs: nodeWorkspaceFs
            })
        ).toMatchObject({ ok: false, error: { code: 'PATH_DENIED' } })
        expect(
            await resolveInWorkspace({
                root,
                relativePath: 'missing.txt',
                fs: nodeWorkspaceFs
            })
        ).toMatchObject({ ok: false, error: { code: 'PATH_NOT_FOUND' } })
    })

    it('từ chối link trỏ ra ngoài workspace', async () => {
        const root = await makeTempDir()
        const outside = await makeTempDir()
        await writeFile(path.join(outside, 'secret.txt'), 'secret')
        const linkPath = path.join(root, 'outside-link')

        try {
            await symlink(outside, linkPath, process.platform === 'win32' ? 'junction' : 'dir')
        } catch {
            // Tạo link có thể cần quyền trên Windows; test được bỏ qua có chủ đích.
            return
        }

        expect(
            await resolveInWorkspace({
                root,
                relativePath: 'outside-link/secret.txt',
                fs: nodeWorkspaceFs
            })
        ).toMatchObject({ ok: false, error: { code: 'PATH_OUTSIDE_WORKSPACE' } })
    })

    it('từ chối link trỏ vào .git dù tên entry khác', async () => {
        const root = await makeTempDir()
        await mkdir(path.join(root, '.git'), { recursive: true })
        await writeFile(path.join(root, '.git', 'config'), 'secret')
        const linkPath = path.join(root, 'git-link')
        try {
            await symlink(
                path.join(root, '.git'),
                linkPath,
                process.platform === 'win32' ? 'junction' : 'dir'
            )
        } catch {
            return
        }

        expect(
            await resolveInWorkspace({ root, relativePath: 'git-link/config', fs: nodeWorkspaceFs })
        ).toMatchObject({ ok: false, error: { code: 'PATH_DENIED' } })
    })
})

describe('validateWorkspaceRoot (D1)', () => {
    it('chấp nhận thư mục thường và từ chối các loại D1', async () => {
        const base = await makeTempDir()
        const root = path.join(base, 'project')
        await mkdir(root)
        const userDataDir = path.join(base, 'userData')
        await mkdir(userDataDir)
        const homeDir = path.join(base, 'home')
        await mkdir(homeDir)

        const options = {
            fs: nodeWorkspaceFs,
            homeDir,
            userDataDir,
            systemDirs: [] as string[],
            platform: process.platform
        }

        expect(await validateWorkspaceRoot({ ...options, candidatePath: root })).toMatchObject({
            ok: true
        })
        expect(
            await validateWorkspaceRoot({ ...options, candidatePath: root, systemDirs: [root] })
        ).toMatchObject({ ok: false, error: { code: 'WORKSPACE_INVALID' } })

        expect(
            await validateWorkspaceRoot({ ...options, candidatePath: path.parse(root).root })
        ).toMatchObject({ ok: false, error: { code: 'WORKSPACE_INVALID' } })
        expect(
            await validateWorkspaceRoot({ ...options, candidatePath: homeDir, homeDir })
        ).toMatchObject({ ok: false, error: { code: 'WORKSPACE_INVALID' } })
        expect(
            await validateWorkspaceRoot({ ...options, candidatePath: userDataDir })
        ).toMatchObject({ ok: false, error: { code: 'WORKSPACE_INVALID' } })

        const insideUserData = path.join(userDataDir, 'nested')
        await mkdir(insideUserData)
        expect(
            await validateWorkspaceRoot({ ...options, candidatePath: insideUserData })
        ).toMatchObject({ ok: false, error: { code: 'WORKSPACE_INVALID' } })

        expect(
            await validateWorkspaceRoot({
                ...options,
                candidatePath: base,
                userDataDir: path.join(base, 'userData', 'child')
            })
        ).toMatchObject({ ok: false, error: { code: 'WORKSPACE_INVALID' } })

        expect(
            await validateWorkspaceRoot({ ...options, candidatePath: '\\\\server\\share\\project' })
        ).toMatchObject({ ok: false, error: { code: 'WORKSPACE_INVALID' } })

        const gitRoot = path.join(base, '.git')
        await mkdir(gitRoot)
        expect(await validateWorkspaceRoot({ ...options, candidatePath: gitRoot })).toMatchObject({
            ok: false,
            error: { code: 'WORKSPACE_INVALID' }
        })
    })
})
