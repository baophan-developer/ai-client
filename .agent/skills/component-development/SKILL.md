---
name: component-development
description: How to create React components in this project using the "styled parts" pattern (Tailwind classes live in small named components outside the main render), with mandatory Vietnamese JSDoc (purpose, features, usage). Use when creating or modifying any .tsx component.
---

# Component Development Skill

Read `design-system/SKILL.md` for tokens and sticker sheets before styling.

# 1. Where Does the Component Go?

| Type                                   | Location                         |
| -------------------------------------- | -------------------------------- |
| shadcn/ui primitive (Button, Input...) | `components/ui/`                 |
| App shell (sidebar, header, layout)    | `components/layout/`             |
| Shared, used by 2+ features            | `components/common/`             |
| Used by one feature only               | `features/<feature>/components/` |

**Before creating anything**: search for an existing component. Reuse over duplicate.

# 2. Core Pattern: Styled Parts

Tailwind classes NEVER appear in the main component's returned JSX. They live in small, named "styled parts" defined **above** the main component. The main component only holds logic and composition, so it reads like a structure outline.

```text
Main component  = logic + conditions + composition of parts
Styled part     = one element + its classes (+ variants)
```

## Rules for styled parts

1. Defined in the same file, above the main component, under a `// Styled parts` section.
2. Name by **role** in PascalCase (`Container`, `Avatar`, `Bubble`, `Toolbar`). Not `StyledDiv`.
3. One native element per part. Type props with `ComponentProps<'div'>` (it already includes `children`, so no `PropsWithChildren` needed).
4. Accept `className` and merge it **last** with `cn()` so callers can override.
5. Spread the remaining props (`...props`) onto the element.
6. Custom props (`isUser`, `variant`) are **destructured and not spread** onto the DOM element.
7. Several visual variants: use `cva` inside the part.
8. Icon sizing and decorative classes belong in the part that renders the icon, not in the main render.
9. The main component only passes through its own `className` prop and variant props. No literal class strings in its JSX.
10. Extract to `<ComponentName>.styles.tsx` when the file has more than about 5 parts or a part is reused by a sibling component.

# 3. Other Rules

- Functional component, **named export**, one exported component per file, file name = component name.
- Props typed with `interface <Name>Props`, every prop documented with `/** */`.
- Presentational only: logic goes in a hook (section 6), data in stores/services, `window.api` never in a component.
- Handle loading, empty and error states.
- Accessible: semantic elements, `aria-label` (Vietnamese) on icon-only buttons, keyboard support.
- Styling only with design-system tokens (see `design-system`).
- Keep under about 150 lines. Split when larger.
- UI copy in Vietnamese with specific action labels.

# 4. Documentation Comments (mandatory)

Every exported component has a JSDoc block with: **purpose**, **features**, **usage example**. Props have `/** */` docs. Each styled part has a one-line comment. Comments are in Vietnamese (identifiers stay English).

````tsx
/**
 * ComponentName
 *
 * Chức năng chính: <1-2 câu mô tả component làm gì và dùng ở đâu>.
 *
 * Tính năng:
 * - <tính năng 1>
 * - <tính năng 2>
 *
 * Cách dùng:
 * @example
 * ```tsx
 * <ComponentName propA="..." />
 * ```
 */
````

Inside the main component, add short comments only for non-obvious logic (explain **why**).

# 5. Full Example: ChatMessage

````tsx
// src/renderer/features/chat/components/ChatMessage.tsx
import type { ComponentProps } from 'react'
import { Bot, User } from 'lucide-react'
import { cn } from '@/shared/utils/cn'
import type { Message } from '@/shared/validators/session.schema'
import { MarkdownRenderer } from './MarkdownRenderer'

interface ChatMessageProps {
    /** Tin nhắn cần hiển thị (role quyết định bên trái/phải và kiểu hiển thị). */
    message: Message
    /** `true` khi AI đang stream: hiện con trỏ nhấp nháy ở cuối nội dung. */
    isStreaming?: boolean
    /** Class bổ sung cho phần tử ngoài cùng. */
    className?: string
}

