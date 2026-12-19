/**
 * Dịch vụ syntax highlight lười (lazy) dùng Shiki (D5).
 *
 * Ràng buộc:
 * - KHÔNG dùng `innerHTML`/`codeToHtml`: chỉ lấy token rồi render thành phần tử React, mọi ký tự do
 *   model sinh ra đều được React escape.
 * - Dùng engine regex JavaScript để CSP hiện tại (`script-src 'self'`, không có
 *   `wasm-unsafe-eval`) không cần nới lỏng.
 * - Shiki core, theme và từng ngữ pháp được `import()` động nên nằm ở các chunk riêng, chỉ tải khi
 *   tin nhắn thực sự có khối mã.
 * - Một highlighter duy nhất được cache cho cả vòng đời Renderer.
 */
import type { HighlighterCore, LanguageInput, ThemeRegistrationRaw, ThemedToken } from 'shiki/core'
import type { SupportedLanguage } from '../utils/languageRegistry'

/** Một token đã được chuyển sang dữ liệu thuần để React render. */
export interface HighlightedToken {
    /** Nội dung token (React tự escape). */
    readonly content: string
    /** Màu hex lấy từ theme tin cậy; đã validate định dạng. */
    readonly color?: string
    /** In nghiêng. */
    readonly italic?: boolean
    /** In đậm. */
    readonly bold?: boolean
    /** Gạch chân. */
    readonly underline?: boolean
}

/** Một dòng mã đã tách token. */
export type HighlightedLine = readonly HighlightedToken[]

/** Theme nền tối: dùng cho khối mã navy của chat và code panel trong theme Navy. */
export const HIGHLIGHT_THEME_NAME = 'github-dark'

/** Theme nền sáng: dùng cho code panel khi app đang ở theme sáng. */
export const HIGHLIGHT_LIGHT_THEME_NAME = 'github-light'

/** Chế độ nền của vùng hiển thị code. */
export type HighlightThemeMode = 'light' | 'dark'

/** Tên theme Shiki theo chế độ nền. */
const THEME_BY_MODE: Readonly<Record<HighlightThemeMode, string>> = {
    light: HIGHLIGHT_LIGHT_THEME_NAME,
    dark: HIGHLIGHT_THEME_NAME
}

/** Trần cache token: số khối và tổng ký tự, tránh phình bộ nhớ khi hội thoại dài. */
const MAX_CACHED_BLOCKS = 40
const MAX_CACHED_CHARS = 200_000

/** Loader ngữ pháp theo từng ngôn ngữ được hỗ trợ (mỗi ngôn ngữ là một chunk riêng). */
const LANGUAGE_LOADERS: Readonly<Record<SupportedLanguage, () => Promise<LanguageInput>>> = {
    javascript: () => import('shiki/langs/javascript.mjs').then((module) => module.default),
    typescript: () => import('shiki/langs/typescript.mjs').then((module) => module.default),
    tsx: () => import('shiki/langs/tsx.mjs').then((module) => module.default),
    jsx: () => import('shiki/langs/jsx.mjs').then((module) => module.default),
    json: () => import('shiki/langs/json.mjs').then((module) => module.default),
    yaml: () => import('shiki/langs/yaml.mjs').then((module) => module.default),
    html: () => import('shiki/langs/html.mjs').then((module) => module.default),
    css: () => import('shiki/langs/css.mjs').then((module) => module.default),
    shellscript: () => import('shiki/langs/shellscript.mjs').then((module) => module.default),
    python: () => import('shiki/langs/python.mjs').then((module) => module.default),
    sql: () => import('shiki/langs/sql.mjs').then((module) => module.default),
    markdown: () => import('shiki/langs/markdown.mjs').then((module) => module.default),
    diff: () => import('shiki/langs/diff.mjs').then((module) => module.default),
    c: () => import('shiki/langs/c.mjs').then((module) => module.default),
    cpp: () => import('shiki/langs/cpp.mjs').then((module) => module.default),
    csharp: () => import('shiki/langs/csharp.mjs').then((module) => module.default),
    go: () => import('shiki/langs/go.mjs').then((module) => module.default),
    rust: () => import('shiki/langs/rust.mjs').then((module) => module.default),
    java: () => import('shiki/langs/java.mjs').then((module) => module.default),
    kotlin: () => import('shiki/langs/kotlin.mjs').then((module) => module.default),
    php: () => import('shiki/langs/php.mjs').then((module) => module.default),
    ruby: () => import('shiki/langs/ruby.mjs').then((module) => module.default),
    powershell: () => import('shiki/langs/powershell.mjs').then((module) => module.default),
    dockerfile: () => import('shiki/langs/dockerfile.mjs').then((module) => module.default)
}

/** Promise highlighter dùng chung (null khi tạo thất bại để không thử lại liên tục). */
let highlighterPromise: Promise<HighlighterCore | null> | null = null

/** Một mục cache token kèm kích thước để loại bỏ đúng chi phí bộ nhớ. */
interface CachedHighlight {
    readonly lines: HighlightedLine[]
    readonly size: number
}

