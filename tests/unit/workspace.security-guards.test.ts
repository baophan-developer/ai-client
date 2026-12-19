import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const WORKSPACE_MAIN_DIR = join(process.cwd(), 'src', 'main', 'services', 'workspace')
const WORKSPACE_RENDERER_DIR = join(
    process.cwd(),
    'src',
    'renderer',
    'src',
    'features',
    'workspace'
)

/** Liệt kê toàn bộ file nguồn `.ts`/`.tsx` trong một thư mục. */
function listSourceFiles(directory: string): string[] {
    const files: string[] = []
    for (const entry of readdirSync(directory)) {
        const fullPath = join(directory, entry)
        if (statSync(fullPath).isDirectory()) {
            files.push(...listSourceFiles(fullPath))
            continue
        }
        if (fullPath.endsWith('.ts') || fullPath.endsWith('.tsx')) files.push(fullPath)
    }
    return files
}

describe('security guards của F9', () => {
    it('module đọc workspace không dùng API ghi/xóa/chmod hay child_process', () => {
        const readModules = [
            'path-confinement.ts',
            'workspace.files.ts',
            'file-classification.ts',
            'workspace.fs.ts'
        ]
        const source = readModules
            .map((file) => readFileSync(join(WORKSPACE_MAIN_DIR, file), 'utf8'))
            .join('\n')

        for (const forbidden of [
            'writeFile',
            'appendFile',
            'createWriteStream',
            'rename(',
            'unlink(',
            'chmod(',
            'chown(',
            'mkdir(',
            'child_process',
            'execSync',
            'spawn('
        ]) {
            expect(source, forbidden).not.toContain(forbidden)
        }
    })

    it('Renderer workspace không render HTML thô hay dùng rehype-raw', () => {
        const source = listSourceFiles(WORKSPACE_RENDERER_DIR)
            .map((file) => readFileSync(file, 'utf8'))
            .join('\n')

        expect(source).not.toMatch(/dangerouslySetInnerHTML\s*[:=]/)
        expect(source).not.toMatch(/\.innerHTML\s*=/)
        expect(source).not.toContain('insertAdjacentHTML')
        expect(source).not.toContain('rehype-raw')
    })
})
