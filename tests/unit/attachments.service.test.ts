import { createHash } from 'node:crypto'
import { describe, expect, it, vi } from 'vitest'
import {
    createAttachmentService,
    type AttachmentServiceDeps,
    type AttachmentWorkspacePort
} from '@main/services/attachments/attachment.service'
import type { ConsentService } from '@main/services/attachments/consent.service'
import { countTextLines } from '@main/services/workspace/file-classification'
import { ATTACHMENT_LIMITS } from '@/shared/constants/attachments.constants'
import type { Result } from '@/shared/types/result'
import type { FileContent, WorkspaceInfo } from '@/shared/types/workspace'
import { fail, ok } from '@/shared/utils/result'

const WORKSPACE_ID = '11111111-1111-4111-8111-111111111111'
const TOKEN = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
const WINDOW = 7
const OTHER_WINDOW = 8

/**
 * Ghép chuỗi tại runtime để source test không chứa credential trông giống thật
 * (tránh secret scanner của git/GitHub chặn push). Đây là dữ liệu giả hoàn toàn.
 */
function synth(...parts: string[]): string {
    return parts.join('')
}

const SENTINEL_KEY = synth('SENTINEL-', 'APPKEY-', '0123456789abcdef')
const GENERIC_SECRET_SAMPLE = synth('Sup3r', 'S3cret', 'Value!')

interface Harness {
    service: ReturnType<typeof createAttachmentService>
    files: Map<string, FileContent>
    workspace: { current: WorkspaceInfo | null; reads: string[] }
    readFile: ReturnType<typeof vi.fn>
    confirmConsent: ReturnType<typeof vi.fn>
    consentState: { valid: boolean }
    logger: {
        calls: unknown[]
        info: ReturnType<typeof vi.fn>
        warn: ReturnType<typeof vi.fn>
        error: ReturnType<typeof vi.fn>
        debug: ReturnType<typeof vi.fn>
    }
    apiKey: { value: string | null }
}

function textContent(text: string, language = 'typescript'): FileContent {
    const bytes = new TextEncoder().encode(text).length
    return {
        kind: 'text',
        text,
        language,
        encoding: 'utf-8',
        lineEnding: 'lf',
        lineCount: countTextLines(text),
        sizeBytes: bytes,
        truncated: false,
        version: { mtimeMs: 1, size: bytes }
    }
}

function createHarness(options: { apiKey?: string | null; now?: () => number } = {}): Harness {
    const files = new Map<string, FileContent>()
    const workspace = {
        current: {
            id: WORKSPACE_ID,
            token: TOKEN,
            name: 'ws',
            displayPath: '…/ws'
        } as WorkspaceInfo | null,
        reads: [] as string[]
    }

    const readFile = vi.fn(async (token: string, path: string): Promise<Result<FileContent>> => {
        if (!workspace.current || workspace.current.token !== token) {
            return fail('WORKSPACE_CHANGED', 'đổi')
        }
        workspace.reads.push(path)
        const content = files.get(path)
        if (!content) return fail('PATH_NOT_FOUND', 'không tìm thấy')
        return ok(content)
    })

    const port: AttachmentWorkspacePort = {
        getCurrent: () => workspace.current,
        readFile
    }

    const consentState = { valid: false }
    const consent: ConsentService = {
        initialize: async () => undefined,
        getStatus: () =>
            consentState.valid
                ? { consented: true, consentedAt: '2026-01-02T03:04:05.000Z', textVersion: 1 }
                : { consented: false, textVersion: 1 },
        hasValidConsent: () => consentState.valid,
        grant: async () => {
            consentState.valid = true
            return ok({ consentedAt: '2026-01-02T03:04:05.000Z', textVersion: 1 })
        },
        reset: async () => {
            consentState.valid = false
            return ok({})
        }
    }

    const confirmConsent = vi.fn(async () => true)
    const apiKey = { value: options.apiKey ?? null }
    let idCounter = 0
    const createId = (): string => {
        idCounter += 1
        return `00000000-0000-4000-8000-${String(idCounter).padStart(12, '0')}`
    }

    const calls: unknown[] = []
    const logger = {
        calls,
        info: vi.fn((...args: unknown[]) => {
            calls.push(args)
        }),
        warn: vi.fn((...args: unknown[]) => {
            calls.push(args)
        }),
        error: vi.fn((...args: unknown[]) => {
            calls.push(args)
        }),
        debug: vi.fn((...args: unknown[]) => {
            calls.push(args)
        })
    }

    const deps: AttachmentServiceDeps = {
        workspace: port,
        consent,
        confirmConsent,
        credentials: {
            getKeyForMainUse: async () =>
                apiKey.value ? ok(apiKey.value) : fail('NOT_CONFIGURED', 'chưa có key')
        },
        logger: logger as unknown as AttachmentServiceDeps['logger'],
        now: options.now ?? (() => 1_000),
        createId
    }

    return {
        service: createAttachmentService(deps),
        files,
        workspace,
        readFile,
        confirmConsent,
        consentState,
        logger,
        apiKey
    }
}