/** Cache token theo `theme + language + code`. */
const tokenCache = new Map<string, CachedHighlight>()
let cachedChars = 0

/** Màu chỉ được chấp nhận ở dạng hex (theme là dữ liệu tin cậy, nhưng vẫn kiểm tra). */
const SAFE_COLOR = /^#[0-9a-fA-F]{3,8}$/

/** Tạo highlighter một lần, dùng engine JS để không cần WASM. */
async function createHighlighter(): Promise<HighlighterCore | null> {
    try {
        const [
            { createHighlighterCore },
            { createJavaScriptRegexEngine },
            darkThemeModule,
            lightThemeModule
        ] = await Promise.all([
            import('shiki/core'),
            import('shiki/engine/javascript'),
            import('shiki/themes/github-dark.mjs'),
            import('shiki/themes/github-light.mjs')
        ])

        return await createHighlighterCore({
            themes: [
                darkThemeModule.default as ThemeRegistrationRaw,
                lightThemeModule.default as ThemeRegistrationRaw
            ],
            langs: [],
            engine: createJavaScriptRegexEngine({ forgiving: true })
        })
    } catch (error: unknown) {
        // Chỉ log loại lỗi: không có nội dung mã, không có ngôn ngữ.
        console.error(
            '[chat.highlighter] Không tạo được highlighter:',
            error instanceof Error ? error.name : typeof error
        )
        return null
    }
}

/** Trả highlighter dùng chung, tạo lười ở lần gọi đầu. */
function getHighlighter(): Promise<HighlighterCore | null> {
    if (!highlighterPromise) highlighterPromise = createHighlighter()
    return highlighterPromise
}

/** Chuyển token Shiki sang dữ liệu thuần (bỏ mọi thứ không cần cho DOM). */
function toHighlightedToken(token: ThemedToken): HighlightedToken {
    const fontStyle = token.fontStyle ?? 0
    const color =
        typeof token.color === 'string' && SAFE_COLOR.test(token.color) ? token.color : undefined

    return {
        content: token.content,
        ...(color ? { color } : {}),
        ...(fontStyle & 1 ? { italic: true } : {}),
        ...(fontStyle & 2 ? { bold: true } : {}),
        ...(fontStyle & 4 ? { underline: true } : {})
    }
}

/** Thêm kết quả vào cache với trần bộ nhớ. */
function remember(key: string, lines: HighlightedLine[], codeLength: number): void {
    tokenCache.set(key, { lines, size: codeLength })
    cachedChars += codeLength

    while (tokenCache.size > MAX_CACHED_BLOCKS || cachedChars > MAX_CACHED_CHARS) {
        const oldest = tokenCache.keys().next()
        if (oldest.done) break
        const entry = tokenCache.get(oldest.value)
        tokenCache.delete(oldest.value)
        if (entry) cachedChars = Math.max(0, cachedChars - entry.size)
    }
}

/**
 * highlightCode
 *
 * Chức năng chính: tách một khối mã thành token theo dòng để React render.
 *
 * Không bao giờ ném lỗi: highlighter/ngữ pháp lỗi hoặc ngôn ngữ chưa hỗ trợ đều trả `null` để
 * component hiển thị mã thuần (D5, D14).
 *
 * @param language Ngôn ngữ đã chuẩn hóa (xem `normalizeLanguage`).
 * @param code Mã nguồn gốc.
 * @param theme Chế độ nền: `dark` (chat/navy) hoặc `light` (code panel nền sáng).
 * @returns Mảng dòng token, hoặc `null` khi không highlight được.
 *
 * @example
 * ```ts
 * const lines = await highlightCode('typescript', 'const a: number = 1')
 * ```
 */
export async function highlightCode(
    language: SupportedLanguage,
    code: string,
    theme: HighlightThemeMode = 'dark'
): Promise<HighlightedLine[] | null> {
    const key = `${theme}\u0000${language}\u0000${code}`
    const cached = tokenCache.get(key)
    if (cached) return cached.lines

    const highlighter = await getHighlighter()
    if (!highlighter) return null

    try {
        if (!highlighter.getLoadedLanguages().includes(language)) {
            const loader = LANGUAGE_LOADERS[language]
            if (!loader) return null
            const grammar = await loader()
            await highlighter.loadLanguage(grammar)
        }

        const result = highlighter.codeToTokens(code, {
            lang: language,
            theme: THEME_BY_MODE[theme]
        })
        const lines = result.tokens.map((line) => line.map(toHighlightedToken))
        remember(key, lines, code.length)
        return lines
    } catch (error: unknown) {
        console.error(
            '[chat.highlighter] Không highlight được khối mã:',
            error instanceof Error ? error.name : typeof error
        )
        return null
    }
}

/**
 * resetHighlighterCacheForTests
 *
 * Chức năng chính: xóa highlighter + cache token. CHỈ dùng trong test.
 */
export function resetHighlighterCacheForTests(): void {
    highlighterPromise = null
    tokenCache.clear()
    cachedChars = 0
}
