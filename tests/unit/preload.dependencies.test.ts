import { readFileSync, readdirSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

/**
 * Hồi quy cho lỗi "module not found: zod" ở Preload.
 *
 * Preload chạy trong renderer bật `sandbox: true` và chỉ có `require` giới hạn cho vài module của
 * Electron. Nếu bundle Preload còn `require('zod')` (hoặc bất kỳ package node_modules nào) thì
 * toàn bộ Preload không nạp được → `window.api` undefined → app crash ngay khi một hook gọi IPC.
 *
 * Unit test thường không phát hiện được vì Vitest chạy Node (có đủ node_modules). Vì vậy test này
 * kiểm tra tĩnh: mã Preload không được import runtime từ `zod` hay từ các file `*.schema.ts`
 * (`import type` vẫn được phép vì bị xoá khi build).
 */

const PRELOAD_DIR = path.resolve(process.cwd(), 'src/preload')

/** Đọc mọi file TypeScript trực tiếp trong `src/preload`. */
function readPreloadSources(): Array<{ file: string; source: string }> {
    return readdirSync(PRELOAD_DIR)
        .filter((file) => file.endsWith('.ts'))
        .map((file) => ({
            file,
            source: readFileSync(path.join(PRELOAD_DIR, file), 'utf8')
        }))
}

describe('preload bundle không phụ thuộc node_modules', () => {
    it('không import runtime từ zod hoặc từ file schema (chỉ cho phép import type)', () => {
        const violations: string[] = []

        for (const { file, source } of readPreloadSources()) {
            // Bỏ toàn bộ khối `import type ... from '...'` (bị xoá khi build) trước khi kiểm tra.
            const runtimeSource = source.replace(
                /import\s+type\s+[\s\S]*?\s+from\s+['"][^'"]+['"]/gu,
                ''
            )
            const lines = runtimeSource.split('\n')

            lines.forEach((line, index) => {
                const trimmed = line.trim()

                if (/from\s+['"]zod['"]/u.test(trimmed)) {
                    violations.push(`${file}:${index + 1} import runtime từ zod`)
                }

                if (/from\s+['"][^'"]*\.schema['"]/u.test(trimmed)) {
                    violations.push(`${file}:${index + 1} import runtime từ file schema`)
                }

                if (/require\(\s*['"]zod['"]\s*\)/u.test(trimmed)) {
                    violations.push(`${file}:${index + 1} require('zod')`)
                }
            })
        }

        expect(violations).toEqual([])
    })
})