describe('F10 attachment service — prepare/getPreview', () => {
    it('chuẩn bị toàn bộ tệp: metadata đúng, preview = đúng văn bản sẽ gửi', async () => {
        const h = createHarness()
        const text = 'const a = 1\nconst b = 2\n'
        h.files.set('src/app.ts', textContent(text))
        const result = await h.service.prepare(WINDOW, {
            token: TOKEN,
            path: 'src/app.ts',
            range: null
        })
        expect(result.ok).toBe(true)
        if (!result.ok) return
        const meta = result.data.attachment
        expect(meta).toMatchObject({
            workspaceId: WORKSPACE_ID,
            path: 'src/app.ts',
            name: 'app.ts',
            language: 'typescript',
            range: null,
            totalLines: 3,
            sentLines: 3,
            sizeBytes: new TextEncoder().encode(text).length,
            tokenEstimate: Math.ceil(text.length / 4),
            redactions: { count: 0, types: [] }
        })
        expect(meta.contentSha256).toBe(createHash('sha256').update(text, 'utf8').digest('hex'))
        expect(h.service.pendingStats()).toEqual({ count: 1, bytes: meta.sizeBytes })

        const preview = h.service.getPreview(WINDOW, meta.id)
        expect(preview.ok).toBe(true)
        if (!preview.ok) return
        expect(preview.data).toEqual({ text, meta, truncated: false })
    })

    it('chuẩn bị dải dòng: chỉ dòng chọn được quét/gửi, tổng dòng là cả tệp', async () => {
        const h = createHarness()
        const text = `dòng 1\npassword = "${GENERIC_SECRET_SAMPLE}"\ndòng 3\ndòng 4`
        h.files.set('a.txt', textContent(text, 'plaintext'))
        const result = await h.service.prepare(WINDOW, {
            token: TOKEN,
            path: 'a.txt',
            range: { startLine: 3, endLine: 4 }
        })
        expect(result.ok).toBe(true)
        if (!result.ok) return
        expect(result.data.attachment).toMatchObject({
            range: { startLine: 3, endLine: 4 },
            totalLines: 4,
            sentLines: 2,
            redactions: { count: 0, types: [] }
        })
        const preview = h.service.getPreview(WINDOW, result.data.attachment.id)
        expect(preview.ok).toBe(true)
        if (preview.ok) expect(preview.data.text).toBe('dòng 3\ndòng 4')
    })

    it('che secret trong tệp và preview/hash phản ánh văn bản ĐÃ CHE', async () => {
        const h = createHarness()
        const secret = GENERIC_SECRET_SAMPLE
        h.files.set('conf.json', textContent(`{\n  "password": "${secret}"\n}`, 'json'))
        const result = await h.service.prepare(WINDOW, { token: TOKEN, path: 'conf.json' })
        expect(result.ok).toBe(true)
        if (!result.ok) return
        const meta = result.data.attachment
        expect(meta.redactions).toEqual({ count: 1, types: ['GENERIC_SECRET'] })
        const preview = h.service.getPreview(WINDOW, meta.id)
        expect(preview.ok).toBe(true)
        if (!preview.ok) return
        expect(preview.data.text).toBe('{\n  "password": "[REDACTED:GENERIC_SECRET]"\n}')
        expect(preview.data.text).not.toContain(secret)
        expect(preview.data.meta.contentSha256).toBe(
            createHash('sha256').update(preview.data.text, 'utf8').digest('hex')
        )
        expect(JSON.stringify(meta)).not.toContain(secret)
    })

    it('canary: thay API key đang lưu bằng [REDACTED:APP_API_KEY]; thiếu credential thì bỏ qua', async () => {
        const key = SENTINEL_KEY
        const h = createHarness({ apiKey: key })
        h.files.set('note.txt', textContent(`trước ${key} sau`))
        const result = await h.service.prepare(WINDOW, { token: TOKEN, path: 'note.txt' })
        expect(result.ok).toBe(true)
        if (!result.ok) return
        expect(result.data.attachment.redactions.types).toContain('APP_API_KEY')
        const preview = h.service.getPreview(WINDOW, result.data.attachment.id)
        expect(preview.ok).toBe(true)
        if (preview.ok) {
            expect(preview.data.text).toBe('trước [REDACTED:APP_API_KEY] sau')
            expect(preview.data.text).not.toContain(key)
            expect(JSON.stringify(preview.data.meta)).not.toContain(key)
        }

        const h2 = createHarness({ apiKey: null })
        h2.files.set('note.txt', textContent(`trước ${key} sau`))
        const second = await h2.service.prepare(WINDOW, { token: TOKEN, path: 'note.txt' })
        expect(second.ok).toBe(true)
        if (second.ok) {
            const p = h2.service.getPreview(WINDOW, second.data.attachment.id)
            if (p.ok) expect(p.data.text).toBe(`trước ${key} sau`)
        }
    })

    it('khóa riêng PEM chặn toàn bộ tệp', async () => {
        const h = createHarness()
        const pemBlock = [
            'mở đầu',
            synth('-----BEGIN ', 'OPENSSH ', 'PRIVATE KEY-----'),
            'abc',
            synth('-----END ', 'OPENSSH ', 'PRIVATE KEY-----'),
            ''
        ].join('\n')
        h.files.set('key.txt', textContent(pemBlock))
        const result = await h.service.prepare(WINDOW, { token: TOKEN, path: 'key.txt' })
        expect(result).toMatchObject({ ok: false, error: { code: 'ATTACHMENT_BLOCKED_SENSITIVE' } })
        expect(h.service.pendingStats().count).toBe(0)
    })

    it('chặn đường dẫn nhạy cảm TRƯỚC khi đọc', async () => {
        const h = createHarness()
        h.files.set('.env', textContent('SECRET=x'))
        const result = await h.service.prepare(WINDOW, { token: TOKEN, path: '.env' })
        expect(result).toMatchObject({ ok: false, error: { code: 'ATTACHMENT_BLOCKED_SENSITIVE' } })
        expect(result.ok ? '' : result.error.message).not.toContain('.env')
        expect(h.readFile).not.toHaveBeenCalled()
    })

    it('tệp nhị phân/không hỗ trợ mã hóa', async () => {
        const h = createHarness()
        h.files.set('bin.dat', { kind: 'binary', sizeBytes: 10, version: { mtimeMs: 1, size: 10 } })
        h.files.set('latin.txt', {
            kind: 'unsupported-encoding',
            sizeBytes: 10,
            version: { mtimeMs: 1, size: 10 }
        })
        expect(await h.service.prepare(WINDOW, { token: TOKEN, path: 'bin.dat' })).toMatchObject({
            ok: false,
            error: { code: 'ATTACHMENT_BINARY' }
        })
        expect(await h.service.prepare(WINDOW, { token: TOKEN, path: 'latin.txt' })).toMatchObject({
            ok: false,
            error: { code: 'ATTACHMENT_UNSUPPORTED_ENCODING' }
        })
    })

    it('quá lớn: văn bản sau che > 128 KiB, tệp nguồn bị cắt, hoặc dải > MAX_RANGE_LINES', async () => {
        const h = createHarness()
        h.files.set('big.txt', textContent('a'.repeat(ATTACHMENT_LIMITS.maxAttachBytesPerFile + 1)))
        expect(await h.service.prepare(WINDOW, { token: TOKEN, path: 'big.txt' })).toMatchObject({
            ok: false,
            error: { code: 'ATTACHMENT_TOO_LARGE' }
        })

        const truncated = textContent('short')
        h.files.set('huge.txt', {
            ...(truncated as Extract<FileContent, { kind: 'text' }>),
            truncated: true,
            sizeBytes: ATTACHMENT_LIMITS.maxSourceReadBytes + 10
        })
        expect(await h.service.prepare(WINDOW, { token: TOKEN, path: 'huge.txt' })).toMatchObject({
            ok: false,
            error: { code: 'ATTACHMENT_TOO_LARGE' }
        })

        h.files.set('many.txt', textContent('x\n'.repeat(ATTACHMENT_LIMITS.maxRangeLines + 10)))
        expect(
            await h.service.prepare(WINDOW, {
                token: TOKEN,
                path: 'many.txt',
                range: { startLine: 1, endLine: ATTACHMENT_LIMITS.maxRangeLines + 1 }
            })
        ).toMatchObject({ ok: false, error: { code: 'ATTACHMENT_TOO_LARGE' } })
        expect(h.service.pendingStats().count).toBe(0)
    })

    it('dải dòng không hợp lệ trả ATTACHMENT_RANGE_INVALID', async () => {
        const h = createHarness()
        h.files.set('a.txt', textContent('1\n2\n3'))
        for (const range of [
            { startLine: 0, endLine: 1 },
            { startLine: -1, endLine: 1 },
            { startLine: 2, endLine: 1 },
            { startLine: 1, endLine: 4 },
            { startLine: 1.5, endLine: 2 }
        ]) {
            expect(
                await h.service.prepare(WINDOW, { token: TOKEN, path: 'a.txt', range })
            ).toMatchObject({
                ok: false,
                error: { code: 'ATTACHMENT_RANGE_INVALID' }
            })
        }
        expect(h.service.pendingStats().count).toBe(0)
    })

    it('tệp rỗng và tệp một dòng không newline cuối', async () => {
        const h = createHarness()
        h.files.set('empty.txt', textContent(''))
        h.files.set('one.txt', textContent('chỉ một dòng'))
        const empty = await h.service.prepare(WINDOW, { token: TOKEN, path: 'empty.txt' })
        expect(empty.ok).toBe(true)
        if (empty.ok) {
            expect(empty.data.attachment).toMatchObject({
                totalLines: 0,
                sentLines: 0,
                sizeBytes: 0,
                tokenEstimate: 0,
                contentSha256: createHash('sha256').update('', 'utf8').digest('hex')
            })
        }
        const one = await h.service.prepare(WINDOW, { token: TOKEN, path: 'one.txt' })
        expect(one.ok).toBe(true)
        if (one.ok) expect(one.data.attachment).toMatchObject({ totalLines: 1, sentLines: 1 })
    })

    it('trùng tệp + cùng dải dòng bị từ chối; dải khác thì được', async () => {
        const h = createHarness()
        h.files.set('a.txt', textContent('1\n2\n3'))
        expect(
            (await h.service.prepare(WINDOW, { token: TOKEN, path: 'a.txt', range: null })).ok
        ).toBe(true)
        expect(
            await h.service.prepare(WINDOW, { token: TOKEN, path: 'a.txt', range: null })
        ).toMatchObject({
            ok: false,
            error: { code: 'ATTACHMENT_DUPLICATE' }
        })
        expect(
            (
                await h.service.prepare(WINDOW, {
                    token: TOKEN,
                    path: 'a.txt',
                    range: { startLine: 1, endLine: 1 }
                })
            ).ok
        ).toBe(true)
    })

    it('giới hạn số mục pending (không evict ngầm)', async () => {
        const h = createHarness()
        for (let index = 0; index < ATTACHMENT_LIMITS.maxPendingEntries + 1; index += 1) {
            h.files.set(`f${index}.txt`, textContent(`nội dung ${index}`))
        }
        for (let index = 0; index < ATTACHMENT_LIMITS.maxPendingEntries; index += 1) {
            expect(
                (await h.service.prepare(WINDOW, { token: TOKEN, path: `f${index}.txt` })).ok
            ).toBe(true)
        }
        expect(
            await h.service.prepare(WINDOW, {
                token: TOKEN,
                path: `f${ATTACHMENT_LIMITS.maxPendingEntries}.txt`
            })
        ).toMatchObject({ ok: false, error: { code: 'ATTACHMENT_LIMIT_REACHED' } })
        expect(h.service.pendingStats().count).toBe(ATTACHMENT_LIMITS.maxPendingEntries)
    })

    it('preview bị cắt theo trần byte nhưng meta vẫn là kích thước đầy đủ', async () => {
        const h = createHarness()
        const line = `${'x'.repeat(60)}\n`
        const text = line.repeat(
            Math.ceil((ATTACHMENT_LIMITS.previewMaxBytes + 4096) / line.length)
        )
        expect(new TextEncoder().encode(text).length).toBeLessThanOrEqual(
            ATTACHMENT_LIMITS.maxAttachBytesPerFile
        )
        h.files.set('long.txt', textContent(text))
        const result = await h.service.prepare(WINDOW, { token: TOKEN, path: 'long.txt' })
        expect(result.ok).toBe(true)
        if (!result.ok) return
        const preview = h.service.getPreview(WINDOW, result.data.attachment.id)
        expect(preview.ok).toBe(true)
        if (!preview.ok) return
        expect(preview.data.truncated).toBe(true)
        expect(new TextEncoder().encode(preview.data.text).length).toBeLessThanOrEqual(
            ATTACHMENT_LIMITS.previewMaxBytes
        )
        expect(result.data.attachment.sizeBytes).toBe(new TextEncoder().encode(text).length)
    })
})