// ─────────────────────────── Styled parts ───────────────────────────

interface IsUserProps {
    isUser: boolean
}

/** Hàng chứa avatar + bubble. Tin nhắn của user đảo chiều sang phải. */
const Container = ({ isUser, className, ...props }: ComponentProps<'div'> & IsUserProps) => (
    <div
        className={cn('flex gap-3 px-4 py-3', isUser && 'flex-row-reverse', className)}
        {...props}
    />
)

/** Avatar tròn: navy cho user, mint cho agent (mint = agent đang hoạt động). */
const Avatar = ({ isUser }: IsUserProps) => (
    <div
        className={cn(
            'flex size-8 shrink-0 items-center justify-center rounded-full',
            isUser
                ? 'bg-primary-container text-on-primary-container'
                : 'bg-secondary-container text-on-secondary-container'
        )}
    >
        {isUser ? <User className="size-4" aria-hidden /> : <Bot className="size-4" aria-hidden />}
    </div>
)

/** Khung nội dung tin nhắn. */
const Bubble = ({ isUser, className, ...props }: ComponentProps<'div'> & IsUserProps) => (
    <div
        className={cn(
            'max-w-[80%] rounded-card px-4 py-2 text-body-lg',
            isUser
                ? 'bg-primary-container text-on-primary-container'
                : 'border border-outline-variant bg-surface-container-lowest text-on-surface',
            className
        )}
        {...props}
    />
)

/** Văn bản thuần của user (giữ xuống dòng). */
const PlainText = ({ className, ...props }: ComponentProps<'p'>) => (
    <p className={cn('whitespace-pre-wrap', className)} {...props} />
)

/** Con trỏ nhấp nháy khi đang stream. Animation lặp duy nhất được phép. */
const StreamingCursor = () => (
    <span className="animate-pulse text-secondary" aria-label="Đang tạo phản hồi">
        ▍
    </span>
)

// ─────────────────────────── Component ───────────────────────────

/**
 * ChatMessage
 *
 * Chức năng chính: hiển thị một tin nhắn trong khung chat, của user hoặc của AI.
 *
 * Tính năng:
 * - User: avatar navy, căn phải, văn bản thuần.
 * - AI: avatar mint, căn trái, render Markdown (đã sanitize).
 * - Hiện con trỏ khi `isStreaming` là true.
 *
 * Cách dùng:
 * @example
 * ```tsx
 * <ChatMessage message={message} />
 * <ChatMessage message={draftMessage} isStreaming />
 * ```
 */
export function ChatMessage({ message, isStreaming = false, className }: ChatMessageProps) {
    const isUser = message.role === 'user'

    return (
        <Container isUser={isUser} className={className}>
            <Avatar isUser={isUser} />
            <Bubble isUser={isUser}>
                {isUser ? (
                    <PlainText>{message.content}</PlainText>
                ) : (
                    <MarkdownRenderer content={message.content} />
                )}
                {isStreaming && <StreamingCursor />}
            </Bubble>
        </Container>
    )
}
````

# 6. Separating Logic: Component + Hook

The component renders. A hook (`use<ComponentName>`) decides and acts.

| Lives in the **component**                         | Lives in the **hook**                                                      |
| -------------------------------------------------- | -------------------------------------------------------------------------- |
| Calling the hook, composing styled parts           | `useState` / `useReducer` / `useEffect` / `useRef` beyond a trivial toggle |
| Trivial display derivations (`const isUser = ...`) | Event handlers with logic (submit, keyboard shortcuts, validation)         |
| Mapping hook output to props of parts              | Store subscriptions (Zustand selectors) and service calls                  |
| Loading / empty / error branches                   | Form setup (`useForm`, `zodResolver`, submit handler), toasts for outcomes |

Rules:

