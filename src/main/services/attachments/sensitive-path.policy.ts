/**
 * Chính sách đường dẫn nhạy cảm (F10) — THUẦN, không import Electron/fs.
 *
 * Hai tầng, so khớp KHÔNG phân biệt hoa thường trên tên tệp và từng đoạn đường dẫn:
 * - BLOCK: không bao giờ được đính kèm, không có override ở v1.
 * - SCAN-ALWAYS: được phép đính kèm nhưng văn bản luôn được quét/che với mức cẩn trọng cao.
 * Mọi tệp đính kèm đều được quét; tầng SCAN-ALWAYS chủ yếu để tài liệu hóa kỳ vọng/test.
 *
 * Kết quả trả về Renderer chỉ là mã lỗi chung `ATTACHMENT_BLOCKED_SENSITIVE` (kèm câu chữ
 * category-only); không bao giờ tiết lộ pattern nào khớp.
 */

/** Nhóm lý do chặn (chỉ dùng nội bộ Main/tests, không qua IPC). */
export type SensitiveCategory =
    | 'vcs-or-app-data'
    | 'environment'
    | 'private-key'
    | 'credential-store'
    | 'terraform-state'
    | 'secrets-data-file'

/** Kết quả đánh giá một đường dẫn tương đối. */
export interface SensitivePathEvaluation {
    /** Có bị chặn không. */
    blocked: boolean
    /** Nhóm lý do (nội bộ) khi bị chặn. */
    category: SensitiveCategory | null
    /** Thuộc tầng SCAN-ALWAYS (tài liệu hóa; mọi tệp vẫn được quét). */
    scanAlways: boolean
}

/** Tên tệp env mẫu được phép (vẫn SCAN-ALWAYS). */
const ENV_TEMPLATE_SUFFIXES = ['example', 'sample', 'template', 'dist'] as const

/** Đuôi tệp khóa riêng / gói chứng chỉ riêng tư. */
const PRIVATE_KEY_EXTENSIONS = ['.pem', '.key', '.p12', '.pfx', '.jks', '.keystore'] as const

/** Tiền tố tên khóa riêng phổ biến (id_rsa, id_ed25519...). */
const PRIVATE_KEY_PREFIXES = ['id_rsa', 'id_dsa', 'id_ecdsa', 'id_ed25519'] as const

/** Tên tệp lưu thông tin đăng nhập chính xác. */
const CREDENTIAL_FILE_NAMES = [
    '.npmrc',
    '.pypirc',
    '.netrc',
    '.git-credentials',
    '.pgpass',
    '.my.cnf'
] as const

/** Tên tệp chứa secret dạng dữ liệu với đuôi cụ thể (tránh chặn nhầm mã nguồn như credentials.service.ts). */
const DATA_FILE_EXTENSIONS = [
    'json',
    'yaml',
    'yml',
    'toml',
    'ini',
    'conf',
    'cfg',
    'txt',
    'xml',
    'properties',
    'env',
    'data',
    'db',
    'sqlite',
    'sqlite3',
    'csv',
    'tsv',
    'pem',
    'key'
] as const

/** `/^(secrets?|credentials?)\.<đuôi dữ liệu>$/i` — chỉ chặn tệp dữ liệu, không chặn mã nguồn. */
const SECRETS_DATA_PATTERN = new RegExp(
    `^(?:secrets?|credentials?)\\.(?:${DATA_FILE_EXTENSIONS.join('|')})$`,
    'i'
)

/** Hậu tố mẫu cho `secrets.*`/`credentials.*` được phép (SCAN-ALWAYS). */
const SECRET_DATA_TEMPLATE_PATTERN = /\.(example|sample|template|dist)$/i

/** `.env.example`, `.env.sample`... */
function isTemplateEnvName(base: string): boolean {
    for (const suffix of ENV_TEMPLATE_SUFFIXES) {
        if (base === `.env.${suffix}`) return true
    }
    return false
}

/** Có phải `.env`/`.env.*` không (kể cả file mẫu; caller tự loại mẫu). */
function isEnvName(base: string): boolean {
    return base === '.env' || base.startsWith('.env.')
}

/** Có phải tên khóa riêng không. */
function isPrivateKeyName(base: string): boolean {
    for (const ext of PRIVATE_KEY_EXTENSIONS) {
        if (base.endsWith(ext)) return true
    }
    for (const prefix of PRIVATE_KEY_PREFIXES) {
        if (base === prefix || base.startsWith(`${prefix}.`) || base.startsWith(`${prefix}_`)) {
            return true
        }
    }
    return false
}

/** Kiểm tra một đoạn đường dẫn có phải thư mục nhạy cảm (`.ssh`, `.gnupg`). */
function isSensitiveDirectorySegment(segment: string): boolean {
    return segment === '.ssh' || segment === '.gnupg' || segment === '.git'
}

