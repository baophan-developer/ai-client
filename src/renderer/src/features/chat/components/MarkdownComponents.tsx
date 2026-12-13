/* eslint-disable react-refresh/only-export-components -- File này export factory ánh xạ phần tử
   Markdown (không phải component), nên Fast Refresh không áp dụng; tách nhỏ sẽ làm phân mảnh mapping. */
/**
 * Bộ ánh xạ phần tử Markdown → component MintCode (F7).
 *
 * Tách khỏi `MarkdownRenderer` để giữ file renderer nhỏ và để các phần tử trình bày (paragraph, tiêu
 * đề, danh sách, bảng, chú thích) tập trung một chỗ.
 *
 * An toàn:
 * - Không có `dangerouslySetInnerHTML`; mọi chữ đều do React escape.
 * - `code` trong khối `pre` do `CodeBlock` xử lý; `code` inline dùng `InlineCode`.
 * - `span.image-placeholder` (do `rehypeImagePlaceholder` tạo) → `ImagePlaceholder`, không có `<img>`.
 * - Tiêu đề bị hạ cấp: `h1→h3`, `h2→h4`, `h3→h5`, `h4..h6→h6` để không tạo outline cạnh tranh (D10).
 */
import type { ComponentProps, CSSProperties, ReactNode } from 'react'
import type { Element } from 'hast'
import type { Components } from 'react-markdown'
import { cn } from '@/shared/utils/cn'
import type { MessageVariant, RenderingLimits } from '../rendering.constants'
import { RENDERING_MESSAGES } from '../rendering.constants'
import { getHastText } from '../utils/hastText'
import { normalizeLanguage } from '../utils/languageRegistry'
import { MATH_SOURCE_CLASS } from '../utils/rehypeContentGuard'
import { IMAGE_PLACEHOLDER_CLASS } from '../utils/rehypeImagePlaceholder'
import { CodeBlock } from './CodeBlock'
import { ImagePlaceholder } from './ImagePlaceholder'
import { InlineCode } from './InlineCode'
import { MarkdownLink } from './MarkdownLink'
import { MathFallback } from './MathFallback'

/** Tuỳ chọn khi tạo bộ component. */
interface CreateMarkdownComponentsOptions {
    /** Biến thể hiển thị. */
    variant: MessageVariant
    /** Đang stream (khối mã cuối chưa highlight). */
    isStreaming: boolean
    /** Giới hạn render của biến thể. */
    limits: RenderingLimits
}

/** Kết quả đọc một khối `pre > code`. */
interface FencedCodeInfo {
    /** Ngôn ngữ đã chuẩn hóa. */
    language: ReturnType<typeof normalizeLanguage>
    /** Mã nguồn gốc (đã bỏ một `\n` cuối do Markdown thêm). */
    code: string
    /** Đây là nguồn công thức bị hạ cấp (không phải mã thật). */
    isMathSource: boolean
}

/** Bỏ đúng một ký tự xuống dòng ở cuối — quy ước copy của khối mã (D11). */
function trimTrailingNewline(value: string): string {
    return value.endsWith('\n') ? value.slice(0, -1) : value
}

/** Lấy danh sách class dạng chuỗi từ thuộc tính hast. */
function classNames(element: Element): string[] {
    const value = element.properties.className
    return Array.isArray(value) ? value.map(String) : []
}

/** Đọc ngôn ngữ + mã nguồn từ phần tử `pre`. */
function readFencedCode(node: Element | undefined): FencedCodeInfo | null {
    if (!node) return null

    const codeElement = node.children.find(
        (child) => child.type === 'element' && child.tagName === 'code'
    )
    if (!codeElement || codeElement.type !== 'element') return null

    const classes = classNames(codeElement)
    const languageClass = classes.find((name) => name.startsWith('language-'))
    const rawLanguage = languageClass ? languageClass.slice('language-'.length) : null

    return {
        language: normalizeLanguage(rawLanguage),
        code: trimTrailingNewline(getHastText(codeElement)),
        isMathSource: classes.includes(MATH_SOURCE_CLASS)
    }
}

/** Phần tử văn bản giữ nguyên xuống dòng mềm của reasoning (`white-space` do khung cha quyết định). */
const Paragraph = ({ children }: { children?: ReactNode }): React.JSX.Element => (
    <p className="my-2 break-words first:mt-0 last:mb-0">{children}</p>
)

