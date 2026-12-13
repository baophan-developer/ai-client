import type { ComponentProps, ReactNode } from 'react'
import Markdown, { type Components } from 'react-markdown'
import remarkGfm from 'remark-gfm'
import rehypeSanitize from 'rehype-sanitize'
import { cn } from '@/shared/utils/cn'

interface MarkdownContentProps {
    /** Nội dung Markdown từ model. */
    text: string
    /** Đang stream: hiển thị con trỏ ở cuối. */
    streaming?: boolean
    /** Class bổ sung cho khối ngoài. */
    className?: string
}

/**
 * Chỉ cho phép liên kết web và anchor nội bộ.
 *
 * Link tương đối/file/javascript bị biến thành text thay vì điều hướng Renderer. Việc mở link
 * ngoài do Main xử lý (`setWindowOpenHandler`), Renderer không tự điều hướng.
 */
function safeHref(url: string | undefined): string | null {
    if (!url) return null

    const value = url.trim()
    if (value.startsWith('#')) return value

    try {
        const parsed = new URL(value)
        return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? value : null
    } catch {
        return null
    }
}

/** Một đoạn văn trong Markdown. */
const Paragraph = ({ children }: { children?: ReactNode }): React.JSX.Element => (
    <p className="my-2 break-words first:mt-0 last:mb-0">{children}</p>
)

/** Tiêu đề cấp 1–6 với cỡ chữ giảm dần. */
function heading(tag: 'h1' | 'h2' | 'h3' | 'h4' | 'h5' | 'h6', className: string) {
    return function Heading({ children }: { children?: ReactNode }): React.JSX.Element {
        const Tag = tag
        return (
            <Tag className={cn('mt-4 mb-2 break-words font-semibold first:mt-0', className)}>
                {children}
            </Tag>
        )
    }
}

/** Danh sách có thụt lề và khoảng cách giữa các mục. */
const UnorderedList = ({ children }: { children?: ReactNode }): React.JSX.Element => (
    <ul className="my-2 list-disc space-y-1 pl-5">{children}</ul>
)

/** Danh sách đánh số. */
const OrderedList = ({ children }: { children?: ReactNode }): React.JSX.Element => (
    <ol className="my-2 list-decimal space-y-1 pl-5">{children}</ol>
)

/** Mục danh sách. */
const ListItem = ({ children }: { children?: ReactNode }): React.JSX.Element => (
    <li className="break-words">{children}</li>
)

/** Khối mã nguồn có cuộn ngang, không làm vỡ bố cục. */
const Preformatted = ({ children }: { children?: ReactNode }): React.JSX.Element => (
    <div className="my-3 overflow-hidden rounded-card border border-outline-variant bg-surface-container-low">
        <pre className="overflow-x-auto p-3 font-mono text-label-md leading-relaxed">
            {children}
        </pre>
    </div>
)

/** Mã inline hoặc mã trong khối; khối đã có khung từ `pre`. */
const Code = ({
    className,
    children
}: {
    className?: string
    children?: ReactNode
}): React.JSX.Element => {
    const isFenced = typeof className === 'string' && className.startsWith('language-')

    return (
        <code
            className={cn(
                'font-mono text-label-md',
                !isFenced && 'rounded bg-surface-container px-1 py-0.5',
                className
            )}
        >
            {children}
        </code>
    )
}

/** Trích dẫn. */
const Blockquote = ({ children }: { children?: ReactNode }): React.JSX.Element => (
    <blockquote className="my-3 border-l-2 border-outline-variant pl-3 text-on-surface-variant italic">
        {children}
    </blockquote>
)

/** Bảng GFM có cuộn ngang. */
const Table = ({ children }: { children?: ReactNode }): React.JSX.Element => (
    <div className="my-3 overflow-x-auto">
        <table className="w-full border-collapse text-body-md">{children}</table>
    </div>
)

/** Ô tiêu đề bảng. */
const TableHeader = ({ children }: { children?: ReactNode }): React.JSX.Element => (
    <th className="border border-outline-variant bg-surface-container-low px-2 py-1.5 text-left font-semibold">
        {children}
    </th>
)

/** Ô dữ liệu bảng. */
const TableCell = ({ children }: { children?: ReactNode }): React.JSX.Element => (
    <td className="border border-outline-variant px-2 py-1.5 align-top">{children}</td>
)

/** Dòng kẻ ngang. */
const Divider = (): React.JSX.Element => <hr className="my-4 border-outline-variant" />