/** Có phải đường dẫn kết thúc bằng cặp đoạn cho trước (ví dụ `.docker/config.json`). */
function endsWithSegments(segments: readonly string[], suffix: readonly string[]): boolean {
    if (segments.length < suffix.length) return false
    const offset = segments.length - suffix.length
    return suffix.every((part, index) => segments[offset + index] === part)
}

/**
 * evaluateAttachmentPath
 *
 * Chức năng chính: quyết định đường dẫn tương đối có bị BLOCK hay thuộc SCAN-ALWAYS.
 *
 * @param relativePath Đường dẫn tương đối phân tách bằng '/' (chưa cần canonicalize).
 * @returns `{ blocked, category, scanAlways }`.
 *
 * @example
 * ```ts
 * evaluateAttachmentPath('config/.env') // blocked (environment)
 * evaluateAttachmentPath('.env.example') // allowed, scanAlways
 * ```
 */
export function evaluateAttachmentPath(relativePath: string): SensitivePathEvaluation {
    const normalized = relativePath.replace(/\\/gu, '/').toLowerCase()
    const segments = normalized.split('/').filter((segment) => segment.length > 0)
    const base = segments[segments.length - 1] ?? ''
    const allowedResult = (scanAlways: boolean): SensitivePathEvaluation => ({
        blocked: false,
        category: null,
        scanAlways
    })
    const blockedResult = (category: SensitiveCategory): SensitivePathEvaluation => ({
        blocked: true,
        category,
        scanAlways: false
    })

    // 1) Những gì F9 đã cấm + thư mục khóa SSH/GPG ở bất kỳ đoạn nào.
    if (segments.some((segment) => segment === '.git')) return blockedResult('vcs-or-app-data')
    if (segments.some((segment) => isSensitiveDirectorySegment(segment))) {
        if (segments.includes('.git')) return blockedResult('vcs-or-app-data')
        return blockedResult('credential-store')
    }
    if (
        endsWithSegments(segments, ['.aws', 'credentials']) ||
        endsWithSegments(segments, ['.aws', 'config']) ||
        endsWithSegments(segments, ['.kube', 'config']) ||
        endsWithSegments(segments, ['.docker', 'config.json'])
    ) {
        return blockedResult('credential-store')
    }

    // 2) .env và .env.* (trừ mẫu).
    if (isEnvName(base)) {
        if (isTemplateEnvName(base)) return allowedResult(true)
        return blockedResult('environment')
    }

    // 3) Khóa riêng / certificate bundle riêng tư (chứng chỉ công khai .crt/.cer/.pub không bị chặn ở đây).
    if (isPrivateKeyName(base)) return blockedResult('private-key')

    // 4) Kho thông tin đăng nhập.
    if ((CREDENTIAL_FILE_NAMES as readonly string[]).includes(base)) {
        return blockedResult('credential-store')
    }
    if (base.endsWith('.kdbx') || base.endsWith('.ovpn')) {
        return blockedResult('credential-store')
    }

    // 5) Terraform state / biến (quyết định F10: chặn vì thường chứa secret).
    if (base.startsWith('terraform.tfstate')) return blockedResult('terraform-state')
    if (base.endsWith('.tfvars') || base.endsWith('.tfvars.json')) {
        return blockedResult('terraform-state')
    }

    // 6) secrets.* / credentials.* dạng dữ liệu (trừ mẫu).
    if (SECRETS_DATA_PATTERN.test(base)) {
        if (SECRET_DATA_TEMPLATE_PATTERN.test(base)) return allowedResult(true)
        return blockedResult('secrets-data-file')
    }

    // 7) Tầng SCAN-ALWAYS: mẫu env/config/JSON/YAML/TOML/INI/CI/docker-compose.
    const scanAlways =
        isTemplateEnvName(base) ||
        base.includes('.config.') ||
        base.startsWith('docker-compose') ||
        base === '.gitlab-ci.yml' ||
        base === '.travis.yml' ||
        base === 'jenkinsfile' ||
        /\.(json|jsonc|yaml|yml|toml|ini)$/i.test(base) ||
        segments.some((segment) => segment === '.github' || segment === '.circleci')

    return allowedResult(scanAlways)
}

/** `true` khi đường dẫn bị chặn tuyệt đối (không override). */
export function isSensitivePathBlocked(relativePath: string): boolean {
    return evaluateAttachmentPath(relativePath).blocked
}

/** `true` khi đường dẫn thuộc tầng SCAN-ALWAYS (được phép, luôn quét kỹ). */
export function isScanAlwaysPath(relativePath: string): boolean {
    return evaluateAttachmentPath(relativePath).scanAlways
}
