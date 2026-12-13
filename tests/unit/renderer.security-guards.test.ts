import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const CHAT_FEATURE_DIR = join(process.cwd(), 'src', 'renderer', 'src', 'features', 'chat')
const RENDERER_DIR = join(process.cwd(), 'src', 'renderer', 'src')

/** Liệt kê toàn bộ file `.ts`/`.tsx` trong một thư mục, đệ quy. */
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

/** Đọc toàn bộ mã nguồn của một thư mục. */
function readAll(directory: string): string {
    return listSourceFiles(directory)
        .map((file) => readFileSync(file, 'utf8'))
        .join('\n')
}

describe('security guards của F7', () => {
    it('không dùng dangerouslySetInnerHTML trong feature chat', () => {
        // Chỉ chặn cách dùng thật (`prop=` hoặc `prop:`), không chặn việc nhắc tên trong JSDoc.
        expect(readAll(CHAT_FEATURE_DIR)).not.toMatch(/dangerouslySetInnerHTML\s*[:=]/)
    })

    it('không dùng innerHTML/insertAdjacentHTML/document.write trong Renderer', () => {
        const source = readAll(RENDERER_DIR)

        expect(source).not.toMatch(/\.innerHTML\s*=/)
        expect(source).not.toContain('insertAdjacentHTML')
        expect(source).not.toContain('document.write(')
    })

    it('không import rehype-raw (không có đường render HTML thô)', () => {
        const source = readAll(RENDERER_DIR)

        expect(source).not.toContain("from 'rehype-raw'")
        expect(source).not.toContain('"rehype-raw"')
    })

    it('không có phụ thuộc rehype-raw trong package.json', () => {
        const packageJson = readFileSync(join(process.cwd(), 'package.json'), 'utf8')

        expect(packageJson).not.toContain('rehype-raw')
    })
})
