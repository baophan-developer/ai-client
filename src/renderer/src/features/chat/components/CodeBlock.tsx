/**
 * CodeBlock
 *
 * Chức năng chính: hiển thị khối mã có nhãn ngôn ngữ, nút sao chép và syntax highlight lười (D5,
 * D11).
 *
 * Tính năng:
 * - Shiki chạy sau lần render văn bản thuần đầu tiên (không nằm trên đường tới hạn) và chỉ chạy khi
 *   khối mã đã đóng, không phải lúc đang stream.
 * - Token được render thành phần tử React: KHÔNG có `innerHTML`/`dangerouslySetInnerHTML`.
 * - Ngôn ngữ lạ, mã quá lớn/dòng quá dài, highlighter lỗi → mã thuần (không làm hỏng tin nhắn).
 * - Nút sao chép chép NGUYÊN VĂN mã (bỏ đúng một `\n` cuối do Markdown thêm vào), có phản hồi
 *   khoảng 2 giây qua `aria-live="polite"`.
 * - Vùng mã cuộn được bằng bàn phím (`tabIndex=0`) và có `aria-label` kèm ngôn ngữ.
 *
 * Cách dùng:
 * @example
 * ```tsx
 * <CodeBlock code="const a = 1" language="typescript" isStreaming={false} variant="answer" limits={ANSWER_RENDERING_LIMITS} />
 * ```
 */
import { useEffect, useMemo, useState, type ComponentProps } from 'react'
import { AlertTriangle, Check, Copy } from 'lucide-react'
import { Button } from '@/components/ui'
import { cn } from '@/shared/utils/cn'
import { useCopyToClipboard } from '@/shared/hooks/useCopyToClipboard'
import type { MessageVariant, RenderingLimits } from '../rendering.constants'
import { RENDERING_MESSAGES } from '../rendering.constants'
import {
    highlightCode,
    type HighlightedLine,
    type HighlightedToken
} from '../services/highlighter.service'
import { languageLabel, type SupportedLanguage } from '../utils/languageRegistry'

interface CodeBlockProps {
    /** Mã nguồn gốc (đã bỏ một `\n` cuối do Markdown thêm vào). */
    code: string
    /** Ngôn ngữ đã chuẩn hóa; `null` khi info string không an toàn/không hỗ trợ. */
    language: SupportedLanguage | null
    /** Khối mã đang mở (đang stream) nên chưa highlight. */
    isStreaming: boolean
    /** Biến thể hiển thị: `answer` mới highlight, `reasoning` dùng mã thuần. */
    variant: MessageVariant
    /** Giới hạn render của biến thể. */
    limits: RenderingLimits
    /** Class bổ sung. */
    className?: string
}

/** Độ dài dòng dài nhất; dùng để quyết định có highlight hay không. */
function longestLineLength(code: string): number {
    let longest = 0
    for (const line of code.split('\n')) {
        if (line.length > longest) longest = line.length
    }
    return longest
}

// ─────────────────────────── Styled parts ───────────────────────────

/** Khung khối mã: nền navy theo design-system, bo card, cắt phần tràn. */
const Frame = ({ className, ...props }: ComponentProps<'div'>): React.JSX.Element => (
    <div
        className={cn(
            'my-3 overflow-hidden rounded-card border border-outline-variant bg-primary-container text-inverse-on-surface',
            className
        )}
        {...props}
    />
)

/** Hàng đầu: nhãn ngôn ngữ + phản hồi sao chép + nút sao chép. */
const Header = ({ className, ...props }: ComponentProps<'div'>): React.JSX.Element => (
    <div
        className={cn('flex min-h-9 items-center justify-between gap-2 px-2 py-1', className)}
        {...props}
    />
)

/** Nhãn ngôn ngữ (mono, cỡ nhỏ). */
const LanguageLabel = ({ className, ...props }: ComponentProps<'span'>): React.JSX.Element => (
    <span
        className={cn('truncate font-mono text-mono-sm text-inverse-on-surface/70', className)}
        {...props}
    />
)

/** Cụm phản hồi + nút sao chép. */
const CopyRow = ({ className, ...props }: ComponentProps<'span'>): React.JSX.Element => (
    <span className={cn('flex shrink-0 items-center gap-1.5', className)} {...props} />
)

/** Chữ phản hồi khi sao chép (ẩn khi chưa có phản hồi). */
const CopyFeedback = ({
    failed,
    className,
    ...props
}: ComponentProps<'span'> & { failed: boolean }): React.JSX.Element => (
    <span
        className={cn('text-label-sm', failed ? 'text-error' : 'text-secondary', className)}
        {...props}
    />
)

/** Icon phản hồi lỗi. */
const FailedIcon = ({ className, ...props }: ComponentProps<'span'>): React.JSX.Element => (
    <span className={cn('shrink-0', className)} aria-hidden {...props}>
        <AlertTriangle className="size-4" />
    </span>
)

