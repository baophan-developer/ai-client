import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const html = readFileSync(join(process.cwd(), 'src', 'renderer', 'index.html'), 'utf8')

/** CSP hiện hành, lấy từ meta tag của Renderer. */
function readCsp(): string {
    const match = /http-equiv="Content-Security-Policy"[\s\S]*?content="([^"]+)"/.exec(html)
    return match?.[1] ?? ''
}

describe('Content Security Policy (F8 guard)', () => {
    it('giữ đúng CSP đã duyệt, không mở rộng nguồn nào', () => {
        expect(readCsp()).toBe(
            "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:"
        )
    })

    it('không có unsafe-eval, wildcard hay nguồn remote', () => {
        const csp = readCsp()

        expect(csp).not.toContain('unsafe-eval')
        expect(csp).not.toContain('wasm-unsafe-eval')
        expect(csp).not.toContain('*')
        expect(csp).not.toMatch(/https?:\/\//)
        expect(csp).not.toContain('ws:')
    })

    it('script chỉ từ chính app, style cho phép inline (KaTeX cần)', () => {
        const csp = readCsp()

        expect(csp).toContain("script-src 'self'")
        expect(csp).toContain("style-src 'self' 'unsafe-inline'")
        expect(csp).toContain("default-src 'self'")
    })
})
