/**
 * Dịch vụ tệp đính kèm của Main (F10).
 *
 * Trách nhiệm:
 * - `prepare`: xác thực token + đường dẫn qua F9 → kiểm tra chính sách tệp nhạy cảm → đọc qua
 *   F9 (có giới hạn) → chọn dải dòng → quét/che secret → canary API key → ngân sách → lưu
 *   snapshot văn bản ĐÃ CHE trong pending registry (chỉ RAM, gắn cửa sổ + workspace).
 * - `getPreview`: trả đúng văn bản sẽ gửi (tối đa trần preview).
 * - `discard` idempotent; dọn pending khi workspace đổi/đóng, cửa sổ đóng, thoát app.
 * - `consume`/`getSnapshot`: ảnh chụp nội dung đã gửi theo id tin nhắn người dùng để thử lại.
 *
 * BẤT BIẾN: nội dung tệp chỉ nằm trong RAM của Main; log chỉ có số lượng/kích thước/loại/mã lỗi/
 * thời gian — KHÔNG đường dẫn, tên tệp, nội dung hay vị trí phát hiện.
 */
import { createHash, randomBytes, randomUUID } from 'node:crypto'
import {
    ATTACHMENT_ERROR_MESSAGES,
    ATTACHMENT_LIMITS,
    attachmentErrorMessage
} from '../../../renderer/src/shared/constants/attachments.constants'
import { workspaceErrorMessage } from '../../../renderer/src/shared/constants/workspace.constants'
import type { AppErrorCode, Result } from '../../../renderer/src/shared/types/result'
import {
    SECRET_TYPES,
    type AttachmentConsentStatus,
    type AttachmentMeta,
    type AttachmentPreviewData,
    type AttachmentRange,
    type SecretType
} from '../../../renderer/src/shared/types/attachments'
import type { FileContent, WorkspaceInfo } from '../../../renderer/src/shared/types/workspace'
import { fail, ok } from '../../../renderer/src/shared/utils/result'
import { createLogger, type Logger } from '../logger/logger.service'
import { validateRelativePath, sanitizeDisplayName } from '../workspace/path-confinement'
import {
    estimateTokens,
    selectRangeText,
    truncateUtf8,
    utf8ByteLength,
    validateAttachmentRange
} from './attachment.budget'
import {
    buildAttachmentBlock,
    isAttachmentNonceCollision,
    isHeaderSafePath
} from './attachment.serializer'
import type { ConsentService } from './consent.service'
import { redactAppApiKey, redactSecrets, scanForSecrets } from './secret.scanner'
import { evaluateAttachmentPath } from './sensitive-path.policy'

/** Cổng workspace mà service cần (F9). */
export interface AttachmentWorkspacePort {
    /** Workspace hiện tại (hoặc null). */
    getCurrent(): WorkspaceInfo | null
    /**
     * Đọc file qua F9 với trần đọc đủ lớn cho tệp đính kèm
     * (`maxFullViewBytes`/`maxPreviewBytes` = `ATTACHMENT_LIMITS.maxSourceReadBytes`).
     */
    readFile(token: string, relativePath: string): Promise<Result<FileContent>>
}

/** Một tệp đã chuẩn bị kèm văn bản ĐÃ CHE (chỉ Main giữ). */
export interface PreparedAttachment {
    meta: AttachmentMeta
    text: string
}

/** Tập tệp đính kèm của một lần gửi (đã xác thực với pending registry). */
export interface AttachmentSubmission {
    entries: PreparedAttachment[]
}

