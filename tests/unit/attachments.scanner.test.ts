import { describe, expect, it } from 'vitest'
import {
    redactAppApiKey,
    redactSecrets,
    scanForSecrets
} from '@main/services/attachments/secret.scanner'

/** Tiện ích: quét + che một văn bản. */
function scanAndRedact(
    text: string,
    options: Parameters<typeof scanForSecrets>[1] = {}
): { scan: ReturnType<typeof scanForSecrets>; redacted: ReturnType<typeof redactSecrets> } {
    const scan = scanForSecrets(text, options)
    return { scan, redacted: redactSecrets(text, scan.findings) }
}

/**
 * Ghép các mảnh tại runtime để source test không chứa chuỗi trông giống credential thật
 * (tránh bị secret scanner của git/GitHub chặn khi push). Đây là dữ liệu giả hoàn toàn.
 */
function synth(...parts: string[]): string {
    return parts.join('')
}

const AWESOME_SECRET_VALUE = synth('Sup3r', 'S3cret', 'Value!')
const API_KEY_TOKEN = synth('ghp', '_', 'abcdefghijklmnopqrstuvwxyz', '0123456789')
const AWS_SECRET = Array.from({ length: 40 }, (_, index) =>
    'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'.charAt((index * 7 + 3) % 62)
).join('')
const AWS_ACCESS_KEY_ID = synth('AK', 'IA', 'IOSFODNN7EXAMPLE')
const BEARER_VALUE = synth('abcdef', '1234567890')
const BASIC_VALUE = synth('dXNl', 'cjpwYXNzd29yZA==')
const URL_PASSWORD = synth('s3cr3t', 'Pass!')
const GITHUB_Z_TOKEN = synth('ghp', '_', 'Z'.repeat(32))