/** Liên kết web mở ở cửa sổ ngoài; link không an toàn chỉ còn text. */
const Link = ({ href, children }: { href?: string; children?: ReactNode }): React.JSX.Element => {
    const safe = safeHref(href)
    if (!safe) return <span>{children}</span>

    return (
        <a
            href={safe}
            target={safe.startsWith('#') ? undefined : '_blank'}
            rel={safe.startsWith('#') ? undefined : 'noreferrer noopener'}
            className="text-secondary underline underline-offset-2"
        >
            {children}
        </a>
    )
}

/** Ảnh không được tải từ Renderer; chỉ hiện mô tả thay thế. */
const Image = ({ alt }: { alt?: string }): React.JSX.Element => (
    <span className="text-on-surface-variant">[Hình ảnh{alt ? `: ${alt}` : ''}]</span>
)

/** Ô checkbox của task list GFM, chỉ đọc. */
const TaskCheckbox = ({ checked }: { checked?: boolean }): React.JSX.Element => (
    <input
        type="checkbox"
        checked={checked}
        readOnly
        disabled
        className="mr-1.5 align-middle accent-secondary"
        aria-label={checked ? 'Đã xong' : 'Chưa xong'}
    />
)

/** Ánh xạ phần tử Markdown sang token thiết kế của app. */
const markdownComponents: Components = {
    p: ({ children }) => <Paragraph>{children}</Paragraph>,
    h1: heading('h1', 'text-title-lg'),
    h2: heading('h2', 'text-title-md'),
    h3: heading('h3', 'text-title-md'),
    h4: heading('h4', 'text-label-lg'),
    h5: heading('h5', 'text-label-md'),
    h6: heading('h6', 'text-label-md'),
    ul: ({ children }) => <UnorderedList>{children}</UnorderedList>,
    ol: ({ children }) => <OrderedList>{children}</OrderedList>,
    li: ({ children }) => <ListItem>{children}</ListItem>,
    pre: ({ children }) => <Preformatted>{children}</Preformatted>,
    code: ({ className, children }) => <Code className={className}>{children}</Code>,
    blockquote: ({ children }) => <Blockquote>{children}</Blockquote>,
    table: ({ children }) => <Table>{children}</Table>,
    th: ({ children }) => <TableHeader>{children}</TableHeader>,
    td: ({ children }) => <TableCell>{children}</TableCell>,
    hr: () => <Divider />,
    a: ({ href, children }) => <Link href={href}>{children}</Link>,
    img: ({ alt }) => <Image alt={alt} />,
    input: ({ checked }) => <TaskCheckbox checked={checked} />,
    strong: ({ children }) => <strong className="font-semibold">{children}</strong>,
    em: ({ children }) => <em className="italic">{children}</em>,
    del: ({ children }) => <del className="line-through">{children}</del>
}

/** Plugin ổn định, không tạo mảng mới mỗi lần render. */
const REMARK_PLUGINS = [remarkGfm]
const REHYPE_PLUGINS = [rehypeSanitize]

/** Chỉ trả URL đã qua kiểm tra protocol; URL khác thành chuỗi rỗng để không điều hướng. */
const transformUrl = (url: string): string => safeHref(url) ?? ''

/** Con trỏ khi đang stream, đặt sau khối Markdown. */
const Caret = ({ className, ...props }: ComponentProps<'span'>): React.JSX.Element => (
    <span
        className={cn(
            'ml-0.5 inline-block h-4 w-0.5 translate-y-0.5 bg-secondary motion-safe:animate-pulse',
            className
        )}
        aria-hidden
        {...props}
    />
)

/**
 * MarkdownContent
 *
 * Chức năng chính: render câu trả lời Markdown (GFM) thành các phần tử HTML an toàn, dễ đọc.
 *
 * An toàn:
 * - Không bật `rehype-raw`; HTML thô trong Markdown bị escape thành text.
 * - `rehype-sanitize` lọc thẻ/thuộc tính nguy hiểm.
 * - Chỉ liên kết http/https/anchor; link khác chỉ còn text. Ảnh không được tải.
 *
 * @param props Nội dung, trạng thái stream và class ngoài.
 * @returns Khối Markdown đã định dạng.
 *
 * @example
 * ```tsx
 * <MarkdownContent text={answer} streaming={isStreaming} />
 * ```
 */
export function MarkdownContent({
    text,
    streaming = false,
    className
}: MarkdownContentProps): React.JSX.Element {
    return (
        <div
            className={cn('text-body-md leading-relaxed break-words text-on-surface', className)}
            data-message-content=""
        >
            <Markdown
                remarkPlugins={REMARK_PLUGINS}
                rehypePlugins={REHYPE_PLUGINS}
                components={markdownComponents}
                urlTransform={transformUrl}
            >
                {text}
            </Markdown>
            {streaming ? <Caret /> : null}
        </div>
    )
}
