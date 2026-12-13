/**
 * Schema sanitize TƯỜNG MINH và đã siết cho nội dung Markdown do model sinh ra (F7).
 *
 * Nguyên tắc:
 * - Bắt đầu từ `defaultSchema` của `rehype-sanitize` rồi THU HẸP: chỉ giữ thẻ/thuộc tính mà
 *   Markdown + GFM + footnote thật sự sinh ra.
 * - Không cho `style`, không cho `on*`, không cho `data-*` từ nội dung model, không cho `src`.
 * - `id` chỉ xuất hiện ở các thẻ do plugin footnote sinh ra; việc thêm tiền tố theo từng tin nhắn
 *   (D12) do `rehypeScopeIds` làm SAU sanitize, nên `clobber` của thư viện bị tắt để không tạo
 *   tiền tố hai lần làm hỏng liên kết `href="#..."`.
 * - `img` KHÔNG nằm trong danh sách thẻ: ảnh trong Markdown được `rehypeImagePlaceholder` đổi
 *   thành placeholder trước khi sanitize (D3).
 */
import { defaultSchema, type Options } from 'rehype-sanitize'

/**
 * Thẻ được phép. Không có: script, style, iframe, object, embed, form, link, meta, base, svg,
 * picture, source, img, div, details/summary, kbd, dl/dt/dd, video/audio.
 */
export const MARKDOWN_ALLOWED_TAGS = [
    'a',
    'blockquote',
    'br',
    'code',
    'del',
    'em',
    'h1',
    'h2',
    'h3',
    'h4',
    'h5',
    'h6',
    'hr',
    'input',
    'li',
    'ol',
    'p',
    'pre',
    'section',
    'span',
    'strong',
    'sub',
    'sup',
    'table',
    'tbody',
    'td',
    'th',
    'thead',
    'tr',
    'ul'
] as const

/**
 * Thuộc tính được phép cho từng thẻ.
 *
 * - `a`: chỉ `href` (component tự validate scheme) + metadata của footnote.
 * - `code`: chỉ `className` dạng `language-<token>` an toàn và `math-source` do guard của app đặt.
 * - `th`/`td`: chỉ `align` (component chuyển thành class, không render attribute thô).
 * - `span`: chỉ dùng cho placeholder ảnh do `rehypeImagePlaceholder` tạo; `title` chứa URL gốc để
 *   hiển thị dạng văn bản thuần.
 * - `input`: chỉ checkbox của task list, luôn `disabled`.
 */
export const MARKDOWN_ALLOWED_ATTRIBUTES: NonNullable<Options['attributes']> = {
    a: [
        'href',
        // id của mốc footnote (fnref) cần giữ để liên kết quay lại hoạt động; vẫn được namespace.
        'id',
        'ariaLabel',
        'ariaDescribedBy',
        'dataFootnoteRef',
        'dataFootnoteBackref',
        ['className', 'data-footnote-backref']
    ],
    h2: ['id', ['className', 'sr-only']],
    li: ['id', ['className', 'task-list-item']],
    ol: ['start', ['className', 'contains-task-list']],
    ul: [['className', 'contains-task-list']],
    section: ['dataFootnotes', ['className', 'footnotes']],
    span: ['title', ['className', 'image-placeholder']],
    // Một định nghĩa duy nhất cho `className`: sanitize chỉ dùng định nghĩa ĐẦU TIÊN nên không tách
    // thành hai entry (nếu tách, `math-source` sẽ bị loại và ngược lại `language-*` bị loại).
    code: [['className', /^language-[A-Za-z0-9+#._-]{1,32}$/, 'math-source']],
    th: ['align'],
    td: ['align'],
    input: [['type', 'checkbox'], ['disabled', true], 'checked', 'readOnly'],
    // Không có thuộc tính dùng chung nào: mọi thứ phải được khai báo theo thẻ ở trên.
    '*': []
}

/** Schema hoàn chỉnh dùng cho `rehype-sanitize`. */
export const MARKDOWN_SANITIZE_SCHEMA: Options = {
    ...defaultSchema,
    tagNames: [...MARKDOWN_ALLOWED_TAGS],
    attributes: MARKDOWN_ALLOWED_ATTRIBUTES,
    protocols: {
        // Chỉ ba scheme được phép; URL tương đối vẫn đi qua nhưng bị component loại bỏ.
        href: ['http', 'https', 'mailto']
    },
    required: {
        ...defaultSchema.required,
        input: { disabled: true, type: 'checkbox' }
    },
    // Tắt clobber của thư viện: `rehypeScopeIds` thêm tiền tố theo từng tin nhắn sau sanitize.
    clobber: [],
    clobberPrefix: '',
    strip: ['script', 'style', 'iframe', 'object', 'embed', 'form', 'link', 'meta', 'base', 'svg']
}