/** Tạo một component tiêu đề đã hạ cấp, giữ `id` (nhãn chú thích) và class `sr-only`. */
function demotedHeading(level: 3 | 4 | 5 | 6, sizeClass: string) {
    return function MarkdownHeading({
        children,
        className,
        id
    }: {
        children?: ReactNode
        className?: string
        id?: string
    }): React.JSX.Element {
        const classes = cn(
            'mt-4 mb-2 break-words font-semibold text-on-surface first:mt-0',
            sizeClass,
            className
        )

        if (level === 3) {
            return (
                <h3 className={classes} id={id}>
                    {children}
                </h3>
            )
        }
        if (level === 4) {
            return (
                <h4 className={classes} id={id}>
                    {children}
                </h4>
            )
        }
        if (level === 5) {
            return (
                <h5 className={classes} id={id}>
                    {children}
                </h5>
            )
        }
        return (
            <h6 className={classes} id={id}>
                {children}
            </h6>
        )
    }
}

/** Danh sách không thứ tự. */
const UnorderedList = ({ children }: { children?: ReactNode }): React.JSX.Element => (
    <ul className="my-2 list-disc space-y-1 pl-5">{children}</ul>
)

/** Danh sách có thứ tự, giữ số bắt đầu. */
const OrderedList = ({
    children,
    start
}: {
    children?: ReactNode
    start?: number
}): React.JSX.Element => (
    <ol className="my-2 list-decimal space-y-1 pl-5" start={start}>
        {children}
    </ol>
)

/** Mục danh sách; task list bỏ dấu đầu dòng để checkbox đứng đầu. */
const ListItem = ({
    children,
    className,
    id
}: {
    children?: ReactNode
    className?: string
    id?: string
}): React.JSX.Element => (
    <li
        className={cn(
            'break-words',
            className?.includes('task-list-item') && 'list-none',
            className
        )}
        id={id}
    >
        {children}
    </li>
)

/** Trích dẫn. */
const Blockquote = ({ children }: { children?: ReactNode }): React.JSX.Element => (
    <blockquote className="my-3 border-l-2 border-outline-variant pl-3 text-on-surface-variant italic">
        {children}
    </blockquote>
)

/** Đường kẻ ngang. */
const Divider = (): React.JSX.Element => <hr className="my-4 border-outline-variant" />

/** Bảng có vùng cuộn ngang focus được bằng bàn phím. */
const MarkdownTable = ({ children }: { children?: ReactNode }): React.JSX.Element => (
    <div
        role="group"
        aria-label={RENDERING_MESSAGES.tableLabel}
        tabIndex={0}
        className="my-3 overflow-x-auto rounded-card border border-outline-variant focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
    >
        <table className="w-full border-collapse text-body-md">{children}</table>
    </div>
)

/** Dòng bảng: sọc nhẹ ở dòng chẵn theo token surface. */
const TableRow = ({ children }: { children?: ReactNode }): React.JSX.Element => (
    <tr className="even:bg-surface-container-low/60">{children}</tr>
)

/**
 * Ô tiêu đề bảng: `scope="col"` + căn lề theo Markdown.
 *
 * `hast-util-to-jsx-runtime` chuyển `align` thành `style.textAlign` (không truyền `align`), nên phải
 * đọc cả hai nguồn. `style` không bao giờ đến từ nội dung model (schema không cho `style`).
 */
const TableHeadCell = ({
    children,
    align,
    style
}: {
    children?: ReactNode
    align?: string
    style?: CSSProperties
}): React.JSX.Element => (
    <th
        scope="col"
        className={cn(
            'border-b border-outline-variant bg-surface-container-low px-2 py-1.5 font-semibold',
            alignmentClass(align ?? style?.textAlign)
        )}
    >
        {children}
    </th>
)

/** Ô dữ liệu bảng. */
const TableCell = ({
    children,
    align,
    style
}: {
    children?: ReactNode
    align?: string
    style?: CSSProperties
}): React.JSX.Element => (
    <td
        className={cn(
            'border-b border-outline-variant px-2 py-1.5 align-top',
            alignmentClass(align ?? style?.textAlign)
        )}
    >
        {children}
    </td>
)

/** Class căn lề từ thuộc tính `align` của GFM. */
function alignmentClass(align: string | undefined): string {
    if (align === 'center') return 'text-center'
    if (align === 'right') return 'text-right'
    return 'text-left'
}

/** Khu vực chú thích (footnote). */
const FootnoteSection = ({ children }: { children?: ReactNode }): React.JSX.Element => (
    <section
        aria-label={RENDERING_MESSAGES.footnotesLabel}
        className="mt-4 border-t border-outline-variant pt-2 text-label-lg text-on-surface-variant"
    >
        {children}
    </section>
)

/** Checkbox của task list: luôn disabled, không tương tác. */
const TaskCheckbox = ({ checked }: { checked?: boolean }): React.JSX.Element => (
    <input
        type="checkbox"
        checked={Boolean(checked)}
        readOnly
        disabled
        className="mr-1.5 align-middle accent-secondary"
        aria-label={checked ? 'Đã xong' : 'Chưa xong'}
    />
)