describe('F10 attachment service — cách ly, token, workspace, vòng đời', () => {
    it('token sai → WORKSPACE_CHANGED; chưa chọn workspace → WORKSPACE_NOT_SELECTED', async () => {
        const h = createHarness()
        h.files.set('a.txt', textContent('a'))
        expect(
            await h.service.prepare(WINDOW, {
                token: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
                path: 'a.txt'
            })
        ).toMatchObject({
            ok: false,
            error: { code: 'WORKSPACE_CHANGED' }
        })
        h.workspace.current = null
        expect(await h.service.prepare(WINDOW, { token: TOKEN, path: 'a.txt' })).toMatchObject({
            ok: false,
            error: { code: 'WORKSPACE_NOT_SELECTED' }
        })
    })

    it('id gắn cửa sổ: cửa sổ khác không xem được, không discard được, không submit được', async () => {
        const h = createHarness()
        h.files.set('a.txt', textContent('a'))
        const prepared = await h.service.prepare(WINDOW, { token: TOKEN, path: 'a.txt' })
        expect(prepared.ok).toBe(true)
        if (!prepared.ok) return
        const id = prepared.data.attachment.id
        expect(h.service.getPreview(OTHER_WINDOW, id)).toMatchObject({
            ok: false,
            error: { code: 'ATTACHMENT_NOT_FOUND' }
        })
        expect(h.service.discard(OTHER_WINDOW, id).ok).toBe(true)
        expect(h.service.getPreview(WINDOW, id).ok).toBe(true)
        expect(h.service.resolveForSubmit(OTHER_WINDOW, [id])).toMatchObject({
            ok: false,
            error: { code: 'ATTACHMENT_NOT_FOUND' }
        })
    })

    it('discard idempotent và không còn preview được', async () => {
        const h = createHarness()
        h.files.set('a.txt', textContent('a'))
        const prepared = await h.service.prepare(WINDOW, { token: TOKEN, path: 'a.txt' })
        if (!prepared.ok) throw new Error('prepare')
        const id = prepared.data.attachment.id
        expect(h.service.discard(WINDOW, id).ok).toBe(true)
        expect(h.service.discard(WINDOW, id).ok).toBe(true)
        expect(h.service.pendingStats()).toEqual({ count: 0, bytes: 0 })
        expect(h.service.getPreview(WINDOW, id)).toMatchObject({
            ok: false,
            error: { code: 'ATTACHMENT_NOT_FOUND' }
        })
    })

    it('workspace đổi/đóng: pending cũ bị bỏ, id cũ trả WORKSPACE_CHANGED khi submit', async () => {
        const h = createHarness()
        h.files.set('a.txt', textContent('a'))
        const prepared = await h.service.prepare(WINDOW, { token: TOKEN, path: 'a.txt' })
        if (!prepared.ok) throw new Error('prepare')
        const id = prepared.data.attachment.id
        h.service.invalidateWorkspace()
        expect(h.service.pendingStats()).toEqual({ count: 0, bytes: 0 })
        expect(h.service.resolveForSubmit(WINDOW, [id])).toMatchObject({
            ok: false,
            error: { code: 'WORKSPACE_CHANGED' }
        })

        const again = await h.service.prepare(WINDOW, { token: TOKEN, path: 'a.txt' })
        if (!again.ok) throw new Error('prepare again')
        // Đổi token nền mà chưa kịp invalidate vẫn bị kiểm tra lại.
        h.workspace.current = {
            ...h.workspace.current!,
            token: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc'
        }
        expect(h.service.resolveForSubmit(WINDOW, [again.data.attachment.id])).toMatchObject({
            ok: false,
            error: { code: 'WORKSPACE_CHANGED' }
        })
    })

    it('đóng cửa sổ chỉ xóa pending của cửa sổ đó', async () => {
        const h = createHarness()
        h.files.set('a.txt', textContent('a'))
        const first = await h.service.prepare(WINDOW, { token: TOKEN, path: 'a.txt' })
        const second = await h.service.prepare(OTHER_WINDOW, { token: TOKEN, path: 'a.txt' })
        if (!first.ok || !second.ok) throw new Error('prepare')
        h.service.invalidateWindow(WINDOW)
        expect(h.service.getPreview(WINDOW, first.data.attachment.id).ok).toBe(false)
        expect(h.service.getPreview(OTHER_WINDOW, second.data.attachment.id).ok).toBe(true)
    })

    it('resolveForSubmit: count/duplicate/không tồn tại/tổng byte vượt ngân sách', async () => {
        const h = createHarness()
        h.files.set('a.txt', textContent('a'))
        const prepared = await h.service.prepare(WINDOW, { token: TOKEN, path: 'a.txt' })
        if (!prepared.ok) throw new Error('prepare')
        const id = prepared.data.attachment.id

        expect(
            h.service.resolveForSubmit(
                WINDOW,
                Array.from({ length: 9 }, () => id)
            )
        ).toMatchObject({
            ok: false,
            error: { code: 'ATTACHMENT_LIMIT_REACHED' }
        })
        expect(h.service.resolveForSubmit(WINDOW, [id, id])).toMatchObject({
            ok: false,
            error: { code: 'ATTACHMENT_DUPLICATE' }
        })
        expect(
            h.service.resolveForSubmit(WINDOW, ['00000000-0000-4000-8000-000000000099'])
        ).toMatchObject({ ok: false, error: { code: 'ATTACHMENT_NOT_FOUND' } })

        // 3 tệp ~100 KiB > tổng 256 KiB.
        const ids: string[] = []
        for (let index = 0; index < 3; index += 1) {
            const text = String(index).repeat(100 * 1024)
            h.files.set(`big${index}.txt`, textContent(text))
            const result = await h.service.prepare(WINDOW, {
                token: TOKEN,
                path: `big${index}.txt`
            })
            if (!result.ok) throw new Error(`prepare big ${index}`)
            ids.push(result.data.attachment.id)
        }
        expect(h.service.resolveForSubmit(WINDOW, ids)).toMatchObject({
            ok: false,
            error: { code: 'ATTACHMENT_LIMIT_REACHED' }
        })
    })

    it('consent: hỏi native dialog khi chưa có, từ chối không ghi, chấp nhận ghi một lần', async () => {
        const h = createHarness()
        h.confirmConsent.mockResolvedValueOnce(false)
        expect(await h.service.ensureConsent(WINDOW)).toMatchObject({
            ok: false,
            error: { code: 'CONSENT_DECLINED' }
        })
        expect(h.confirmConsent).toHaveBeenCalledTimes(1)
        expect(h.consentState.valid).toBe(false)

        h.confirmConsent.mockResolvedValueOnce(true)
        expect((await h.service.ensureConsent(WINDOW)).ok).toBe(true)
        expect(h.consentState.valid).toBe(true)
        expect(h.confirmConsent).toHaveBeenCalledTimes(2)

        expect((await h.service.ensureConsent(WINDOW)).ok).toBe(true)
        expect(h.confirmConsent).toHaveBeenCalledTimes(2)

        expect((await h.service.resetConsent()).ok).toBe(true)
        expect(h.consentState.valid).toBe(false)
        expect(h.service.getConsentStatus()).toMatchObject({ consented: false, textVersion: 1 })
    })

    it('dialog ném lỗi → fail closed CONSENT_DECLINED', async () => {
        const h = createHarness()
        h.confirmConsent.mockRejectedValueOnce(new Error('dialog crashed'))
        expect(await h.service.ensureConsent(WINDOW)).toMatchObject({
            ok: false,
            error: { code: 'CONSENT_DECLINED' }
        })
        expect(h.consentState.valid).toBe(false)
    })
})