1. Extract a hook as soon as a component has any async call, effect, store access, form, or more than one piece of state.
2. File: `features/<feature>/hooks/use<ComponentName>.ts`, one hook per component. Generic behavior goes to `shared/hooks/`.
3. The hook returns a **small, stable API** (values + handlers). It never returns JSX or class names.
4. The hook never touches `window.api` directly: it calls a feature service or an infrastructure client.
5. Handlers passed to children are wrapped in `useCallback` only when they are passed to memoized children or used in effect dependencies.
6. The hook has a JSDoc (what it does, params, return value).
7. Test the hook with `renderHook`; test the component with props/hook mocked (see `rules/testing.md`).

## Example: ChatInput

````ts
// src/renderer/features/chat/hooks/useChatInput.ts
import { useCallback, useState, type KeyboardEvent } from 'react'

interface UseChatInputOptions {
    /** Gọi khi người dùng gửi tin nhắn (đã trim, khác rỗng). */
    onSend: (text: string) => void
    /** Khóa việc gửi, ví dụ khi AI đang stream. */
    disabled?: boolean
}

/**
 * useChatInput
 *
 * Chức năng chính: quản lý nội dung ô nhập chat và hành vi gửi tin nhắn.
 *
 * - Enter: gửi. Shift+Enter: xuống dòng.
 * - Không gửi khi rỗng hoặc đang `disabled`. Xóa ô nhập sau khi gửi.
 *
 * @returns value, setValue, canSend, submit, handleKeyDown
 *
 * @example
 * ```ts
 * const { value, setValue, canSend, submit, handleKeyDown } = useChatInput({ onSend })
 * ```
 */
export function useChatInput({ onSend, disabled = false }: UseChatInputOptions) {
    const [value, setValue] = useState('')
    const canSend = !disabled && value.trim().length > 0

    const submit = useCallback(() => {
        if (!canSend) return
        onSend(value.trim())
        setValue('')
    }, [canSend, onSend, value])

    const handleKeyDown = useCallback(
        (event: KeyboardEvent<HTMLTextAreaElement>) => {
            if (event.key === 'Enter' && !event.shiftKey) {
                event.preventDefault() // chặn xuống dòng mặc định
                submit()
            }
        },
        [submit]
    )

    return { value, setValue, canSend, submit, handleKeyDown }
}
````

````tsx
// src/renderer/features/chat/components/ChatInput.tsx
import type { ComponentProps } from 'react'
import { SendHorizontal } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/shared/utils/cn'
import { useChatInput } from '../hooks/useChatInput'

interface ChatInputProps {
    /** Gọi khi người dùng gửi tin nhắn. */
    onSend: (text: string) => void
    /** Khóa ô nhập và nút gửi (ví dụ khi AI đang stream). */
    disabled?: boolean
    /** Class bổ sung cho phần tử ngoài cùng. */
    className?: string
}

// ─────────────────────────── Styled parts ───────────────────────────

/** Khung ô nhập: viền hairline, bo 12px. */
const Container = ({ className, ...props }: ComponentProps<'div'>) => (
    <div
        className={cn(
            'flex items-end gap-2 rounded-card border border-outline-variant bg-surface-container-lowest p-2',
            className
        )}
        {...props}
    />
)

/** Ô nhập nhiều dòng, không viền, tự chiếm phần còn lại. */
const TextArea = ({ className, ...props }: ComponentProps<'textarea'>) => (
    <textarea
        rows={1}
        className={cn(
            'max-h-40 min-h-9 flex-1 resize-none bg-transparent px-2 py-1.5 text-body-lg outline-none placeholder:text-on-surface-variant',
            className
        )}
        {...props}
    />
)

/** Nút gửi chỉ có icon. */
const SendButton = (props: ComponentProps<typeof Button>) => (
    <Button size="icon" aria-label="Gửi tin nhắn" {...props}>
        <SendHorizontal className="size-4" aria-hidden />
    </Button>
)

// ─────────────────────────── Component ───────────────────────────