/** Khối `pre` không đọc được cấu trúc: vẫn hiển thị trong `pre` an toàn. */
const FallbackPre = ({ children }: { children?: ReactNode }): React.JSX.Element => (
    <pre className="my-3 overflow-x-auto rounded-card border border-outline-variant bg-primary-container px-3 py-2 font-mono text-mono-md text-inverse-on-surface">
        {children}
    </pre>
)

/** `span` mặc định (thường là output KaTeX): chuyển tiếp mọi thuộc tính còn lại. */
const RawSpan = ({ className, children, ...props }: ComponentProps<'span'>): React.JSX.Element => (
    <span className={className} {...props}>
        {children}
    </span>
)

/**
 * createMarkdownComponents
 *
 * Chức năng chính: tạo bộ `components` của `react-markdown` cho một biến thể hiển thị.
 *
 * @param options Biến thể, trạng thái stream và giới hạn render.
 * @returns Đối tượng `Components` dùng lại được giữa các lần render.
 *
 * @example
 * ```tsx
 * <ReactMarkdown components={createMarkdownComponents({ variant: 'answer', isStreaming: false, limits })} />
 * ```
 */
export function createMarkdownComponents(options: CreateMarkdownComponentsOptions): Components {
    const { variant, isStreaming, limits } = options

    return {
        p: ({ children }) => <Paragraph>{children}</Paragraph>,
        h1: demotedHeading(3, 'text-title-md'),
        h2: demotedHeading(4, 'text-body-lg'),
        h3: demotedHeading(5, 'text-body-md'),
        h4: demotedHeading(6, 'text-body-md'),
        h5: demotedHeading(6, 'text-body-md'),
        h6: demotedHeading(6, 'text-body-md'),
        ul: ({ children }) => <UnorderedList>{children}</UnorderedList>,
        ol: ({ children, start }) => <OrderedList start={start}>{children}</OrderedList>,
        li: ({ children, className, id }) => (
            <ListItem className={className} id={id}>
                {children}
            </ListItem>
        ),
        blockquote: ({ children }) => <Blockquote>{children}</Blockquote>,
        hr: () => <Divider />,
        strong: ({ children }) => <strong className="font-semibold">{children}</strong>,
        em: ({ children }) => <em className="italic">{children}</em>,
        del: ({ children }) => <del className="line-through">{children}</del>,
        br: () => <br />,
        sup: ({ children }) => <sup>{children}</sup>,
        sub: ({ children }) => <sub>{children}</sub>,
        table: ({ children }) => <MarkdownTable>{children}</MarkdownTable>,
        tr: ({ children }) => <TableRow>{children}</TableRow>,
        th: ({ children, align, style }) => (
            <TableHeadCell align={align} style={style}>
                {children}
            </TableHeadCell>
        ),
        td: ({ children, align, style }) => (
            <TableCell align={align} style={style}>
                {children}
            </TableCell>
        ),
        section: ({ children }) => <FootnoteSection>{children}</FootnoteSection>,
        input: ({ checked }) => <TaskCheckbox checked={checked} />,
        a: ({ href, children, node }) => (
            <MarkdownLink
                href={typeof href === 'string' ? href : undefined}
                text={node ? getHastText(node) : ''}
                id={typeof node?.properties.id === 'string' ? node.properties.id : undefined}
            >
                {children}
            </MarkdownLink>
        ),
        code: ({ className, children, node }) => {
            if (className?.includes(MATH_SOURCE_CLASS)) {
                return <MathFallback source={node ? getHastText(node) : ''} />
            }
            return <InlineCode className={className}>{children}</InlineCode>
        },
        pre: ({ children, node }) => {
            const fenced = readFencedCode(node)
            if (!fenced) return <FallbackPre>{children}</FallbackPre>
            if (fenced.isMathSource) return <MathFallback source={fenced.code} block />

            return (
                <CodeBlock
                    code={fenced.code}
                    language={fenced.language}
                    isStreaming={isStreaming}
                    variant={variant}
                    limits={limits}
                />
            )
        },
        span: ({
            className,
            children,
            title,
            // eslint-disable-next-line @typescript-eslint/no-unused-vars -- `node` phải bị loại khỏi props DOM.
            node: _node,
            ...props
        }) => {
            if (className?.includes(IMAGE_PLACEHOLDER_CLASS)) {
                return (
                    <ImagePlaceholder
                        alt={typeof children === 'string' ? children : ''}
                        url={typeof title === 'string' ? title : undefined}
                    />
                )
            }
            return (
                <RawSpan className={className} {...props}>
                    {children}
                </RawSpan>
            )
        }
    }
}