/** Cổng mà orchestrator chat (F6) dùng để tích hợp F10. */
export interface ChatAttachmentsPort {
    /** Xác thực danh sách id với cửa sổ + workspace hiện tại; trả snapshot đã che. */
    resolveForSubmit(
        windowId: number,
        attachmentIds: readonly string[]
    ): Result<AttachmentSubmission>
    /** Hỏi đồng ý (native dialog ở Main nếu chưa có bản ghi hợp lệ) và ghi nhận nếu chấp nhận. */
    ensureConsent(windowId: number): Promise<Result<Record<string, never>>>
    /** Có bản ghi đồng ý hợp lệ với văn bản công bố hiện tại không. */
    hasConsent(): boolean
    /** Dựng nội dung message hiện tại (preamble + tệp + văn bản người dùng CUỐI). */
    buildCurrentContent(submission: AttachmentSubmission, userText: string): Result<string>
    /** Chuyển pending → sent-snapshot cache sau khi đã lưu tin nhắn người dùng. */
    consume(submission: AttachmentSubmission, sessionId: string, userMessageId: string): void
    /** Lấy snapshot đã gửi để thử lại (null nếu bị evict/restart/chưa từng gửi). */
    getSnapshot(sessionId: string, userMessageId: string): AttachmentSubmission | null
    /** Xóa snapshot của một session (khi xóa session). */
    clearSession(sessionId: string): void
}

/** Phụ thuộc của attachment service (inject được toàn bộ). */
export interface AttachmentServiceDeps {
    workspace: AttachmentWorkspacePort
    consent: ConsentService
    /** Xác nhận đồng ý bằng hộp thoại native Main (inject để test). */
    confirmConsent: (windowId: number) => Promise<boolean>
    /** Getter API key chỉ dành cho Main (canary); có thể vắng. */
    credentials?: { getKeyForMainUse(): Promise<Result<string>> }
    logger?: Logger
    now?: () => number
    createId?: () => string
    createNonce?: () => string
}

/** Hợp đồng service tệp đính kèm (Main). */
export interface AttachmentService extends ChatAttachmentsPort {
    prepare(
        windowId: number,
        request: { token: string; path: string; range?: AttachmentRange }
    ): Promise<Result<{ attachment: AttachmentMeta }>>
    getPreview(windowId: number, id: string): Result<AttachmentPreviewData>
    discard(windowId: number, id: string): Result<Record<string, never>>
    getConsentStatus(): AttachmentConsentStatus
    resetConsent(): Promise<Result<Record<string, never>>>
    /** Xóa mọi pending khi workspace đổi/đóng (id cũ → WORKSPACE_CHANGED). */
    invalidateWorkspace(): void
    /** Xóa pending của riêng một cửa sổ khi cửa sổ đóng. */
    invalidateWindow(windowId: number): void
    /** Xóa toàn bộ pending + snapshot (thoát app). */
    dispose(): void
    /** Chẩn đoán/test rò rỉ bộ nhớ. */
    pendingStats(): { count: number; bytes: number }
    snapshotStats(): { count: number; bytes: number }
}

/** Một mục đang chờ gửi (chỉ RAM). */
interface PendingEntry extends PreparedAttachment {
    windowId: number
    workspaceId: string
    workspaceToken: string
    createdAt: number
}

/** Một mục snapshot đã gửi (chỉ RAM, để thử lại). */
interface SnapshotEntry {
    sessionId: string
    userMessageId: string
    submission: AttachmentSubmission
    bytes: number
}

/** Tạo lỗi an toàn theo mã (ưu tiên câu chữ workspace cho mã F9). */
function failure<T = never>(code: AppErrorCode): Result<T> {
    const message =
        code in ATTACHMENT_ERROR_MESSAGES
            ? attachmentErrorMessage(code)
            : workspaceErrorMessage(code)
    return fail(code, message)
}

/** Cùng một dải dòng? */
function sameRange(left: AttachmentRange, right: AttachmentRange | undefined): boolean {
    if (right === undefined) return left === null
    if (left === null || right === null) return left === right
    return left.startLine === right.startLine && left.endLine === right.endLine
}

/**
 * createAttachmentService
 *
 * Chức năng chính: tạo service tệp đính kèm với pending registry + snapshot cache trong RAM.
 */