describe('secret scanner — từng loại secret', () => {
    it('AWS access key id', () => {
        const text = `aws_access_key_id = ${AWS_ACCESS_KEY_ID}`
        const { scan, redacted } = scanAndRedact(text)
        expect(scan.findings.map((f) => f.type)).toContain('AWS_ACCESS_KEY_ID')
        expect(redacted.text).toBe('aws_access_key_id = [REDACTED:AWS_ACCESS_KEY_ID]')
    })

    it('AWS secret access key gần tên khóa', () => {
        const text = `AWS_SECRET_ACCESS_KEY = "${AWS_SECRET}"`
        const { scan, redacted } = scanAndRedact(text)
        expect(scan.findings.some((f) => f.type === 'AWS_SECRET_ACCESS_KEY')).toBe(true)
        expect(redacted.text).toBe('AWS_SECRET_ACCESS_KEY = "[REDACTED:AWS_SECRET_ACCESS_KEY]"')
    })

    it('GitHub tokens ghp_, github_pat_', () => {
        const ghp = `token: ${API_KEY_TOKEN}`
        expect(scanAndRedact(ghp).redacted.text).toBe('token: [REDACTED:GITHUB_TOKEN]')
        const pat = synth('github', '_pat_', 'A'.repeat(30))
        const { scan, redacted } = scanAndRedact(pat)
        expect(scan.findings.map((f) => f.type)).toContain('GITHUB_TOKEN')
        expect(redacted.text).toBe('[REDACTED:GITHUB_TOKEN]')
    })

    it('Slack token', () => {
        const slackToken = synth('xox', 'b-', '123456789012', '-', 'abcdefghijklmnop')
        const text = `slack = "${slackToken}"`
        const { scan, redacted } = scanAndRedact(text)
        expect(scan.findings.map((f) => f.type)).toContain('SLACK_TOKEN')
        expect(redacted.text).toBe('slack = "[REDACTED:SLACK_TOKEN]"')
    })

    it('Google API key', () => {
        const key = synth('AI', 'za', 'A'.repeat(20), '1234567890abcde')
        expect(key.length).toBe(39)
        const { scan, redacted } = scanAndRedact(`key=${key}`)
        expect(scan.findings.map((f) => f.type)).toContain('GOOGLE_API_KEY')
        expect(redacted.text).toBe('key=[REDACTED:GOOGLE_API_KEY]')
        expect(redacted.text).not.toContain(key)
    })

    it('Stripe live key', () => {
        const stripeKey = synth('sk', '_live_', '51HxYzAbCdEfGhIjKlMnOpQr')
        const text = `stripe = ${stripeKey}`
        const { scan, redacted } = scanAndRedact(text)
        expect(scan.findings.map((f) => f.type)).toContain('STRIPE_LIVE_KEY')
        expect(redacted.text).toBe('stripe = [REDACTED:STRIPE_LIVE_KEY]')
    })

    it('JWT', () => {
        const jwt = [
            synth('eyJ', 'hbGciOiJIUzI1NiJ9'),
            synth('eyJ', 'zdWIiOiIxMjM0NTY3ODkwIn0'),
            synth('dBj', 'ftJeZ4CVP-mB92K27uhbUJU1p1r', '_wW1gFWFOEjXk')
        ].join('.')
        const { scan, redacted } = scanAndRedact(`Authorization: Bearer ${jwt}`)
        expect(scan.findings.map((f) => f.type)).toContain('JWT')
        expect(redacted.text).not.toContain(jwt)
        expect(redacted.text).toContain('[REDACTED:')
    })

    it('Authorization Bearer/Basic giữ tên header, chỉ che giá trị', () => {
        const bearer = scanAndRedact(`Authorization: Bearer ${BEARER_VALUE}`).redacted.text
        expect(bearer).toBe('Authorization: Bearer [REDACTED:AUTH_HEADER]')
        const basic = scanAndRedact(`authorization: Basic ${BASIC_VALUE}`).redacted.text
        expect(basic).toBe('authorization: Basic [REDACTED:AUTH_HEADER]')
    })

    it('URL có user:password@host chỉ che password', () => {
        const { scan, redacted } = scanAndRedact(
            `DATABASE_URL=postgres://admin:${URL_PASSWORD}@db.example.com:5432/app`
        )
        expect(scan.findings.map((f) => f.type)).toContain('URL_CREDENTIALS')
        expect(redacted.text).toBe(
            'DATABASE_URL=postgres://admin:[REDACTED:URL_CREDENTIALS]@db.example.com:5432/app'
        )
    })

    it('nvapi- style key (UNVERIFIED — heuristic bổ sung)', () => {
        const key = synth('nv', 'api-', 'AbCdEfGhIjKlMnOpQrStUvWxYz123456')
        const { scan, redacted } = scanAndRedact(`NVIDIA_API_KEY=${key}`)
        expect(scan.findings.map((f) => f.type)).toContain('NVIDIA_API_KEY')
        expect(redacted.text).not.toContain(key)
    })

    it('generic assignment trong JSON/YAML/ini/source/shell/Markdown', () => {
        const samples = [
            `{"password": "${AWESOME_SECRET_VALUE}"}`,
            `password: ${AWESOME_SECRET_VALUE}`,
            `[db]\npassword = ${AWESOME_SECRET_VALUE}`,
            `const apiKey = "${AWESOME_SECRET_VALUE}"`,
            `export DB_PASSWORD='${AWESOME_SECRET_VALUE}'`
        ]
        for (const sample of samples.slice(0, 5)) {
            const { scan, redacted } = scanAndRedact(sample)
            expect(scan.findings.length, sample).toBeGreaterThan(0)
            expect(redacted.text, sample).toContain('[REDACTED:')
            expect(redacted.text, sample).not.toContain(AWESOME_SECRET_VALUE)
        }
    })

    it('che CHỈ giá trị, giữ tên field', () => {
        const { redacted } = scanAndRedact(`"client_secret": "${AWESOME_SECRET_VALUE}"`)
        expect(redacted.text).toBe('"client_secret": "[REDACTED:GENERIC_SECRET]"')
    })
})