describe('F10 attachment service — serialization, snapshot, bộ nhớ, log', () => {
    it('buildCurrentContent: nonce hiện trong header, văn bản người dùng CUỐI, nonce trùng được sinh lại', async () => {
        const h = createHarness()
        const text = 'nội dung tệp'
        h.files.set('a.txt', textContent(text))
        const prepared = await h.service.prepare(WINDOW, { token: TOKEN, path: 'a.txt' })
        if (!prepared.ok) throw new Error('prepare')
        const submission = h.service.resolveForSubmit(WINDOW, [prepared.data.attachment.id])
        if (!submission.ok) throw new Error('resolve')

        const built = h.service.buildCurrentContent(submission.data, 'câu hỏi của tôi')
        expect(built.ok).toBe(true)
        if (!built.ok) return
        expect(built.data).toContain('path="a.txt"')
        expect(built.data).toContain(text)
        expect(built.data.trimEnd().endsWith('===== END USER MESSAGE')).toBe(false)
        expect(built.data.lastIndexOf('câu hỏi của tôi')).toBeGreaterThan(
            built.data.lastIndexOf(text)
        )
    })

    it('nonce trùng nội dung → sinh nonce khác; hết lượt → fail closed', async () => {
        const collision = 'collisionnonce123'
        const fresh = 'freshnonce456789'
        const h = createHarness()
        h.files.set('a.txt', textContent(`nội dung ${collision} cuối`))
        const prepared = await h.service.prepare(WINDOW, { token: TOKEN, path: 'a.txt' })
        if (!prepared.ok) throw new Error('prepare')
        const submission = h.service.resolveForSubmit(WINDOW, [prepared.data.attachment.id])
        if (!submission.ok) throw new Error('resolve')

        // Tạo service thứ hai với createNonce theo chuỗi mong muốn bằng cách gọi trực tiếp qua deps mới.
        const created = createHarnessWithNonces([collision, fresh])
        created.files.set('a.txt', textContent(`nội dung ${collision} cuối`))
        const p2 = await created.service.prepare(WINDOW, { token: TOKEN, path: 'a.txt' })
        if (!p2.ok) throw new Error('prepare2')
        const s2 = created.service.resolveForSubmit(WINDOW, [p2.data.attachment.id])
        if (!s2.ok) throw new Error('resolve2')
        const built = created.service.buildCurrentContent(s2.data, 'hỏi')
        expect(built.ok).toBe(true)
        if (built.ok) {
            expect(built.data).toContain(`BEGIN FILE ${fresh}`)
            expect(built.data).not.toContain(`BEGIN FILE ${collision}`)
        }

        const alwaysCollide = createHarnessWithNonces(Array.from({ length: 8 }, () => collision))
        alwaysCollide.files.set('a.txt', textContent(`nội dung ${collision} cuối`))
        const p3 = await alwaysCollide.service.prepare(WINDOW, { token: TOKEN, path: 'a.txt' })
        if (!p3.ok) throw new Error('prepare3')
        const s3 = alwaysCollide.service.resolveForSubmit(WINDOW, [p3.data.attachment.id])
        if (!s3.ok) throw new Error('resolve3')
        expect(alwaysCollide.service.buildCurrentContent(s3.data, 'hỏi')).toMatchObject({
            ok: false,
            error: { code: 'UNKNOWN' }
        })
        void submission
    })

    it('consume chuyển pending → snapshot; snapshot dùng lại được; clearSession xóa', async () => {
        const h = createHarness()
        h.files.set('a.txt', textContent('nội dung bí mật nhỏ'))
        const prepared = await h.service.prepare(WINDOW, { token: TOKEN, path: 'a.txt' })
        if (!prepared.ok) throw new Error('prepare')
        const id = prepared.data.attachment.id
        const submission = h.service.resolveForSubmit(WINDOW, [id])
        if (!submission.ok) throw new Error('resolve')

        const sessionId = '22222222-2222-4222-8222-222222222222'
        const messageId = '33333333-3333-4333-8333-333333333333'
        h.service.consume(submission.data, sessionId, messageId)
        expect(h.service.pendingStats()).toEqual({ count: 0, bytes: 0 })
        expect(h.service.snapshotStats().count).toBe(1)
        const snapshot = h.service.getSnapshot(sessionId, messageId)
        expect(snapshot?.entries[0]?.text).toBe('nội dung bí mật nhỏ')
        expect(h.service.getSnapshot(sessionId, '44444444-4444-4444-8444-444444444444')).toBeNull()
        expect(h.service.resolveForSubmit(WINDOW, [id])).toMatchObject({
            ok: false,
            error: { code: 'ATTACHMENT_NOT_FOUND' }
        })
        h.service.clearSession(sessionId)
        expect(h.service.getSnapshot(sessionId, messageId)).toBeNull()
        expect(h.service.snapshotStats()).toEqual({ count: 0, bytes: 0 })
    })

    it('snapshot cache có trần số mục và tổng byte', () => {
        const h = createHarness()
        const meta = {
            id: '00000000-0000-4000-8000-000000000777',
            workspaceId: WORKSPACE_ID,
            path: 'a.txt',
            name: 'a.txt',
            language: 'plaintext',
            range: null,
            totalLines: 1,
            sentLines: 1,
            sizeBytes: 10,
            tokenEstimate: 3,
            redactions: { count: 0, types: [] as string[] },
            contentSha256: '0'.repeat(64)
        }
        const sessionId = '22222222-2222-4222-8222-222222222222'
        for (let index = 0; index < ATTACHMENT_LIMITS.maxSnapshotMessages + 5; index += 1) {
            h.service.consume(
                { entries: [{ meta: meta as never, text: 'x' }] },
                sessionId,
                `00000000-0000-4000-8000-${String(index).padStart(12, '0')}`
            )
        }
        expect(h.service.snapshotStats().count).toBe(ATTACHMENT_LIMITS.maxSnapshotMessages)

        // Byte eviction: 5 snapshot ~1 MiB mỗi cái → chỉ giữ tối đa 4 MiB.
        const largeMeta = { ...meta, sizeBytes: 1024 * 1024 }
        for (let index = 0; index < 5; index += 1) {
            h.service.consume(
                { entries: [{ meta: largeMeta as never, text: 'y'.repeat(1024 * 1024) }] },
                '55555555-5555-4555-8555-555555555555',
                `10000000-0000-4000-8000-${String(index).padStart(12, '0')}`
            )
        }
        expect(h.service.snapshotStats().bytes).toBeLessThanOrEqual(
            ATTACHMENT_LIMITS.maxSnapshotBytes
        )
    })

    it('dispose xóa sạch pending + snapshot', async () => {
        const h = createHarness()
        h.files.set('a.txt', textContent('a'))
        const prepared = await h.service.prepare(WINDOW, { token: TOKEN, path: 'a.txt' })
        if (!prepared.ok) throw new Error('prepare')
        const submission = h.service.resolveForSubmit(WINDOW, [prepared.data.attachment.id])
        if (!submission.ok) throw new Error('resolve')
        h.service.consume(
            submission.data,
            '22222222-2222-4222-8222-222222222222',
            '33333333-3333-4333-8333-333333333333'
        )
        h.service.dispose()
        expect(h.service.pendingStats()).toEqual({ count: 0, bytes: 0 })
        expect(h.service.snapshotStats()).toEqual({ count: 0, bytes: 0 })
    })

    it('log không chứa đường dẫn, tên tệp, nội dung hay secret', async () => {
        const h = createHarness({ apiKey: SENTINEL_KEY })
        const secret = GENERIC_SECRET_SAMPLE
        const path = 'private-folder/confidential-config.json'
        h.files.set(path, textContent(`{"password": "${secret}"}\n${SENTINEL_KEY}`, 'json'))
        const prepared = await h.service.prepare(WINDOW, { token: TOKEN, path })
        expect(prepared.ok).toBe(true)
        if (prepared.ok) {
            const submission = h.service.resolveForSubmit(WINDOW, [prepared.data.attachment.id])
            if (submission.ok) {
                h.service.buildCurrentContent(submission.data, 'câu hỏi bí mật')
                h.service.consume(
                    submission.data,
                    '22222222-2222-4222-8222-222222222222',
                    '33333333-3333-4333-8333-333333333333'
                )
            }
        }
        const logged = JSON.stringify(h.logger.calls)
        for (const sentinel of [
            path,
            'confidential-config.json',
            secret,
            synth('SENTINEL-', 'APPKEY'),
            'câu hỏi bí mật'
        ]) {
            expect(logged).not.toContain(sentinel)
        }
    })
})

