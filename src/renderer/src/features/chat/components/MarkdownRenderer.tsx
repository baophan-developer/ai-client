/**
 * MarkdownRenderer
 *
 * Chức năng chính: render Markdown của AI theo pipeline AN TOÀN và thân thiện với streaming (F7).
 *
 * Pipeline (D1):
 * ```text
 * chuẩn hóa delimiter toán  →  remark-parse (+GFM, +math, +HTML thành text)
 *   →  mdast→hast  →  guard giới hạn  →  rehype-sanitize (schema siết)
 *   →  thêm tiền tố id theo tin nhắn  →  rehype-katex (chỉ node toán)
 *   →  phần tử React
 * ```
 * KaTeX và Shiki chỉ nhận cấu trúc đã sanitize; không có `rehype-raw`, không `dangerouslySetInnerHTML`.
 *
 * Streaming (D7): khi `streaming`, văn bản được chia thành các block cấp cao nhất; block đã xong
 * được memo theo nội dung nên không parse lại khi phần đuôi lớn lên. Khi stream kết thúc, toàn bộ
 * văn bản được parse MỘT lần, nên kết quả cuối luôn bằng full-parse (kể cả reference link, footnote
 * định nghĩa muộn, bảng hoàn chỉnh).
 *
 * Cách dùng:
 * @example
 * ```tsx
 * <MarkdownRenderer text={answer} streaming={isStreaming} messageId={message.id} />
 * <MarkdownRenderer text={reasoning} variant="reasoning" />
 * ```
 */
import { memo, useId, useMemo, type ComponentProps } from 'react'
import ReactMarkdown, { type Components } from 'react-markdown'
import remarkGfm from 'remark-gfm'
import remarkMath from 'remark-math'
import rehypeKatex, { type Options as KatexOptions } from 'rehype-katex'
import rehypeSanitize from 'rehype-sanitize'
import type { PluggableList } from 'unified'
import { cn } from '@/shared/utils/cn'
import 'katex/dist/katex.min.css'
import {
    ANSWER_RENDERING_LIMITS,
    REASONING_RENDERING_LIMITS,
    type MessageVariant,
    type RenderingLimits
} from '../rendering.constants'
import { normalizeMathDelimiters } from '../utils/mathDelimiters'
import { MARKDOWN_SANITIZE_SCHEMA } from '../utils/markdownSanitizeSchema'
import { rehypeContentGuard } from '../utils/rehypeContentGuard'
import { rehypeImagePlaceholder } from '../utils/rehypeImagePlaceholder'
import { rehypeScopeIds } from '../utils/rehypeScopeIds'
import { remarkLiteralHtml } from '../utils/remarkLiteralHtml'
import { splitMarkdownBlocks } from '../utils/splitMarkdownBlocks'
import { createMarkdownComponents } from './MarkdownComponents'

interface MarkdownRendererProps {
    /** Markdown gốc (không tin cậy). */
    text: string
    /** Đang stream: chia block, không highlight khối mã cuối. */
    streaming?: boolean
    /** Id tin nhắn, dùng làm tiền tố id để không đụng giữa các tin nhắn (D12). */
    messageId?: string
    /** Biến thể hiển thị (`reasoning` dùng typography nhỏ hơn + giới hạn thấp hơn). */
    variant?: MessageVariant
    /** Class bổ sung cho khối ngoài. */
    className?: string
}

/** Plugin remark ổn định, không tạo mảng mới mỗi lần render. */
const REMARK_PLUGINS: PluggableList = [remarkGfm, remarkMath, remarkLiteralHtml]

/**
 * Tuỳ chọn KaTeX an toàn (D6).
 *
 * - `trust: false`: `\href`, `\url`, `\includegraphics`, `\htmlClass`... bị vô hiệu.
 * - `strict: 'ignore'`: công thức lỗi không làm ồn console khi stream.
 * - `maxSize`/`maxExpand`: chặn công thức phình to và macro nở bùng.
 * - `output: 'htmlAndMathml'`: giữ MathML cho screen reader.
 */
const KATEX_OPTIONS: KatexOptions = {
    trust: false,
    strict: 'ignore',
    output: 'htmlAndMathml',
    maxSize: 50,
    maxExpand: 500
}