describe('secret scanner — placeholder và âm tính giả', () => {
    const placeholders = [
        'password = "changeme"',
        'password = "your-password-here"',
        'password = "${API_KEY}"',
        'password = "process.env.PASSWORD"',
        'api_key = "${API_KEY_VALUE}"',
        'token = os.environ["TOKEN"]',
        'secret = "<secret>"',
        'password = "xxxxxxxx"',
        'password = "aaaaaaaa"',
        'password = "example123"',
        'auth = "{{token}}"',
        'secret = "null"',
        'token = "short"',
        'password = "testtesttest"',
        'max_tokens = 4096',
        'tokenCount = 123456789',
        'const token = getTokenFromStore()'
    ]

    for (const line of placeholders) {
        it(`không che placeholder: ${line}`, () => {
            const { scan, redacted } = scanAndRedact(line)
            expect(scan.findings).toEqual([])
            expect(redacted.text).toBe(line)
        })
    }

    it('không che hash, UUID, base64, mã minified', () => {
        const samples = [
            'sha256: 9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08',
            'id=550e8400-e29b-41d4-a716-446655440000',
            `payload: ${'QWxhZGRpbjpvcGVuIHNlc2FtZQ=='.repeat(4)}`,
            'function a(e){return e.token?e.token:null}',
            'const body = { token: count, auth: enabled }'
        ]
        for (const sample of samples) {
            const { scan, redacted } = scanAndRedact(sample)
            expect(scan.findings, sample).toEqual([])
            expect(redacted.text, sample).toBe(sample)
        }
    })
})

describe('secret scanner — PEM private key chặn cả tệp', () => {
    const variants = [
        'RSA PRIVATE KEY',
        'EC PRIVATE KEY',
        'OPENSSH PRIVATE KEY',
        'ENCRYPTED PRIVATE KEY'
    ]
    for (const kind of variants) {
        it(`nhận diện -----BEGIN ${kind}-----`, () => {
            const begin = synth('-----BEGIN ', kind, '-----')
            const end = synth('-----END ', kind, '-----')
            const text = `line 1\n${begin}\nAAAA\n${end}\n`
            const scan = scanForSecrets(text)
            expect(scan.blockedByPrivateKey).toBe(true)
        })
    }
})

describe('secret scanner — cấu trúc dòng, gộp, idempotent, Unicode', () => {
    it('giữ nguyên số dòng và kiểu xuống dòng khi che', () => {
        const text = `a\r\npassword = "${AWESOME_SECRET_VALUE}"\r\nc\r\nd`
        const { scan, redacted } = scanAndRedact(text)
        const line = scan.findings[0]?.line
        expect(line).toBe(2)
        expect(redacted.text).toBe('a\r\npassword = "[REDACTED:GENERIC_SECRET]"\r\nc\r\nd')
        expect(redacted.text.split(/\r\n/u).length).toBe(text.split(/\r\n/u).length)
    })

    it('che idempotent: quét lại văn bản đã che không tìm thêm', () => {
        const text = [
            `password = "${AWESOME_SECRET_VALUE}"`,
            `token: ${API_KEY_TOKEN}`,
            `Authorization: Bearer ${BEARER_VALUE}`,
            `DATABASE_URL=postgres://admin:${URL_PASSWORD}@db.example.com/app`
        ].join('\n')
        const first = scanAndRedact(text)
        expect(first.redacted.redactions.count).toBeGreaterThanOrEqual(4)
        const second = scanAndRedact(first.redacted.text)
        expect(second.scan.findings).toEqual([])
        expect(second.redacted.text).toBe(first.redacted.text)
    })

    it('gộp chồng lấn xác định, marker chỉ chứa loại', () => {
        const text = `token = "${API_KEY_TOKEN}"`
        const { redacted } = scanAndRedact(text)
        // Cả GITHUB_TOKEN và GENERIC_SECRET cùng khớp giá trị → gộp thành một marker cụ thể.
        expect(redacted.redactions.count).toBe(1)
        expect(redacted.redactions.types).toEqual(['GITHUB_TOKEN'])
        expect(redacted.text).toBe('token = "[REDACTED:GITHUB_TOKEN]"')
        expect(redacted.text).not.toContain(API_KEY_TOKEN)
    })

    it('nhiều secret liền kề trên cùng dòng', () => {
        const text = `password=${AWESOME_SECRET_VALUE}; token=${API_KEY_TOKEN}; c=${GITHUB_Z_TOKEN}`
        const { redacted } = scanAndRedact(text)
        expect(redacted.redactions.count).toBeGreaterThanOrEqual(2)
        expect(redacted.text).not.toContain(AWESOME_SECRET_VALUE)
        expect(redacted.text).not.toContain(API_KEY_TOKEN)
    })

    it('Unicode xung quanh secret được giữ nguyên', () => {
        const text = `Tiếng Việt có dấu: mật khẩu là password = "${AWESOME_SECRET_VALUE}" 中文秘密`
        const { redacted } = scanAndRedact(text)
        expect(redacted.text).toBe(
            'Tiếng Việt có dấu: mật khẩu là password = "[REDACTED:GENERIC_SECRET]" 中文秘密'
        )
    })

    it('redact không có findings trả nguyên văn', () => {
        expect(redactSecrets('abc', []).text).toBe('abc')
    })
})