/**
 * ChatInput
 *
 * Chức năng chính: ô nhập tin nhắn cho khung chat. Logic nằm trong `useChatInput`.
 *
 * Tính năng:
 * - Enter để gửi, Shift+Enter để xuống dòng.
 * - Khóa khi `disabled` hoặc khi nội dung rỗng.
 *
 * Cách dùng:
 * @example
 * ```tsx
 * <ChatInput onSend={(text) => send(text)} disabled={isStreaming} />
 * ```
 */
export function ChatInput({ onSend, disabled, className }: ChatInputProps) {
    const { value, setValue, canSend, submit, handleKeyDown } = useChatInput({ onSend, disabled })

    return (
        <Container className={className}>
            <TextArea
                value={value}
                onChange={(e) => setValue(e.target.value)}
                onKeyDown={handleKeyDown}
                disabled={disabled}
                placeholder="Nhập tin nhắn..."
                aria-label="Nội dung tin nhắn"
            />
            <SendButton onClick={submit} disabled={!canSend} />
        </Container>
    )
}
````

Forms follow the same split (`use<Name>Form` + component), see `react-development` section 6.

# 7. Variants with cva

When a part has several named variants, use `cva`; the variant prop is typed through `VariantProps`.

````tsx
// src/renderer/components/common/StatusBadge.tsx
import type { ComponentProps } from 'react'
import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from '@/shared/utils/cn'

const badgeVariants = cva('inline-flex items-center rounded-full px-2 py-0.5 text-label-sm', {
    variants: {
        status: {
            online: 'bg-secondary-container text-on-secondary-container',
            offline: 'bg-surface-container text-on-surface-variant',
            error: 'bg-error-container text-on-error-container'
        }
    },
    defaultVariants: { status: 'offline' }
})

interface StatusBadgeProps extends ComponentProps<'span'>, VariantProps<typeof badgeVariants> {}

// ─────────────────────────── Styled parts ───────────────────────────

/** Viên thuốc trạng thái, màu theo `status`. */
const Pill = ({ status, className, ...props }: StatusBadgeProps) => (
    <span className={cn(badgeVariants({ status }), className)} {...props} />
)

// ─────────────────────────── Component ───────────────────────────

/**
 * StatusBadge
 *
 * Chức năng chính: hiển thị trạng thái ngắn (agent online/offline/lỗi) dạng pill.
 *
 * Cách dùng:
 * @example
 * ```tsx
 * <StatusBadge status="online">Đang hoạt động</StatusBadge>
 * ```
 */
export function StatusBadge(props: StatusBadgeProps) {
    return <Pill {...props} />
}
````

# 8. Container + Hook Example (logic stays out of the view)

