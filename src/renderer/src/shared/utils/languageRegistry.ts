/**
 * Danh mục ngôn ngữ được syntax highlight (D5).
 *
 * Chỉ một tập ngôn ngữ giới hạn, có alias chuẩn hóa. Ngôn ngữ lạ hoặc info string lạ luôn được hiển
 * thị dạng mã thuần — không bao giờ dùng info string thô làm class/HTML.
 */

/** Ngôn ngữ Shiki được đóng gói, kèm nhãn hiển thị. */
export const SUPPORTED_LANGUAGES = {
    javascript: 'JavaScript',
    typescript: 'TypeScript',
    tsx: 'TSX',
    jsx: 'JSX',
    json: 'JSON',
    yaml: 'YAML',
    html: 'HTML',
    css: 'CSS',
    shellscript: 'Shell',
    python: 'Python',
    sql: 'SQL',
    markdown: 'Markdown',
    diff: 'Diff',
    c: 'C',
    cpp: 'C++',
    csharp: 'C#',
    go: 'Go',
    rust: 'Rust',
    java: 'Java',
    kotlin: 'Kotlin',
    php: 'PHP',
    ruby: 'Ruby',
    powershell: 'PowerShell',
    dockerfile: 'Dockerfile'
} as const

/** Tên ngôn ngữ được hỗ trợ (khóa của {@link SUPPORTED_LANGUAGES}). */
export type SupportedLanguage = keyof typeof SUPPORTED_LANGUAGES

/** Alias thường gặp (info string của model) → ngôn ngữ chuẩn. */
const LANGUAGE_ALIASES: Readonly<Record<string, SupportedLanguage>> = {
    js: 'javascript',
    mjs: 'javascript',
    cjs: 'javascript',
    node: 'javascript',
    ts: 'typescript',
    mts: 'typescript',
    cts: 'typescript',
    sh: 'shellscript',
    shell: 'shellscript',
    bash: 'shellscript',
    zsh: 'shellscript',
    console: 'shellscript',
    yml: 'yaml',
    md: 'markdown',
    mdx: 'markdown',
    py: 'python',
    python3: 'python',
    'c++': 'cpp',
    cc: 'cpp',
    hpp: 'cpp',
    'c#': 'csharp',
    cs: 'csharp',
    golang: 'go',
    rs: 'rust',
    kt: 'kotlin',
    kts: 'kotlin',
    rb: 'ruby',
    ps: 'powershell',
    ps1: 'powershell',
    pwsh: 'powershell',
    docker: 'dockerfile',
    'docker-compose': 'yaml',
    postgres: 'sql',
    postgresql: 'sql',
    mysql: 'sql',
    sqlite: 'sql',
    htm: 'html',
    svg: 'html',
    xml: 'html',
    jsonc: 'json',
    json5: 'json',
    patch: 'diff'
}

/** Giới hạn độ dài info string được xét (dài hơn: coi như không có ngôn ngữ). */
const MAX_LANGUAGE_TOKEN_LENGTH = 32

/**
 * normalizeLanguage
 *
 * Chức năng chính: chuẩn hóa info string của khối mã thành ngôn ngữ được hỗ trợ.
 *
 * Chỉ chấp nhận token ngắn, không khoảng trắng, ký tự thuộc `[A-Za-z0-9+#._-]`; mọi thứ khác trả
 * `null` để khối mã hiển thị dạng thuần.
 *
 * @param raw Info string thô của khối mã (` ```ts title="x" ` → `ts`).
 * @returns Ngôn ngữ chuẩn hoặc `null`.
 *
 * @example
 * ```ts
 * normalizeLanguage('TS') // 'typescript'
 * normalizeLanguage('js"><script>') // null
 * ```
 */
export function normalizeLanguage(raw: string | null | undefined): SupportedLanguage | null {
    if (typeof raw !== 'string') return null

    const token = raw.trim().split(/\s+/)[0] ?? ''
    if (token.length === 0 || token.length > MAX_LANGUAGE_TOKEN_LENGTH) return null
    if (!/^[A-Za-z0-9+#._-]+$/.test(token)) return null

    const lower = token.toLowerCase()
    if (lower in LANGUAGE_ALIASES) return LANGUAGE_ALIASES[lower]
    if (lower in SUPPORTED_LANGUAGES) return lower as SupportedLanguage
    return null
}

/**
 * languageLabel
 *
 * Chức năng chính: nhãn hiển thị thân thiện cho ngôn ngữ đã chuẩn hóa.
 *
 * @param language Ngôn ngữ chuẩn hóa.
 * @returns Nhãn hiển thị.
 */
export function languageLabel(language: SupportedLanguage): string {
    return SUPPORTED_LANGUAGES[language]
}