describe('secret scanner — chống ReDoS và giới hạn', () => {
    it('dòng quá dài bị bỏ qua và có đếm', () => {
        const long = `${'a'.repeat(10_000)} password = "${AWESOME_SECRET_VALUE}"`
        const scan = scanForSecrets(long)
        expect(scan.skippedLongLines).toBe(1)
        expect(scan.findings).toEqual([])
    })

    it('hết ngân sách thời gian → timedOut (fail closed)', () => {
        let time = 0
        const scan = scanForSecrets('a\nb\nc\nd', {
            timeBudgetMs: 5,
            now: () => {
                time += 10
                return time
            }
        })
        expect(scan.timedOut).toBe(true)
    })

    it('đầu vào đối kháng không làm treo và kết thúc nhanh', () => {
        const adversarial = [
            '='.repeat(4000),
            'a='.repeat(2000),
            '"'.repeat(4000),
            "'".repeat(4000),
            'password=' + 'a'.repeat(4000),
            'Authorization: Bearer ' + 'A'.repeat(4000),
            'x'.repeat(4000) + '://' + 'y'.repeat(0),
            'data:image/png;base64,' + 'A'.repeat(4000)
        ].join('\n')
        const started = Date.now()
        const scan = scanForSecrets(adversarial)
        expect(Date.now() - started).toBeLessThan(2000)
        expect(scan.timedOut).toBe(false)
    })
})

describe('canary API key của ứng dụng', () => {
    it('thay đúng chuỗi key bằng marker APP_API_KEY', () => {
        const key = synth('nv', 'api-', 'SENTINEL-CANARY-', '0123456789abcdef')
        const text = `before ${key} middle ${key} after`
        const result = redactAppApiKey(text, key)
        expect(result.count).toBe(2)
        expect(result.text).toBe(
            'before [REDACTED:APP_API_KEY] middle [REDACTED:APP_API_KEY] after'
        )
        expect(result.text).not.toContain(key)
    })

    it('credential không khả dụng/không có key thì bỏ qua im lặng', () => {
        expect(redactAppApiKey('abc', null)).toEqual({ text: 'abc', count: 0 })
        expect(redactAppApiKey('abc', undefined)).toEqual({ text: 'abc', count: 0 })
        expect(redactAppApiKey('abc', 'short')).toEqual({ text: 'abc', count: 0 })
        expect(redactAppApiKey('abc', 'not-present-in-text')).toEqual({
            text: 'abc',
            count: 0
        })
    })
})