/** Tiền tố id duy nhất cho mỗi tin nhắn; chỉ giữ ký tự an toàn cho id/URL fragment. */
function createIdPrefix(messageId: string | undefined, fallbackId: string): string {
    const source = (messageId ?? fallbackId).replace(/[^A-Za-z0-9_-]/g, '')
    return `mc-${source.length > 0 ? source : 'message'}-`
}

/** Một block Markdown đã memo; không parse lại khi các block khác thay đổi. */
interface MarkdownBlockProps {
    /** Markdown của riêng block này. */
    text: string
    /** Tiền tố id của tin nhắn. */
    idPrefix: string
    /** Biến thể hiển thị. */
    variant: MessageVariant
    /** Block cuối đang được stream (chưa highlight mã). */
    isStreaming: boolean
    /** Giới hạn render. */
    limits: RenderingLimits
    /** Bộ component ổn định. */
    components: Components
    /** Danh sách plugin rehype ổn định cho tin nhắn. */
    rehypePlugins: PluggableList
}

/** Một đơn vị render Markdown độc lập (memo theo props). */
const MarkdownBlock = memo(function MarkdownBlock({
    text,
    components,
    rehypePlugins
}: MarkdownBlockProps): React.JSX.Element {
    return (
        <ReactMarkdown
            remarkPlugins={REMARK_PLUGINS}
            rehypePlugins={rehypePlugins}
            components={components}
        >
            {text}
        </ReactMarkdown>
    )
})

/** Con trỏ khi đang stream (animation duy nhất được phép). */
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
 * MarkdownRenderer
 *
 * Chức năng chính: hiển thị nội dung Markdown của AI (câu trả lời hoặc suy luận) an toàn, có GFM,
 * toán, syntax highlight và tối ưu cho streaming.
 *
 * @param props Văn bản, trạng thái stream, id tin nhắn, biến thể và class.
 * @returns Khối nội dung đã render.
 */
export function MarkdownRenderer({
    text,
    streaming = false,
    messageId,
    variant = 'answer',
    className
}: MarkdownRendererProps): React.JSX.Element {
    const fallbackId = useId()
    const idPrefix = useMemo(() => createIdPrefix(messageId, fallbackId), [messageId, fallbackId])
    const limits = variant === 'reasoning' ? REASONING_RENDERING_LIMITS : ANSWER_RENDERING_LIMITS

    // Chuẩn hóa delimiter toán trước khi parse (không đụng vào mã).
    const normalized = useMemo(() => normalizeMathDelimiters(text), [text])

    // Danh sách plugin chỉ tạo lại khi tiền tố hoặc giới hạn đổi (không phải mỗi delta stream).
    const rehypePlugins = useMemo<PluggableList>(
        () => [
            rehypeImagePlaceholder,
            // Plugin + settings (KHÔNG gọi sẵn factory): unified cần "attacher", không nhận transformer.
            [rehypeContentGuard, limits],
            [rehypeSanitize, MARKDOWN_SANITIZE_SCHEMA],
            [rehypeScopeIds, idPrefix],
            [rehypeKatex, KATEX_OPTIONS]
        ],
        [idPrefix, limits]
    )

    const components = useMemo(
        () => createMarkdownComponents({ variant, isStreaming: streaming, limits }),
        [limits, streaming, variant]
    )

    const blocks = useMemo(() => {
        if (!streaming) return [normalized]

        const split = splitMarkdownBlocks(normalized)
        // Quá nhiều block: parse một lần để tránh chi phí dựng/nhớ từng block.
        return split.length > limits.maxStreamingBlocks ? [normalized] : split
    }, [limits, normalized, streaming])

    return (
        <div
            className={cn(
                'text-body-md leading-relaxed break-words text-on-surface',
                variant === 'reasoning' && 'text-label-lg text-on-surface-variant',
                className
            )}
            data-message-content=""
            data-variant={variant}
        >
            {blocks.map((block, index) => (
                <MarkdownBlock
                    key={index}
                    text={block}
                    idPrefix={idPrefix}
                    variant={variant}
                    isStreaming={streaming && index === blocks.length - 1}
                    limits={limits}
                    components={components}
                    rehypePlugins={rehypePlugins}
                />
            ))}
            {streaming ? <Caret /> : null}
        </div>
    )
}
