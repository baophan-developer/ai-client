import { render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { MarkdownRenderer } from '@/features/chat/components/MarkdownRenderer'

/**
 * Danh sách thẻ được phép xuất hiện trong DOM sau khi render.
 *
 * Gồm thẻ do Markdown/GFM/footnote sinh ra, thẻ do component MintCode tạo (button, svg icon) và các
 * thẻ MathML do KaTeX sinh ra.
 */
const ALLOWED_TAGS = new Set([
    'a',
    'annotation',
    'blockquote',
    'br',
    'button',
    'circle',
    'code',
    'del',
    'div',
    'em',
    'h3',
    'h4',
    'h5',
    'h6',
    'hr',
    'line',
    'input',
    'li',
    'math',
    'menclose',
    'mfrac',
    'mi',
    'mmultiscripts',
    'mn',
    'mo',
    'mover',
    'mpadded',
    'mphantom',
    'mroot',
    'mrow',
    'msqrt',
    'mspace',
    'msub',
    'msubsup',
    'msup',
    'mtable',
    'mtd',
    'mtext',
    'mtr',
    'munder',
    'munderover',
    'none',
    'ol',
    'p',
    'path',
    'polyline',
    'pre',
    'rect',
    'section',
    'semantics',
    'span',
    'strong',
    'sub',
    'sup',
    'svg',
    'table',
    'tbody',
    'td',
    'th',
    'thead',
    'tr',
    'ul'
])

/** Thuộc tính được phép (so khớp chữ thường; `aria-*`/`data-*` luôn được phép). */
const ALLOWED_ATTRIBUTES = new Set([
    'align',
    'checked',
    'class',
    'd',
    'disabled',
    'fill',
    'height',
    'href',
    'id',
    'readonly',
    'role',
    'scope',
    'stroke',
    'stroke-linecap',
    'stroke-linejoin',
    'stroke-width',
    'style',
    'tabindex',
    'title',
    'type',
    'viewbox',
    'width',
    'xmlns'
])

/** Quét DOM và trả về danh sách vi phạm (rỗng = an toàn). */
function scanDom(container: HTMLElement): string[] {
    const problems: string[] = []

    for (const element of Array.from(container.querySelectorAll('*'))) {
        const tag = element.tagName.toLowerCase()
        if (!ALLOWED_TAGS.has(tag)) problems.push(`thẻ không được phép: ${tag}`)

        // Icon lucide (chỉ app dùng, không phải nội dung model) có nhiều thuộc tính SVG hình học.
        const insideAppIcon = element.closest('svg.lucide') !== null

        for (const attribute of Array.from(element.attributes)) {
            const name = attribute.name.toLowerCase()
            const allowed =
                ALLOWED_ATTRIBUTES.has(name) || name.startsWith('aria-') || name.startsWith('data-')

            if (!allowed && !insideAppIcon) {
                problems.push(`thuộc tính không được phép: ${name} trên ${tag}`)
            }
            if (name.startsWith('on')) problems.push(`handler không được phép: ${name}`)
            if (name === 'src' || name === 'srcset')
                problems.push(`nguồn ảnh không được phép: ${name}`)

            if (name === 'href') {
                const href = attribute.value.trim()
                const safe = href === '' || href.startsWith('#') || /^(https?|mailto):/i.test(href)
                if (!safe) problems.push(`href không an toàn: ${href.slice(0, 40)}`)
            }
        }

        if (tag === 'svg' && !(element.getAttribute('class') ?? '').includes('lucide')) {
            problems.push('svg không phải icon của app')
        }
    }

    for (const forbidden of [
        'script',
        'iframe',
        'object',
        'embed',
        'form',
        'style',
        'link',
        'meta',
        'base',
        'img',
        'picture',
        'source',
        'video',
        'audio'
    ]) {
        if (container.querySelector(forbidden)) problems.push(`phần tử bị cấm: ${forbidden}`)
    }

    return problems
}

/** Payload tấn công/abuse dùng cho cả câu trả lời và phần suy luận. */
const ABUSE_CORPUS: readonly string[] = [
    '<script>alert(1)</script>',
    '<img src=x onerror=alert(1)>',
    '<svg onload=alert(1)></svg>',
    '<iframe src="https://evil.example"></iframe>',
    '<object data="x"></object><embed src="x">',
    '<form action="https://evil.example"><input name="x"></form>',
    '<style>body{display:none}</style>',
    '<base href="https://evil.example">',
    '<meta http-equiv="refresh" content="0;url=https://evil.example">',
    '<link rel="stylesheet" href="https://evil.example/x.css">',
    '[js](javascript:alert(1))',
    '[js hoa](JaVaScRiPt:alert(1))',
    '[mã hóa](java%0Ascript:alert(1))',
    '[tab](java\tscript:alert(1))',
    '[data](data:text/html;base64,PHNjcmlwdD4=)',
    '[file](file:///C:/bi-mat.txt)',
    '[blob](blob:https://evil.example/x)',
    '[tương đối](//evil.example/path)',
    '[tương đối 2](/relative/path)',
    '[creds](https://user:pass@evil.example/)',
    '[tham chiếu][x]\n\n[x]: javascript:alert(1)',
    '[tiêu đề](https://example.com "a\\" onmouseover=alert(1)")',
    '![ảnh js](javascript:alert(1))',
    '![ảnh data](data:image/svg+xml,<svg onload=alert(1)>)',
    '![ảnh xa](https://evil.example/x.png)',
    '| a | b |\n| - | - |\n| <script>alert(1)</script> | [x](javascript:alert(1)) |\n| <img src=x onerror=1> | <svg onload=1> |',
    '- <script>x</script>\n- [y](javascript:1)\n- <iframe src=x></iframe>',
    '> <iframe src=x></iframe>\n>\n> [z](javascript:1)',
    '```js"><script>alert(1)</script>\nx = 1\n```',
    'Chú thích[^__proto__] và [^constructor] và [^prototype]\n\n[^__proto__]: a\n[^constructor]: b\n[^prototype]: c',
    '# name\n\n## id\n\n### location\n\n#### document',
    '[văn bản \u202Egnp.exe](https://example.com)',
    '[zero](https://example.com/\u200B)',
    'Tự động https://example.com và www.example.com và a@b.c',
    '<details open><summary>x</summary>y</details>',
    '<math><mtext><script>alert(1)</script></mtext></math>'
]

describe('Abuse/XSS corpus', () => {
    it('câu trả lời chỉ tạo thẻ/thuộc tính trong allowlist', () => {
        for (const payload of ABUSE_CORPUS) {
            const { container, unmount } = render(<MarkdownRenderer text={payload} />)
            expect(scanDom(container).join(' | '), payload).toBe('')
            unmount()
        }
    })

    it('phần suy luận dùng cùng pipeline an toàn', () => {
        for (const payload of ABUSE_CORPUS) {
            const { container, unmount } = render(
                <MarkdownRenderer text={payload} variant="reasoning" />
            )
            expect(scanDom(container).join(' | '), payload).toBe('')
            unmount()
        }
    })

    it('không bao giờ tạo ảnh, kể cả khi ảnh có alt/URL nguy hiểm', () => {
        const { container } = render(
            <MarkdownRenderer
                text={ABUSE_CORPUS.filter((item) => item.includes('![')).join('\n\n')}
            />
        )

        expect(container.querySelector('img')).toBeNull()
        expect(container.querySelectorAll('[src]')).toHaveLength(0)
        expect(container.textContent).toContain('Hình ảnh không được tải')
    })

    it('HTML thô hiện dạng ký tự, không bị diễn giải', () => {
        const { container } = render(<MarkdownRenderer text={'<b>x</b> <script>y</script>'} />)

        expect(container.textContent).toContain('<b>x</b>')
        expect(container.textContent).toContain('<script>y</script>')
        expect(container.querySelector('b')).toBeNull()
        expect(container.querySelector('script')).toBeNull()
    })
})

describe('KaTeX abuse corpus', () => {
    const MATH_CORPUS: readonly string[] = [
        '$\\href{javascript:alert(1)}{bấm}$',
        '$\\url{https://evil.example}$',
        '$\\includegraphics{x.png}$',
        '$\\htmlClass{x}{y}$',
        '$\\htmlStyle{color:red}{y}$',
        '$\\htmlId{a}{y}$',
        '$\\htmlData{a}{y}$',
        '$\\def\\a{\\a\\a}\\a$',
        `$${'\\frac{' + '1}{'.repeat(60) + '2' + '}'.repeat(60)}$`,
        '$x^{999999999}$',
        '$\\frac{1}{$',
        '$' + ' + '.repeat(3_000) + 'x$'
    ]

    it('không tạo phần tử hoạt động và không treo UI', () => {
        const started = Date.now()

        for (const payload of MATH_CORPUS) {
            const { container, unmount } = render(<MarkdownRenderer text={payload} />)

            expect(container.querySelector('a[href^="javascript"]')).toBeNull()
            expect(container.querySelector('a[href^="https://evil"]')).toBeNull()
            expect(container.querySelector('script')).toBeNull()
            expect(container.querySelector('img')).toBeNull()
            unmount()
        }

        expect(Date.now() - started).toBeLessThan(2_000)
    })
})