/** Tạo harness với createNonce theo chuỗi cho trước (test nonce collision). */
function createHarnessWithNonces(nonces: string[]): Harness {
    const base = createHarness()
    let index = 0
    // Tạo lại service dùng cùng deps nhưng createNonce tuần tự.
    const deps: AttachmentServiceDeps = {
        workspace: {
            getCurrent: () => base.workspace.current,
            readFile: base.readFile as unknown as AttachmentWorkspacePort['readFile']
        },
        consent: {
            initialize: async () => undefined,
            getStatus: () => ({
                consented: true,
                consentedAt: '2026-01-02T03:04:05.000Z',
                textVersion: 1
            }),
            hasValidConsent: () => true,
            grant: async () => ok({ consentedAt: '2026-01-02T03:04:05.000Z', textVersion: 1 }),
            reset: async () => ok({})
        },
        confirmConsent: async () => true,
        credentials: { getKeyForMainUse: async () => fail('NOT_CONFIGURED', 'x') },
        logger: base.logger as unknown as AttachmentServiceDeps['logger'],
        now: () => 1_000,
        createId: (() => {
            let counter = 100
            return () => {
                counter += 1
                return `00000000-0000-4000-8000-${String(counter).padStart(12, '0')}`
            }
        })(),
        createNonce: () => nonces[Math.min(index++, nonces.length - 1)] ?? 'fallbacknonce1234'
    }
    return { ...base, service: createAttachmentService(deps) }
}