````tsx
// src/renderer/features/sessions/components/SessionList.tsx
import type { ComponentProps } from 'react'
import { Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/shared/utils/cn'
import { useSessions } from '../hooks/useSessions'

// ─────────────────────────── Styled parts ───────────────────────────

/** Danh sách session dạng cột. */
const List = (props: ComponentProps<'ul'>) => <ul className="flex flex-col gap-1 p-2" {...props} />

/** Một dòng session: nút chọn + nút xóa (nút xóa hiện khi hover). */
const Row = (props: ComponentProps<'li'>) => <li className="group flex items-center" {...props} />

/** Nút chọn session, tô nền khi đang active. */
const SelectButton = ({
    active,
    className,
    ...props
}: ComponentProps<'button'> & { active: boolean }) => (
    <button
        type="button"
        className={cn(
            'flex-1 truncate rounded-control px-3 py-2 text-left text-body-md transition-colors duration-100 ease-out hover:bg-accent',
            active && 'bg-accent',
            className
        )}
        {...props}
    />
)

/** Thông báo khi chưa có session nào. */
const EmptyText = () => (
    <p className="p-4 text-body-md text-on-surface-variant">Chưa có cuộc trò chuyện nào.</p>
)

/** Nút xóa chỉ có icon. */
const DeleteIconButton = ({ label, ...props }: ComponentProps<'button'> & { label: string }) => (
    <Button variant="ghost" size="icon" aria-label={label} {...props}>
        <Trash2 className="size-4" aria-hidden />
    </Button>
)

// ─────────────────────────── Component ───────────────────────────

/**
 * SessionList
 *
 * Chức năng chính: liệt kê các chat session ở sidebar, cho phép chọn và xóa.
 *
 * Tính năng:
 * - Tô sáng session đang active.
 * - Hiển thị trạng thái rỗng.
 *
 * Cách dùng:
 * @example
 * ```tsx
 * <SessionList />
 * ```
 */
export function SessionList() {
    const { sessions, activeSession, selectSession, deleteSession } = useSessions()

    if (sessions.length === 0) return <EmptyText />

    return (
        <List>
            {sessions.map((s) => (
                <Row key={s.id}>
                    <SelectButton
                        active={s.id === activeSession?.id}
                        onClick={() => selectSession(s.id)}
                    >
                        {s.title}
                    </SelectButton>
                    <DeleteIconButton
                        label={`Xóa ${s.title}`}
                        onClick={() => void deleteSession(s.id)}
                    />
                </Row>
            ))}
        </List>
    )
}
````

# 9. Markdown Renderer (reusable, sanitized)

````tsx
// src/renderer/features/chat/components/MarkdownRenderer.tsx
import { memo, type ComponentProps } from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import remarkMath from 'remark-math'
import rehypeSanitize from 'rehype-sanitize'
import rehypeKatex from 'rehype-katex'
import 'katex/dist/katex.min.css'
import { CodeBlock } from './CodeBlock'

interface MarkdownRendererProps {
    /** Nội dung Markdown (không tin cậy, sẽ được sanitize). */
    content: string
}

// ─────────────────────────── Styled parts ───────────────────────────

/** Code inline, dùng Geist Mono. */
const InlineCode = (props: ComponentProps<'code'>) => (
    <code className="rounded-control bg-surface-container px-1 font-mono text-mono-md" {...props} />
)

/** Link ngoài: mở ở cửa sổ mới, không gửi referrer. */
const ExternalLink = (props: ComponentProps<'a'>) => (
    <a className="text-secondary underline" target="_blank" rel="noreferrer noopener" {...props} />
)

// ─────────────────────────── Component ───────────────────────────

/**
 * MarkdownRenderer
 *
 * Chức năng chính: render phản hồi Markdown của AI một cách an toàn.
 *
 * Tính năng:
 * - GFM (bảng, task list), công thức toán KaTeX, code block có highlight (Shiki).
 * - Sanitize nội dung trước khi render. Không render HTML thô.
 * - `memo` để giảm render lại khi đang stream.
 *
 * Cách dùng:
 * @example
 * ```tsx
 * <MarkdownRenderer content={message.content} />
 * ```
 */
export const MarkdownRenderer = memo(function MarkdownRenderer({ content }: MarkdownRendererProps) {
    return (
        <ReactMarkdown
            remarkPlugins={[remarkGfm, remarkMath]}
            // Sanitize trước, KaTeX sau (nếu đảo thứ tự, output KaTeX sẽ bị loại bỏ)
            rehypePlugins={[rehypeSanitize, rehypeKatex]}
            components={{
                code({ className, children }) {
                    const language = /language-(\w+)/.exec(className ?? '')?.[1]
                    const code = String(children).replace(/\n$/, '')
                    return language ? (
                        <CodeBlock language={language} code={code} />
                    ) : (
                        <InlineCode>{children}</InlineCode>
                    )
                },
                a: ({ href, children }) => <ExternalLink href={href}>{children}</ExternalLink>
            }}
        >
            {content}
        </ReactMarkdown>
    )
})
````

````tsx
// src/renderer/features/chat/components/CodeBlock.tsx
import { useEffect, useState, type ComponentProps } from 'react'
import { Check, Copy } from 'lucide-react'
import { codeToHtml } from 'shiki'
import { Button } from '@/components/ui/button'

interface CodeBlockProps {
    /** Ngôn ngữ dùng để highlight (ví dụ `ts`, `python`). */
    language: string
    /** Mã nguồn cần hiển thị. */
    code: string
}

// ─────────────────────────── Styled parts ───────────────────────────

/** Khung code: nền navy, bo 12px, nút copy ở góc phải trên. */
const Frame = (props: ComponentProps<'div'>) => (
    <div className="relative my-2 overflow-hidden rounded-card bg-primary-container" {...props} />
)

/** Vùng chứa HTML do Shiki tạo ra (cuộn ngang khi dòng dài). */
const Highlighted = ({ html }: { html: string }) => (
    // Ngoại lệ DUY NHẤT được review cho dangerouslySetInnerHTML: HTML do Shiki tự sinh, KHÔNG phải HTML của AI.
    <div
        className="overflow-x-auto font-mono text-mono-md"
        dangerouslySetInnerHTML={{ __html: html }}
    />
)

/** Fallback khi Shiki chưa sẵn sàng. */
const PlainCode = ({ code }: { code: string }) => (
    <pre className="overflow-x-auto p-3 font-mono text-mono-md text-inverse-on-surface">
        <code>{code}</code>
    </pre>
)

/** Nút copy nằm trên góc phải. */
const CopyButton = ({ copied, ...props }: ComponentProps<'button'> & { copied: boolean }) => (
    <Button
        variant="ghost"
        size="icon"
        className="absolute right-2 top-2"
        aria-label="Sao chép mã"
        {...props}
    >
        {copied ? (
            <Check className="size-4" aria-hidden />
        ) : (
            <Copy className="size-4" aria-hidden />
        )}
    </Button>
)

// ─────────────────────────── Component ───────────────────────────

/**
 * CodeBlock
 *
 * Chức năng chính: hiển thị code có syntax highlight kèm nút sao chép.
 *
 * Tính năng:
 * - Highlight bằng Shiki (bất đồng bộ), có fallback văn bản thuần.
 * - Nút "Sao chép mã" với phản hồi trạng thái 1.5 giây.
 *
 * Cách dùng:
 * @example
 * ```tsx
 * <CodeBlock language="ts" code="const a = 1" />
 * ```
 */
export function CodeBlock({ language, code }: CodeBlockProps) {
    const [html, setHtml] = useState('')
    const [copied, setCopied] = useState(false)

    useEffect(() => {
        let cancelled = false // tránh setState sau khi unmount
        codeToHtml(code, { lang: language, theme: 'github-dark' })
            .then((out) => !cancelled && setHtml(out))
            .catch(() => !cancelled && setHtml(''))
        return () => {
            cancelled = true
        }
    }, [code, language])

    const handleCopy = async () => {
        await navigator.clipboard.writeText(code)
        setCopied(true)
        setTimeout(() => setCopied(false), 1500)
    }

    return (
        <Frame>
            <CopyButton copied={copied} onClick={handleCopy} />
            {html ? <Highlighted html={html} /> : <PlainCode code={code} />}
        </Frame>
    )
}
````

# 10. Checklist

- [ ] Searched for an existing component first; right folder; named export
- [ ] **No Tailwind class strings in the main component's JSX**; all in styled parts above it
- [ ] Parts: role names, `ComponentProps<'el'>`, `className` merged last via `cn()`, custom props not leaked to the DOM
- [ ] JSDoc on the component: chức năng chính, tính năng, cách dùng (`@example`)
- [ ] Every prop documented; every styled part has a one-line comment
- [ ] Only design-system tokens; sticker sheet read when applicable
- [ ] Loading / empty / error states; accessible; Vietnamese copy
- [ ] Logic extracted to `use<ComponentName>` (state, effects, handlers, forms, store, services). Component only calls the hook and composes parts
- [ ] No `window.api` inside the component or the hook (use service / infrastructure client)
- [ ] Test for critical behavior
