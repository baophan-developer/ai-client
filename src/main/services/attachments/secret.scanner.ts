/**
 * Bộ quét/che secret cho tệp đính kèm (F10) — THUẦN, heuristic, KHÔNG phải bảo đảm tuyệt đối.
 *
 * Mọi pattern đều là HEURISTIC: có thể bỏ sót secret mới/lạ và có thể che nhầm chuỗi bình thường.
 * Vì vậy UI và README phải nói rõ điều này; người dùng vẫn cần tự kiểm tra.
 *
 * An toàn ReDoS/hiệu năng:
 * - Chỉ chạy biểu thức trên từng dòng; dòng dài hơn `maxLineLength` bị bỏ qua (có đếm).
 * - Lượng tử đều có cận trên; không lồng lượng tử mơ hồ.
 * - Có ngân sách thời gian; hết ngân sách → `timedOut: true` để tầng service fail closed.
 * - Khối khóa riêng PEM làm CẢ tệp bị chặn (không che từng phần).
 */
import type { SecretType } from '../../../renderer/src/shared/types/attachments'
import { ATTACHMENT_LIMITS } from '../../../renderer/src/shared/constants/attachments.constants'

/** Một phát hiện secret (CHỈ nội bộ Main; offset không bao giờ qua IPC). */
export interface SecretFinding {
    type: SecretType
    /** Dòng 1-based trong đoạn văn bản đang quét. */
    line: number
    /** Offset bắt đầu (0-based, tính trong dòng). */
    start: number
    /** Offset kết thúc (0-based, không bao gồm). */
    end: number
}

/** Tùy chọn quét (inject để test). */
export interface ScanOptions {
    maxLineLength?: number
    timeBudgetMs?: number
    now?: () => number
    maxFindings?: number
}

/** Kết quả quét. */
export interface ScanResult {
    findings: SecretFinding[]
    /** Có khối khóa riêng PEM → chặn toàn bộ tệp. */
    blockedByPrivateKey: boolean
    /** Số dòng bị bỏ qua vì dài hơn trần (không quét generic). */
    skippedLongLines: number
    /** Hết ngân sách thời gian/số phát hiện → fail closed. */
    timedOut: boolean
}

/** Tóm tắt che: chỉ số lượng + loại. */
export interface RedactionResult {
    text: string
    redactions: { count: number; types: SecretType[] }
}

/** Regex khóa riêng PEM (bao gồm RSA/EC/OPENSSH/ENCRYPTED...). */
const PEM_PRIVATE_KEY_PATTERN = /-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----/u