/** Nút sao chép (icon + nhãn cho screen reader). */
const CopyButton = ({ className, ...props }: ComponentProps<typeof Button>): React.JSX.Element => (
    <Button
        variant="ghost"
        size="icon-sm"
        className={cn('text-inverse-on-surface hover:bg-inverse-on-surface/10', className)}
        {...props}
    />
)

/** Vùng mã cuộn được, focus được bằng bàn phím. */
const ScrollArea = ({ className, ...props }: ComponentProps<'pre'>): React.JSX.Element => (
    <pre
        className={cn(
            'overflow-x-auto px-3 pb-3 font-mono text-mono-md leading-relaxed focus-visible:ring-2 focus-visible:ring-secondary focus-visible:outline-none',
            className
        )}
        tabIndex={0}
        {...props}
    />
)

/** Mã thuần khi chưa/không highlight. */
const PlainCode = ({ code }: { code: string }): React.JSX.Element => <code>{code}</code>

/** Một token đã tô màu, render bằng phần tử React (không có HTML thô). */
const Token = ({ token }: { token: HighlightedToken }): React.JSX.Element => (
    <span
        className={cn(
            token.italic && 'italic',
            token.bold && 'font-semibold',
            token.underline && 'underline'
        )}
        style={token.color ? { color: token.color } : undefined}
    >
        {token.content}
    </span>
)

/** Toàn bộ dòng token; dùng text `\n` để copy/selection giữ đúng xuống dòng. */
const HighlightedCode = ({ lines }: { lines: HighlightedLine[] }): React.JSX.Element => (
    <code>
        {lines.map((line, lineIndex) => (
            <span key={lineIndex}>
                {line.map((token, tokenIndex) => (
                    <Token key={tokenIndex} token={token} />
                ))}
                {lineIndex < lines.length - 1 ? '\n' : null}
            </span>
        ))}
    </code>
)

// ─────────────────────────── Component ───────────────────────────

/**
 * CodeBlock
 *
 * Chức năng chính: render một khối mã của AI an toàn và tiện sao chép.
 *
 * @param props Mã, ngôn ngữ, trạng thái stream, biến thể và giới hạn.
 * @returns Khối mã kèm header và nút sao chép.
 */
export function CodeBlock({
    code,
    language,
    isStreaming,
    variant,
    limits,
    className
}: CodeBlockProps): React.JSX.Element {
    // Kết quả highlight gắn với khóa `language + code` để khi mã đổi, kết quả cũ không bị dùng nhầm.
    const [highlighted, setHighlighted] = useState<{
        key: string
        lines: HighlightedLine[] | null
    } | null>(null)
    const { status, copy } = useCopyToClipboard()

    const longestLine = useMemo(() => longestLineLength(code), [code])
    const canHighlight =
        variant === 'answer' &&
        language !== null &&
        !isStreaming &&
        code.length > 0 &&
        code.length <= limits.maxCodeCharsForHighlight &&
        longestLine <= limits.maxCodeLineChars

    const highlightKey = canHighlight && language !== null ? `${language}\u0000${code}` : null
    const lines =
        highlightKey !== null && highlighted?.key === highlightKey ? highlighted.lines : null

    useEffect(() => {
        if (highlightKey === null || language === null) return

        let cancelled = false
        void highlightCode(language, code).then((result) => {
            // Chỉ setState trong callback async (không phải thân effect) để tránh render nối tiếp.
            if (!cancelled) setHighlighted({ key: highlightKey, lines: result })
        })

        return () => {
            cancelled = true
        }
    }, [code, highlightKey, language])

    const label = language ? languageLabel(language) : RENDERING_MESSAGES.plainCode
    const feedback =
        status === 'copied'
            ? RENDERING_MESSAGES.copied
            : status === 'failed'
              ? RENDERING_MESSAGES.copyFailed
              : ''

    return (
        <Frame className={className} data-code-block="">
            <Header>
                {variant === 'answer' ? <LanguageLabel>{label}</LanguageLabel> : <span />}
                <CopyRow>
                    {status === 'failed' ? <FailedIcon /> : null}
                    <CopyFeedback failed={status === 'failed'} aria-live="polite">
                        {feedback}
                    </CopyFeedback>
                    <CopyButton
                        aria-label={RENDERING_MESSAGES.copyCodeAria(label)}
                        title={RENDERING_MESSAGES.copyCode}
                        onClick={() => {
                            void copy(code)
                        }}
                    >
                        {status === 'copied' ? (
                            <Check className="size-4" aria-hidden />
                        ) : (
                            <Copy className="size-4" aria-hidden />
                        )}
                    </CopyButton>
                </CopyRow>
            </Header>
            <ScrollArea aria-label={RENDERING_MESSAGES.codeAriaLabel(label)}>
                {lines ? <HighlightedCode lines={lines} /> : <PlainCode code={code} />}
            </ScrollArea>
        </Frame>
    )
}