export function createAttachmentService(deps: AttachmentServiceDeps): AttachmentService {
    const logger = deps.logger ?? createLogger()
    const now = deps.now ?? Date.now
    const createId = deps.createId ?? randomUUID
    const createNonce = deps.createNonce ?? (() => randomBytes(12).toString('hex'))
    const { workspace, consent } = deps

    const pending = new Map<string, PendingEntry>()
    let pendingBytes = 0

    const snapshots = new Map<string, SnapshotEntry>()
    let snapshotBytes = 0

    /** Id đã bị dọn do workspace đổi/đóng → báo WORKSPACE_CHANGED thay vì NOT_FOUND. */
    const staleIds = new Set<string>()
    const MAX_STALE_IDS = ATTACHMENT_LIMITS.maxPendingEntries * 4

    function rememberStale(id: string): void {
        staleIds.add(id)
        while (staleIds.size > MAX_STALE_IDS) {
            const oldest = staleIds.values().next().value
            if (oldest === undefined) break
            staleIds.delete(oldest)
        }
    }

    function removePending(id: string): void {
        const entry = pending.get(id)
        if (!entry) return
        pending.delete(id)
        pendingBytes = Math.max(0, pendingBytes - entry.meta.sizeBytes)
    }

    function snapshotKey(sessionId: string, messageId: string): string {
        return `${sessionId}:${messageId}`
    }

    function evictSnapshots(): void {
        while (
            snapshots.size > ATTACHMENT_LIMITS.maxSnapshotMessages ||
            snapshotBytes > ATTACHMENT_LIMITS.maxSnapshotBytes
        ) {
            const oldestKey = snapshots.keys().next().value
            if (oldestKey === undefined) break
            const oldest = snapshots.get(oldestKey)
            snapshots.delete(oldestKey)
            if (oldest) snapshotBytes = Math.max(0, snapshotBytes - oldest.bytes)
        }
    }

    function currentTokenFailure(current: WorkspaceInfo | null): Result<never> {
        if (!current) return failure('WORKSPACE_NOT_SELECTED')
        return failure('WORKSPACE_CHANGED')
    }

    const service: AttachmentService = {
        async prepare(windowId, request) {
            const startedAt = now()
            const current = workspace.getCurrent()
            if (!current) return failure('WORKSPACE_NOT_SELECTED')
            if (current.token !== request.token) return failure('WORKSPACE_CHANGED')

            const pathCheck = validateRelativePath(request.path)
            if (!pathCheck.ok) return pathCheck
            const segments = pathCheck.data.segments
            if (!isHeaderSafePath(request.path)) return failure('PATH_DENIED')

            // Chính sách tệp nhạy cảm chạy TRƯỚC khi đọc để không chạm nội dung bị chặn.
            const policy = evaluateAttachmentPath(request.path)
            if (policy.blocked) {
                logger.warn('attachments', 'prepare_blocked', {
                    category: policy.category ?? 'unknown'
                })
                return failure('ATTACHMENT_BLOCKED_SENSITIVE')
            }

            let content: FileContent
            try {
                const read = await workspace.readFile(request.token, request.path)
                if (!read.ok) return read
                content = read.data
            } catch {
                return failure('READ_FAILED')
            }

            // Workspace đổi trong lúc đọc.
            const afterRead = workspace.getCurrent()
            if (!afterRead || afterRead.token !== current.token || afterRead.id !== current.id) {
                return failure('WORKSPACE_CHANGED')
            }

            if (content.kind === 'binary') return failure('ATTACHMENT_BINARY')
            if (content.kind === 'unsupported-encoding') {
                return failure('ATTACHMENT_UNSUPPORTED_ENCODING')
            }
            if (content.truncated || content.sizeBytes > ATTACHMENT_LIMITS.maxSourceReadBytes) {
                logger.info('attachments', 'prepare_source_too_large', {
                    bytes: content.sizeBytes
                })
                return failure('ATTACHMENT_TOO_LARGE')
            }

            const totalLines = content.lineCount
            const rangeCheck = validateAttachmentRange(request.range ?? null, totalLines)
            if (!rangeCheck.ok) return failure('ATTACHMENT_RANGE_INVALID')
            const range = rangeCheck.range
            const sentLines = range ? range.endLine - range.startLine + 1 : totalLines
            if (range && sentLines > ATTACHMENT_LIMITS.maxRangeLines) {
                return failure('ATTACHMENT_TOO_LARGE')
            }

            const rawText = selectRangeText(content.text, range)
            if (utf8ByteLength(rawText) > ATTACHMENT_LIMITS.maxRawAttachBytesPerFile) {
                return failure('ATTACHMENT_TOO_LARGE')
            }

            // Quét/che secret (heuristic, fail closed khi hết ngân sách hoặc gặp PEM private key).
            const scan = scanForSecrets(rawText, { now })
            if (scan.timedOut) {
                logger.warn('attachments', 'scan_budget_exhausted')
                return failure('ATTACHMENT_TOO_LARGE')
            }
            if (scan.blockedByPrivateKey) {
                logger.warn('attachments', 'prepare_blocked', { category: 'pem-private-key' })
                return failure('ATTACHMENT_BLOCKED_SENSITIVE')
            }

            const redacted = redactSecrets(rawText, scan.findings)
            let finalText = redacted.text
            let redactionCount = redacted.redactions.count
            const typesSeen = new Set<SecretType>(redacted.redactions.types)

            // Lớp phòng thủ cuối: canary đúng chuỗi API key đang lưu (không log/cache key).
            let apiKey: string | null = null
            if (deps.credentials) {
                try {
                    const keyResult = await deps.credentials.getKeyForMainUse()
                    if (keyResult.ok) apiKey = keyResult.data
                } catch {
                    apiKey = null
                }
            }
            if (apiKey) {
                const canary = redactAppApiKey(finalText, apiKey)
                if (canary.count > 0) {
                    finalText = canary.text
                    redactionCount += canary.count
                    typesSeen.add('APP_API_KEY')
                }
            }

            const types = SECRET_TYPES.filter((type) => typesSeen.has(type))
            const sizeBytes = utf8ByteLength(finalText)
            if (sizeBytes > ATTACHMENT_LIMITS.maxAttachBytesPerFile) {
                logger.info('attachments', 'prepare_too_large', { bytes: sizeBytes })
                return failure('ATTACHMENT_TOO_LARGE')
            }

            // Giới hạn pending registry (không silently evict).
            const duplicate = Array.from(pending.values()).some(
                (entry) =>
                    entry.windowId === windowId &&
                    entry.workspaceId === current.id &&
                    entry.meta.path === request.path &&
                    sameRange(entry.meta.range, request.range)
            )
            if (duplicate) return failure('ATTACHMENT_DUPLICATE')
            if (
                pending.size >= ATTACHMENT_LIMITS.maxPendingEntries ||
                pendingBytes + sizeBytes > ATTACHMENT_LIMITS.maxPendingBytes
            ) {
                return failure('ATTACHMENT_LIMIT_REACHED')
            }

            const fileName = segments[segments.length - 1] ?? ''
            const name = sanitizeDisplayName(fileName, 200) || 'tệp'
            const contentSha256 = createHash('sha256').update(finalText, 'utf8').digest('hex')
            const meta: AttachmentMeta = {
                id: createId(),
                workspaceId: current.id,
                path: request.path,
                name,
                language: content.language,
                range,
                totalLines,
                sentLines,
                sizeBytes,
                tokenEstimate: estimateTokens(finalText),
                redactions: { count: redactionCount, types },
                contentSha256
            }

            pending.set(meta.id, {
                meta,
                text: finalText,
                windowId,
                workspaceId: current.id,
                workspaceToken: current.token,
                createdAt: now()
            })
            pendingBytes += sizeBytes
            staleIds.delete(meta.id)

            logger.info('attachments', 'prepared', {
                bytes: sizeBytes,
                sentLines,
                redactions: redactionCount,
                redactionTypes: types.length,
                durationMs: now() - startedAt
            })
            return ok({ attachment: meta })
        },

        getPreview(windowId, id) {
            const entry = pending.get(id)
            if (!entry || entry.windowId !== windowId) return failure('ATTACHMENT_NOT_FOUND')
            const current = workspace.getCurrent()
            if (!current || current.token !== entry.workspaceToken) {
                return currentTokenFailure(current)
            }
            const preview = truncateUtf8(entry.text, ATTACHMENT_LIMITS.previewMaxBytes)
            return ok({ text: preview.text, meta: entry.meta, truncated: preview.truncated })
        },

        discard(windowId, id) {
            const entry = pending.get(id)
            if (entry && entry.windowId === windowId) removePending(id)
            return ok({})
        },

        getConsentStatus() {
            return consent.getStatus()
        },

        async resetConsent() {
            const result = await consent.reset()
            if (!result.ok) return failure(result.error.code)
            logger.info('attachments', 'consent_reset')
            return ok({})
        },

        async ensureConsent(windowId) {
            if (consent.hasValidConsent()) return ok({})
            let accepted: boolean
            try {
                accepted = await deps.confirmConsent(windowId)
            } catch {
                accepted = false
            }
            if (!accepted) {
                logger.info('attachments', 'consent_declined')
                return failure('CONSENT_DECLINED')
            }
            const granted = await consent.grant()
            if (!granted.ok) return failure(granted.error.code)
            logger.info('attachments', 'consent_granted')
            return ok({})
        },

        hasConsent() {
            return consent.hasValidConsent()
        },

        resolveForSubmit(windowId, attachmentIds) {
            if (attachmentIds.length > ATTACHMENT_LIMITS.maxAttachmentsPerMessage) {
                return failure('ATTACHMENT_LIMIT_REACHED')
            }
            if (new Set(attachmentIds).size !== attachmentIds.length) {
                return failure('ATTACHMENT_DUPLICATE')
            }

            const current = workspace.getCurrent()
            if (!current) return failure('WORKSPACE_CHANGED')

            const entries: PreparedAttachment[] = []
            let totalBytes = 0

            for (const id of attachmentIds) {
                const entry = pending.get(id)
                if (!entry) {
                    if (staleIds.has(id)) return failure('WORKSPACE_CHANGED')
                    return failure('ATTACHMENT_NOT_FOUND')
                }
                if (entry.windowId !== windowId) return failure('ATTACHMENT_NOT_FOUND')
                if (entry.workspaceId !== current.id || entry.workspaceToken !== current.token) {
                    return failure('WORKSPACE_CHANGED')
                }
                totalBytes += entry.meta.sizeBytes
                if (totalBytes > ATTACHMENT_LIMITS.maxAttachBytesTotal) {
                    return failure('ATTACHMENT_LIMIT_REACHED')
                }
                entries.push({ meta: entry.meta, text: entry.text })
            }

            return ok({ entries })
        },

        buildCurrentContent(submission, userText) {
            for (let attempt = 0; attempt < 8; attempt += 1) {
                const nonce = createNonce()
                if (isAttachmentNonceCollision(submission.entries, userText, nonce)) continue
                try {
                    const content = buildAttachmentBlock(submission.entries, userText, nonce)
                    return ok(content)
                } catch {
                    // Nonce không hợp lệ/trùng: thử lại nonce mới; hết lượt → fail closed.
                }
            }
            return failure('UNKNOWN')
        },

        consume(submission, sessionId, userMessageId) {
            const key = snapshotKey(sessionId, userMessageId)
            const bytes = submission.entries.reduce(
                (total, entry) => total + entry.meta.sizeBytes,
                0
            )
            const previous = snapshots.get(key)
            if (previous) {
                snapshots.delete(key)
                snapshotBytes = Math.max(0, snapshotBytes - previous.bytes)
            }
            snapshots.set(key, {
                sessionId,
                userMessageId,
                submission,
                bytes
            })
            snapshotBytes += bytes
            for (const entry of submission.entries) removePending(entry.meta.id)
            evictSnapshots()
        },

        getSnapshot(sessionId, userMessageId) {
            return snapshots.get(snapshotKey(sessionId, userMessageId))?.submission ?? null
        },

        clearSession(sessionId) {
            for (const [key, entry] of snapshots) {
                if (entry.sessionId !== sessionId) continue
                snapshots.delete(key)
                snapshotBytes = Math.max(0, snapshotBytes - entry.bytes)
            }
        },

        invalidateWorkspace() {
            for (const id of pending.keys()) rememberStale(id)
            pending.clear()
            pendingBytes = 0
        },

        invalidateWindow(windowId) {
            for (const [id, entry] of Array.from(pending.entries())) {
                if (entry.windowId !== windowId) continue
                rememberStale(id)
                removePending(id)
            }
        },

        dispose() {
            pending.clear()
            pendingBytes = 0
            snapshots.clear()
            snapshotBytes = 0
            staleIds.clear()
        },

        pendingStats() {
            return { count: pending.size, bytes: pendingBytes }
        },

        snapshotStats() {
            return { count: snapshots.size, bytes: snapshotBytes }
        }
    }

    return service
}
