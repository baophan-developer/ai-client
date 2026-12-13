import { render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { MarkdownRenderer } from '@/features/chat/components/MarkdownRenderer'
import { ANSWER_RENDERING_LIMITS } from '@/features/chat/rendering.constants'

/** Render một đoạn Markdown của AI và trả về container. */
function renderMarkdown(
    text: string,
    props: Partial<Parameters<typeof MarkdownRenderer>[0]> = {}
): HTMLElement {
    const { container } = render(<MarkdownRenderer text={text} {...props} />)
    return container
}

describe('MarkdownRenderer — cấu trúc', () => {
    it('hạ cấp tiêu đề: h1→h3, h2→h4, h3→h5, h4..h6→h6', () => {
        const container = renderMarkdown(
            '# Một\n\n## Hai\n\n### Ba\n\n#### Bốn\n\n##### Năm\n\n###### Sáu'
        )

        expect(container.querySelector('h1')).toBeNull()
        expect(container.querySelector('h2')).toBeNull()
        expect(container.querySelector('h3')?.textContent).toBe('Một')
        expect(container.querySelector('h4')?.textContent).toBe('Hai')
        expect(container.querySelector('h5')?.textContent).toBe('Ba')
        expect(container.querySelectorAll('h6')).toHaveLength(3)
    })

    it('render đậm, nghiêng, gạch ngang, danh sách lồng và danh sách có số bắt đầu', () => {
        const container = renderMarkdown(
            '**đậm** *nghiêng* ~~bỏ~~\n\n- một\n  - lồng\n\n3. ba\n4. bốn'
        )

        expect(container.querySelector('strong')?.textContent).toBe('đậm')
        expect(container.querySelector('em')?.textContent).toBe('nghiêng')
        expect(container.querySelector('del')?.textContent).toBe('bỏ')
        expect(container.querySelectorAll('ul ul li')).toHaveLength(1)
        expect(container.querySelector('ol')?.getAttribute('start')).toBe('3')
    })

    it('task list render checkbox disabled, không tương tác', () => {
        const container = renderMarkdown('- [x] xong\n- [ ] chưa')

        const checkboxes = container.querySelectorAll('input[type="checkbox"]')
        expect(checkboxes).toHaveLength(2)
        expect(checkboxes[0]).toBeDisabled()
        expect(checkboxes[0]).toBeChecked()
        expect(checkboxes[1]).not.toBeChecked()
    })

    it('bảng có th scope, căn lề theo Markdown và vùng cuộn focus được', () => {
        const container = renderMarkdown('| Tên | Số |\n| :-- | --: |\n| A | 1 |')

        const head = container.querySelector('th')
        expect(head?.getAttribute('scope')).toBe('col')
        expect(head?.className).toContain('text-left')

        const cells = container.querySelectorAll('td')
        expect(cells[1]?.className).toContain('text-right')

        const scroll = container.querySelector('[role="group"]')
        expect(scroll?.getAttribute('aria-label')).toBe('Bảng dữ liệu')
        expect(scroll?.getAttribute('tabindex')).toBe('0')
    })

    it('chú thích được namespace theo tin nhắn và liên kết nội bộ vẫn khớp id', () => {
        const { container } = render(
            <div>
                <MarkdownRenderer text={'Một[^a]\n\n[^a]: chú thích một'} messageId="mot" />
                <MarkdownRenderer text={'Hai[^a]\n\n[^a]: chú thích hai'} messageId="hai" />
            </div>
        )

        const ids = Array.from(container.querySelectorAll('[id]')).map((node) => node.id)
        expect(new Set(ids).size).toBe(ids.length)
        expect(ids.every((id) => id.startsWith('mc-'))).toBe(true)

        for (const anchor of Array.from(container.querySelectorAll('a[href^="#"]'))) {
            const target = anchor.getAttribute('href')?.slice(1) ?? ''
            expect(container.querySelector(`[id="${target}"]`), target).not.toBeNull()
        }
        for (const described of Array.from(container.querySelectorAll('[aria-describedby]'))) {
            const target = described.getAttribute('aria-describedby') ?? ''
            expect(container.querySelector(`[id="${target}"]`), target).not.toBeNull()
        }
    })

    it('footnote label __proto__/constructor không làm lỗi và vẫn được namespace', () => {
        const container = renderMarkdown(
            'A[^__proto__] B[^constructor] C[^prototype]\n\n[^__proto__]: một\n[^constructor]: hai\n[^prototype]: ba'
        )

        const ids = Array.from(container.querySelectorAll('[id]')).map((node) => node.id)
        expect(ids.length).toBeGreaterThan(0)
        expect(ids.every((id) => id.startsWith('mc-'))).toBe(true)
    })

    it('xuống dòng cứng và ký tự escape được giữ đúng', () => {
        const container = renderMarkdown('dòng một  \ndòng hai\n\n\\*không nghiêng\\*')

        expect(container.querySelectorAll('br')).toHaveLength(1)
        expect(container.textContent).toContain('*không nghiêng*')
    })

    it('giữ văn bản tiếng Việt, CJK, emoji ZWJ và RTL', () => {
        const container = renderMarkdown(
            'Tiếng Việt: Nguyễn Hữu Phan — 中文文字 — 👨‍👩‍👧‍👦 — مرحبا بالعالم'
        )

        expect(container.textContent).toContain('Nguyễn Hữu Phan')
        expect(container.textContent).toContain('中文文字')
        expect(container.textContent).toContain('👨‍👩‍👧‍👦')
        expect(container.textContent).toContain('مرحبا بالعالم')
    })

    it('chuỗi dài không có khoảng trắng không làm vỡ bố cục', () => {
        const long = 'a'.repeat(5_000)
        const container = renderMarkdown(long)

        expect(container.textContent).toContain(long)
    })

    it('lồng quá sâu được làm phẳng thay vì treo', () => {
        const container = renderMarkdown('> '.repeat(200) + 'sâu')

        expect(container.textContent).toContain('sâu')
    })

    it('bảng quá nhiều ô được hạ cấp thành văn bản', () => {
        const rows = Array.from({ length: 40 }, () => `| ${'x | '.repeat(30)}`).join('\n')
        const header = `| ${'cột | '.repeat(30)}`
        const separator = `| ${'--- | '.repeat(30)}`
        const container = renderMarkdown(`${header}\n${separator}\n${rows}`)

        expect(container.querySelector('table')).toBeNull()
        expect(container.textContent?.length).toBeGreaterThan(0)
    })
})

describe('MarkdownRenderer — an toàn nội dung đặc biệt', () => {
    it('HTML thô hiện dạng văn bản, không tạo phần tử', () => {
        const container = renderMarkdown(
            '<b>đậm</b>\n\n<div onclick="alert(1)">khối</div>\n\n<script>alert(1)</script>'
        )

        expect(container.querySelector('b')).toBeNull()
        expect(container.querySelector('script')).toBeNull()
        expect(container.querySelector('[onclick]')).toBeNull()
        expect(container.textContent).toContain('<b>đậm</b>')
        expect(container.textContent).toContain('<div onclick="alert(1)">khối</div>')
        expect(container.textContent).toContain('<script>alert(1)</script>')
    })

    it('ảnh chỉ tạo placeholder, không có img và không có src', () => {
        const container = renderMarkdown('![Sơ đồ](https://evil.example/x.png)')

        expect(container.querySelector('img')).toBeNull()
        expect(container.querySelector('[src]')).toBeNull()
        expect(container.textContent).toContain('Hình ảnh không được tải')
        expect(container.textContent).toContain('Sơ đồ')
    })

    it('bảng và danh sách chứa HTML không sinh phần tử thực thi', () => {
        const container = renderMarkdown(
            '| a | b |\n| - | - |\n| <script>x</script> | <img src=x onerror=1> |\n\n- <iframe src=x></iframe>'
        )

        expect(container.querySelector('script')).toBeNull()
        expect(container.querySelector('img')).toBeNull()
        expect(container.querySelector('iframe')).toBeNull()
    })
})

describe('MarkdownRenderer — toán', () => {
    it('render công thức inline và display', () => {
        const container = renderMarkdown('Có $a^2$ và:\n\n$$\n\\frac{1}{2}\n$$')

        expect(container.querySelectorAll('.katex').length).toBeGreaterThanOrEqual(2)
        expect(container.querySelector('.katex-display')).not.toBeNull()
    })

    it('đổi delimiter \\( \\) và \\[ \\] ngoài mã', () => {
        const container = renderMarkdown('Một \\(a^2\\) và\n\n\\[\nb = 2\n\\]')

        expect(container.querySelectorAll('.katex').length).toBeGreaterThanOrEqual(2)
    })

    it('các lệnh nguy hiểm của KaTeX không tạo phần tử hoạt động', () => {
        const container = renderMarkdown(
            '\\href{javascript:alert(1)}{bấm} \\url{https://evil.example} \\htmlStyle{color:red}{x} \\includegraphics{x.png}'
        )

        expect(container.querySelector('a[href^="javascript"]')).toBeNull()
        expect(container.querySelector('a[href^="https://evil"]')).toBeNull()
        expect(container.querySelector('img')).toBeNull()
    })

    it('công thức lỗi không làm hỏng tin nhắn', () => {
        const container = renderMarkdown('Trước $\\frac{1}{$ sau')

        expect(container.textContent).toContain('Trước')
        expect(container.textContent).toContain('sau')
    })

    it('vượt trần số công thức thì hạ cấp phần vượt thành nguồn', () => {
        const formulas = Array.from(
            { length: ANSWER_RENDERING_LIMITS.maxMathNodes + 5 },
            (_unused, index) => `$x_{${index}}$`
        )
        const container = renderMarkdown(formulas.join(' '))

        expect(container.querySelectorAll('.katex').length).toBeLessThanOrEqual(
            ANSWER_RENDERING_LIMITS.maxMathNodes
        )
        expect(container.querySelectorAll('[data-math-fallback]').length).toBeGreaterThan(0)
    })

    it('công thức quá dài hiển thị nguồn dạng mã kèm ghi chú', () => {
        const longFormula = '$x' + ' + y'.repeat(2_000) + '$'
        const container = renderMarkdown(longFormula)

        expect(container.querySelector('[data-math-fallback]')).not.toBeNull()
    })

    it('ghi nhận hành vi với ký hiệu tiền tệ dùng $', () => {
        // Heuristic hẹp: `$` đứng sau chữ số (kiểu "100$") được escape thành `\$` để không ghép cặp
        // với một `$` tiền tệ khác. Đây là lỗi thật đã kiểm chứng bằng test trước heuristic.
        const prices = render(<MarkdownRenderer text="Giá 100$ và 200$ hôm nay." />)
        expect(prices.container.querySelector('.katex')).toBeNull()
        expect(prices.container.textContent).toContain('Giá 100$ và 200$ hôm nay.')
        prices.unmount()

        const single = render(<MarkdownRenderer text="Mua $5 thôi?" />)
        expect(single.container.querySelector('.katex')).toBeNull()
        expect(single.container.textContent).toContain('Mua $5 thôi?')
        single.unmount()

        const prefix = render(<MarkdownRenderer text="Giá US$ 20 hôm nay." />)
        expect(prefix.container.querySelector('.katex')).toBeNull()
        expect(prefix.container.textContent).toContain('US$ 20')
        prefix.unmount()
    })

    it('công thức hợp lệ cạnh giá tiền vẫn render', () => {
        const container = renderMarkdown('Giá 100$ và $x^2$ cùng tồn tại.')

        expect(container.querySelectorAll('.katex')).toHaveLength(1)
        expect(container.textContent).toContain('Giá 100$')
    })
})

describe('MarkdownRenderer — giới hạn và streaming', () => {
    it('streaming không ném lỗi với hàng rào, bảng và link chưa đóng', () => {
        const prefixes = [
            'Đang trả lời ```ts\nconst a = 1',
            '| a | b |\n| - |',
            'Một [liên kết',
            '**đậm chưa đóng',
            '$$\nx = 1'
        ]

        for (const text of prefixes) {
            expect(() => renderMarkdown(text, { streaming: true })).not.toThrow()
        }
    })

    it('render theo block khi stream cho kết quả cuối giống full parse', () => {
        const text =
            '# Tiêu đề\n\nĐoạn một với **đậm**.\n\n```ts\nconst a = 1\n```\n\n| a | b |\n| - | - |\n| 1 | 2 |\n\nKết thúc.'

        const streaming = render(<MarkdownRenderer text={text} streaming />)
        const streamedHtml = streaming.container.innerHTML
        streaming.rerender(<MarkdownRenderer text={text} streaming={false} />)
        const completedHtml = streaming.container.innerHTML
        streaming.unmount()

        const direct = render(<MarkdownRenderer text={text} />)

        expect(completedHtml).toBe(direct.container.innerHTML)
        expect(streamedHtml).not.toBe('')
    })

    it('giữ con trỏ khi đang stream và bỏ khi xong', () => {
        const { container, rerender } = render(<MarkdownRenderer text="Đang viết" streaming />)
        expect(container.querySelector('[aria-hidden="true"]')).not.toBeNull()

        rerender(<MarkdownRenderer text="Đang viết" streaming={false} />)
        expect(container.querySelector('[aria-hidden="true"]')).toBeNull()
    })
})