/** Các biểu thức nhận diện token có mẫu đặc trưng. */
const TOKEN_PATTERNS: ReadonlyArray<{
    type: SecretType
    regex: RegExp
    groups: readonly number[]
}> = [
    { type: 'AWS_ACCESS_KEY_ID', regex: /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/dg, groups: [0] },
    {
        type: 'AWS_SECRET_ACCESS_KEY',
        regex: /\baws[_-]?(?:secret[_-]?(?:access[_-]?)?key|secret[_-]?key)\s*["']?\s*[:=]\s*(?:"([A-Za-z0-9/+=]{40})"|'([A-Za-z0-9/+=]{40})'|([A-Za-z0-9/+=]{40}))/dgi,
        groups: [1, 2, 3]
    },
    {
        type: 'GITHUB_TOKEN',
        regex: /\b(?:gh[pousr]_[A-Za-z0-9]{20,255}|github_pat_[A-Za-z0-9_]{20,255})\b/dg,
        groups: [0]
    },
    { type: 'SLACK_TOKEN', regex: /\bxox[abprs]-[A-Za-z0-9-]{10,255}\b/dg, groups: [0] },
    { type: 'GOOGLE_API_KEY', regex: /\bAIza[0-9A-Za-z_-]{35}\b/dg, groups: [0] },
    { type: 'STRIPE_LIVE_KEY', regex: /\b(?:sk|rk)_live_[0-9A-Za-z]{10,255}\b/dg, groups: [0] },
    {
        type: 'JWT',
        regex: /\beyJ[A-Za-z0-9_-]{4,}\.[A-Za-z0-9_-]{4,}\.[A-Za-z0-9_-]{4,}\b/dg,
        groups: [0]
    },
    {
        type: 'AUTH_HEADER',
        regex: /\bAuthorization\s*:\s*(?:Bearer|Basic)\s+([A-Za-z0-9._~+/-]{8,}={0,2})/dgi,
        groups: [1]
    },
    {
        type: 'URL_CREDENTIALS',
        regex: /\b([a-z][a-z0-9+.-]{0,20}:\/\/[^/\s:@]{1,128}:)([^/\s@]{1,256})(@[^\s]*)/dgi,
        groups: [2]
    },
    // Định dạng key NVIDIA (`nvapi-...`) là UNVERIFIED (không xác nhận từ tài liệu chính thức).
    { type: 'NVIDIA_API_KEY', regex: /\bnvapi-[A-Za-z0-9_-]{10,255}\b/dg, groups: [0] }
]

/** Gán giá trị cho tên giống secret (chỉ chạy trên dòng ngắn). */
const GENERIC_ASSIGNMENT_PATTERN =
    /(?:^|[^A-Za-z0-9])["']?(password|passwd|pwd|secret|token|api[_-]?key|access[_-]?key|private[_-]?key|client[_-]?secret|auth)["']?\s*[:=]\s*(?:"((?:[^"\\\r\n]|\\.){8,512})"|'((?:[^'\\\r\n]|\\.){8,512})'|([^\s"',;#]{8,512}))/dgi

/** Match có indices (cờ `d`). */
type IndexedMatch = RegExpExecArray & { indices?: Array<[number, number] | undefined> }

/** Thứ tự ưu tiên khi hai phát hiện trùng nhau (cụ thể hơn thắng chung chung). */
const TYPE_PRIORITY = new Map<SecretType, number>(
    (
        [
            'APP_API_KEY',
            'PEM_PRIVATE_KEY',
            'AWS_ACCESS_KEY_ID',
            'AWS_SECRET_ACCESS_KEY',
            'GITHUB_TOKEN',
            'SLACK_TOKEN',
            'GOOGLE_API_KEY',
            'STRIPE_LIVE_KEY',
            'JWT',
            'AUTH_HEADER',
            'URL_CREDENTIALS',
            'NVIDIA_API_KEY',
            'GENERIC_SECRET'
        ] as const
    ).map((type, index) => [type, index])
)

/** Entropy Shannon (bit/ký tự) của một chuỗi. */
function shannonEntropy(value: string): number {
    if (value.length === 0) return 0
    const counts = new Map<string, number>()
    for (const character of value) counts.set(character, (counts.get(character) ?? 0) + 1)
    let entropy = 0
    for (const count of counts.values()) {
        const probability = count / value.length
        entropy -= probability * Math.log2(probability)
    }
    return entropy
}

/** Có phải placeholder/giá trị hiển nhiên không phải secret thật không. */
function isPlaceholderValue(raw: string): boolean {
    const value = raw.trim()
    if (value.length < 8) return true
    if (value.startsWith('[REDACTED:')) return true

    const lower = value.toLowerCase()

    // Template / biến môi trường / tham chiếu mã.
    if (value.includes('${') || value.includes('{{') || value.includes('}}')) return true
    if (value.startsWith('<') && value.endsWith('>')) return true
    if (/^\$[A-Za-z_][A-Za-z0-9_]*$/u.test(value)) return true
    if (/(?:process\.env|os\.environ|import\.meta\.env)/i.test(value)) return true
    if (/^[A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*)+$/u.test(value)) return true
    if (value.includes('(') || value.includes(')')) return true

    // Từ khóa placeholder phổ biến.
    if (/^(?:your[-_]|xxxx)/i.test(lower)) return true
    if (
        /(?:changeme|change_me|change-me|placeholder|example|your[-_]?(?:password|passwd|secret|token|key|api))/i.test(
            value
        )
    ) {
        return true
    }
    if (
        [
            'password',
            'passwd',
            'secret',
            'token',
            'apikey',
            'api_key',
            'default',
            'dummy',
            'sample',
            'testing',
            'undefined'
        ].includes(lower)
    ) {
        return true
    }
    if (/^(?:none|null|nil|true|false)$/i.test(value)) return true

    // Lặp một ký tự hoặc độ đa dạng quá thấp.
    if (/^(.)\1+$/u.test(value)) return true
    const distinct = new Set(value).size
    if (distinct < 4) return true

    // Kiểm tra entropy cao CHỈ trong ngữ cảnh gán tên giống secret (không quét chuỗi tuỳ ý).
    const entropy = shannonEntropy(value)
    if (value.length < 12 && entropy < 2.5) return true
    if (entropy < 2.0) return true

    return false
}

/** Đẩy phát hiện từ một match có indices. */
function pushFinding(
    findings: SecretFinding[],
    type: SecretType,
    lineNumber: number,
    match: IndexedMatch,
    groups: readonly number[]
): boolean {
    for (const group of groups) {
        const range = match.indices?.[group]
        if (range && range[1] > range[0]) {
            findings.push({ type, line: lineNumber, start: range[0], end: range[1] })
            return true
        }
    }
    return false
}

/**
 * scanForSecrets
 *
 * Chức năng chính: quét văn bản đã chọn dải dòng để tìm khóa riêng PEM và các secret heuristic.
 *
 * @param text Văn bản sẽ được gửi (sau khi chọn dải dòng, trước khi che).
 * @param options Trần dòng/thời gian/đồng hồ inject được.
 * @returns Danh sách phát hiện nội bộ + cờ chặn PEM + cờ hết ngân sách.
 */
export function scanForSecrets(text: string, options: ScanOptions = {}): ScanResult {
    const maxLineLength = options.maxLineLength ?? ATTACHMENT_LIMITS.maxScanLineLength
    const timeBudgetMs = options.timeBudgetMs ?? ATTACHMENT_LIMITS.scanTimeBudgetMs
    const now = options.now ?? Date.now
    const maxFindings = options.maxFindings ?? 5_000

    const findings: SecretFinding[] = []
    let blockedByPrivateKey = false
    let skippedLongLines = 0
    let timedOut = false

    // 1) Khối khóa riêng PEM (bất kể dòng dài hay ngắn) → chặn toàn bộ tệp.
    if (PEM_PRIVATE_KEY_PATTERN.test(text)) blockedByPrivateKey = true

    const startedAt = now()
    const lines = text.split(/\r\n|\r|\n/)

    for (let index = 0; index < lines.length; index += 1) {
        if (now() - startedAt > timeBudgetMs) {
            timedOut = true
            break
        }

        const line = lines[index] ?? ''
        if (line.length > maxLineLength) {
            skippedLongLines += 1
            continue
        }
        if (line.length === 0) continue

        const lineNumber = index + 1

        for (const pattern of TOKEN_PATTERNS) {
            const regex = pattern.regex
            regex.lastIndex = 0
            for (;;) {
                const match = regex.exec(line) as IndexedMatch | null
                if (!match) break
                if (match[0].length === 0) regex.lastIndex += 1
                if (pattern.type === 'URL_CREDENTIALS') {
                    const password = match[2] ?? ''
                    if (password.startsWith('[REDACTED:')) continue
                }
                pushFinding(findings, pattern.type, lineNumber, match, pattern.groups)
                if (findings.length >= maxFindings) {
                    timedOut = true
                    break
                }
            }
            if (timedOut) break
        }
        if (timedOut) break

        const generic = GENERIC_ASSIGNMENT_PATTERN
        generic.lastIndex = 0
        for (;;) {
            const match = generic.exec(line) as IndexedMatch | null
            if (!match) break
            if (match[0].length === 0) generic.lastIndex += 1

            const groupIndex = match.indices?.[2]
                ? 2
                : match.indices?.[3]
                  ? 3
                  : match.indices?.[4]
                    ? 4
                    : -1

            if (groupIndex > 0) {
                const value = match[groupIndex] ?? ''
                if (!isPlaceholderValue(value)) {
                    pushFinding(findings, 'GENERIC_SECRET', lineNumber, match, [groupIndex])
                    if (findings.length >= maxFindings) {
                        timedOut = true
                        break
                    }
                }
            }
        }
        if (timedOut) break
    }

    return { findings, blockedByPrivateKey, skippedLongLines, timedOut }
}

/** Một khoảng đã gộp để che. */
interface MergedRange {
    start: number
    end: number
    type: SecretType
}

/** Gộp các phát hiện chồng lấn trên một dòng một cách xác định. */
function mergeLineFindings(findings: readonly SecretFinding[]): MergedRange[] {
    const sorted = findings
        .filter((finding) => finding.end > finding.start)
        .slice()
        .sort((left, right) => {
            if (left.start !== right.start) return left.start - right.start
            if (left.end !== right.end) return right.end - left.end
            return (TYPE_PRIORITY.get(left.type) ?? 99) - (TYPE_PRIORITY.get(right.type) ?? 99)
        })

    const merged: MergedRange[] = []
    for (const finding of sorted) {
        const last = merged[merged.length - 1]
        if (last && finding.start < last.end) {
            if (finding.end > last.end) last.end = finding.end
            // Loại của khoảng gộp: loại cụ thể hơn (ưu tiên thấp hơn) nếu có phát hiện bao trùng.
            const currentPriority = TYPE_PRIORITY.get(last.type) ?? 99
            const nextPriority = TYPE_PRIORITY.get(finding.type) ?? 99
            if (nextPriority < currentPriority) last.type = finding.type
            continue
        }
        merged.push({ start: finding.start, end: finding.end, type: finding.type })
    }
    return merged
}

/**
 * redactSecrets
 *
 * Chức năng chính: thay CHỈ giá trị secret bằng `[REDACTED:<TYPE>]`, giữ nguyên cấu trúc dòng.
 *
 * - Idempotent: chạy lại trên kết quả đã che không tìm thấy thêm (marker bị bộ quét bỏ qua).
 * - Không xoá dòng, không đổi số dòng.
 * - Gộp chồng lấn xác định; marker chỉ chứa loại.
 */
export function redactSecrets(text: string, findings: readonly SecretFinding[]): RedactionResult {
    if (findings.length === 0) return { text, redactions: { count: 0, types: [] } }

    const byLine = new Map<number, SecretFinding[]>()
    for (const finding of findings) {
        const list = byLine.get(finding.line)
        if (list) list.push(finding)
        else byLine.set(finding.line, [finding])
    }

    const parts = text.split(/(\r\n|\r|\n)/)
    let count = 0
    const typesSeen = new Set<SecretType>()

    for (const [lineNumber, lineFindings] of byLine) {
        const partIndex = (lineNumber - 1) * 2
        if (partIndex < 0 || partIndex >= parts.length) continue

        const line = parts[partIndex] ?? ''
        const merged = mergeLineFindings(lineFindings)
        if (merged.length === 0) continue

        let cursor = 0
        let output = ''
        for (const range of merged) {
            if (range.start < cursor || range.end > line.length) continue
            output += line.slice(cursor, range.start)
            output += `[REDACTED:${range.type}]`
            cursor = range.end
            count += 1
            typesSeen.add(range.type)
        }
        output += line.slice(cursor)
        parts[partIndex] = output
    }

    const types = Array.from(typesSeen).sort(
        (left, right) => (TYPE_PRIORITY.get(left) ?? 99) - (TYPE_PRIORITY.get(right) ?? 99)
    )
    return { text: parts.join(''), redactions: { count, types } }
}

/**
 * redactAppApiKey
 *
 * Chức năng chính: lớp phòng thủ cuối — thay đúng chuỗi API key của người dùng (nếu có) bằng
 * marker `[REDACTED:APP_API_KEY]`. Không log/cache key.
 */
export function redactAppApiKey(
    text: string,
    apiKey: string | null | undefined
): { text: string; count: number } {
    if (!apiKey || apiKey.length < 8) return { text, count: 0 }
    if (!text.includes(apiKey)) return { text, count: 0 }

    const parts = text.split(apiKey)
    return { text: parts.join('[REDACTED:APP_API_KEY]'), count: parts.length - 1 }
}
