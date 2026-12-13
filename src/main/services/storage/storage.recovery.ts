import { randomUUID } from 'node:crypto'
import type { ZodType } from 'zod'
import { STORAGE_LIMITS } from '../../../renderer/src/shared/constants/storage.constants'
import {
    createDefaultPreferences,
    PREFERENCES_SCHEMA_VERSION,
    storedPreferencesSchema,
    type PreferencesData,
    type StoredPreferences
} from '../../../renderer/src/shared/validators/preferences.schema'
import {
    SESSION_INDEX_SCHEMA_VERSION,
    SESSION_SCHEMA_VERSION,
    sessionIndexSchema,
    storedSessionSchema,
    type SessionIndexEntry,
    type StoredSession,
    type StoredSessionIndex
} from '../../../renderer/src/shared/validators/session.schema'
import type { Logger } from '../logger/logger.service'
import type { JsonFileStore } from './json.file-store'
import {
    PREFERENCES_FILE_KEY,
    QUARANTINE_DIR_KEY,
    SESSION_INDEX_FILE_KEY,
    SESSIONS_DIR_KEY
} from './storage.constants'
import {
    PREFERENCES_MIGRATIONS,
    SESSION_INDEX_MIGRATIONS,
    SESSION_MIGRATIONS,
    migrateToVersion,
    type MigrationStep
} from './storage.migrations'
import { isSessionFileName, sessionFileKey, sessionIdFromFileName } from './storage.paths'
import type { StorageStatusTracker } from './storage.status'

/**
 * Phục hồi dữ liệu đã lưu khi khởi động.
 *
 * Nguyên tắc bao trùm: **không bao giờ xóa và không bao giờ ghi đè dữ liệu không đọc được**.
 * File hỏng được CHUYỂN vào `quarantine/` (đổi tên, giữ nguyên nội dung), file của phiên bản mới
 * hơn bị khóa ghi, và app luôn khởi động được với một trạng thái xác định.
 *
 * Thứ tự khởi động:
 * 1. Đọc preferences (hỏng → mặc định + `PREFERENCES_RESET`).
 * 2. Đọc index; thiếu/hỏng → sẽ dựng lại từ các file session.
 * 3. Quét `sessions/*.json`: validate từng file, chuyển tin nhắn `streaming` thành `interrupted`,
 *    nhận (adopt) file mồ côi, bỏ entry không còn file.
 * 4. Ghi lại index nếu có thay đổi; dọn `quarantine/` theo hạn mức.
 */

/** Kết quả đọc một file đã lưu. */
export type LoadOutcome<T> =
    | { status: 'missing' }
    | { status: 'ok'; value: T; bytes: number; migrated: boolean }
    | { status: 'invalid'; reason: string }
    | { status: 'newer'; version: number }

/** Phụ thuộc dùng chung của tầng lưu trữ; mọi thứ biến thiên đều inject được. */
export interface StorageRuntimeContext {
    /** Kho file JSON. */
    store: JsonFileStore
    /** Tracker trạng thái/thông báo. */
    status: StorageStatusTracker
    /** Logger (chỉ mã/kích thước, xem `logger.service.ts`). */
    logger: Logger
    /** Đồng hồ (ms). */
    now: () => number
    /** Sinh id ngẫu nhiên. */
    createId: () => string
}

/** Tùy chọn tạo context. */
export interface StorageRuntimeContextOptions {
    store: JsonFileStore
    status: StorageStatusTracker
    logger: Logger
    now?: () => number
    createId?: () => string
}

/** Kết quả khởi động tầng lưu trữ. */
export interface StorageStartupResult {
    /** Danh sách session theo thứ tự đã lưu trong index (đã phục hồi). */
    sessions: SessionIndexEntry[]
    /** Preferences đã đọc hoặc giá trị mặc định an toàn. */
    preferences: PreferencesData
    /** `true` khi index phải dựng lại từ các file session. */
    indexRebuilt: boolean
}

/** Mô tả một file cần đọc có validate + migrate. */
export interface StoredFileSpec<T> {
    /** Khóa tương đối trong thư mục dữ liệu. */
    key: string
    /** Nhãn ngắn dùng khi đặt tên file trong `quarantine/` (không chứa dữ liệu người dùng). */
    label: string
    /** Schema của version hiện tại. */
    schema: ZodType<T>
    /** Chuỗi bước migrate. */
    migrations: readonly MigrationStep[]
    /** Version hiện tại. */
    targetVersion: number
    /** Trần kích thước đọc. */
    maxBytes: number
}

/** Tạo context từ các phụ thuộc bắt buộc và tùy chọn. */
export function createStorageRuntimeContext(
    options: StorageRuntimeContextOptions
): StorageRuntimeContext {
    return {
        store: options.store,
        status: options.status,
        logger: options.logger,
        now: options.now ?? Date.now,
        createId: options.createId ?? randomUUID
    }
}

/** Nhãn an toàn cho file trong quarantine: chỉ chữ/số/gạch, không bao giờ từ dữ liệu người dùng. */
function sanitizeLabel(label: string): string {
    return /^[a-z0-9.-]+$/i.test(label) ? label : 'file'
}

/** Khóa của một file quarantine mới (timestamp + hậu tố ngẫu nhiên để không trùng). */
function nextQuarantineKey(context: StorageRuntimeContext, label: string): string {
    const stamp = new Date(context.now()).toISOString().replace(/[:.]/g, '-')
    const suffix =
        context
            .createId()
            .replace(/[^a-z0-9]/gi, '')
            .slice(0, 8) || '00000000'
    return `${QUARANTINE_DIR_KEY}/${sanitizeLabel(label)}.${stamp}.${suffix}.json`
}

/**
 * pruneQuarantine
 *
 * Chức năng chính: dọn `quarantine/` theo hạn mức (số file và số ngày), xóa file cũ nhất trước.
 *
 * File vừa được cách ly trong lần chạy này luôn được bảo vệ (`protectedKey`), nên một lần
 * recovery không bao giờ xóa luôn thứ nó vừa cứu.
 *
 * @param context Phụ thuộc tầng lưu trữ.
 * @param protectedKey Khóa cần giữ lại trong lần dọn này.
 * @returns Số file đã xóa.
 */
export async function pruneQuarantine(
    context: StorageRuntimeContext,
    protectedKey?: string
): Promise<number> {
    const names = await context.store.listFileNames(QUARANTINE_DIR_KEY)
    const cutoff = context.now() - STORAGE_LIMITS.maxQuarantineAgeDays * 24 * 60 * 60 * 1_000

    const entries: Array<{ key: string; mtimeMs: number }> = []
    for (const name of names) {
        const key = `${QUARANTINE_DIR_KEY}/${name}`
        const info = await context.store.statFile(key)
        if (info) entries.push({ key, mtimeMs: info.mtimeMs })
    }

    entries.sort((left, right) => left.mtimeMs - right.mtimeMs)

    let remaining = entries.length
    let removed = 0

    for (const entry of entries) {
        const tooOld = entry.mtimeMs < cutoff
        const overCount = remaining > STORAGE_LIMITS.maxQuarantineFiles
        if (!tooOld && !overCount) continue
        if (entry.key === protectedKey) continue

        await context.store.removeFile(entry.key)
        remaining -= 1
        removed += 1
    }

    if (removed > 0) context.logger.info('storage', 'quarantine_pruned', { count: removed })
    return removed
}

/**
 * quarantineFile
 *
 * Chức năng chính: chuyển một file hỏng vào `quarantine/` với tên có timestamp (không xóa).
 *
 * @param context Phụ thuộc tầng lưu trữ.
 * @param key Khóa của file cần cách ly.
 * @param label Nhãn ngắn (`preferences`, `index`, `session-<uuid>`...).
 * @returns `true` khi đã chuyển được file.
 */
export async function quarantineFile(
    context: StorageRuntimeContext,
    key: string,
    label: string
): Promise<boolean> {
    const targetKey = nextQuarantineKey(context, label)
    const moved = await context.store.moveFile(key, targetKey)

    if (!moved) {
        context.logger.warn('storage', 'quarantine_failed', { kind: sanitizeLabel(label) })
        return false
    }

    context.status.addNotice('DATA_QUARANTINED')
    context.logger.warn('storage', 'file_quarantined', { kind: sanitizeLabel(label) })
    await pruneQuarantine(context, targetKey)
    return true
}

/**
 * loadStoredFile
 *
 * Chức năng chính: đọc một file JSON đã lưu, chạy chuỗi migrate (nếu cần), rồi validate bằng schema
 * hiện tại. File hỏng được cách ly; file của version mới hơn chỉ bị đánh dấu chỉ đọc.
 *
 * Khác biệt quan trọng: lỗi MIGRATE (một bước ném lỗi, không có đường migrate, sao lưu/ghi bản mới
 * thất bại) KHÔNG cách ly file — file gốc vẫn là dữ liệu hợp lệ của version cũ, chỉ app hiện tại
 * chưa đọc được, nên nó được giữ nguyên tại chỗ để không mất dữ liệu.
 *
 * @param context Phụ thuộc tầng lưu trữ.
 * @param spec Khóa, schema, chuỗi migrate và trần kích thước của file.
 * @returns Kết quả đọc đã chuẩn hóa.
 */
export async function loadStoredFile<T>(
    context: StorageRuntimeContext,
    spec: StoredFileSpec<T>
): Promise<LoadOutcome<T>> {
    const read = await context.store.readJson(spec.key, spec.maxBytes)

    if (read.status === 'missing') return { status: 'missing' }

    if (read.status === 'failed') {
        context.logger.warn('storage', 'read_failed', { kind: spec.label, reason: read.reason })
        await quarantineFile(context, spec.key, spec.label)
        return { status: 'invalid', reason: read.reason }
    }

    const migration = migrateToVersion(read.value, spec.targetVersion, spec.migrations)

    if (migration.status === 'newer') {
        // KHÔNG migrate, KHÔNG ghi đè, KHÔNG cách ly: đây là dữ liệu của bản mới hơn.
        context.status.markReadOnly(spec.key)
        context.logger.warn('storage', 'newer_version_read_only', {
            kind: spec.label,
            version: migration.version
        })
        return { status: 'newer', version: migration.version }
    }

    if (migration.status === 'invalid') {
        context.logger.warn('storage', 'migration_invalid', {
            kind: spec.label,
            reason: migration.reason
        })

        // Thiếu `schemaVersion` là dấu hiệu file hỏng/không phải của app → cách ly.
        // Lỗi migrate thì KHÔNG cách ly: giữ nguyên file gốc để không mất dữ liệu của version cũ.
        if (migration.reason === 'MISSING_VERSION') {
            await quarantineFile(context, spec.key, spec.label)
        }

        return { status: 'invalid', reason: migration.reason }
    }

    const migratedValue = migration.value

    if (migration.status === 'migrated') {
        // Sao lưu NGUYÊN TRẠNG trước khi ghi bản đã migrate; nếu sao lưu lỗi thì không đụng file gốc.
        const backupKey = nextQuarantineKey(
            context,
            `${spec.label}.v${migration.fromVersion}.backup`
        )
        const backedUp = await context.store.copyFile(spec.key, backupKey)

        if (!backedUp) {
            context.logger.error('storage', 'migration_backup_failed', { kind: spec.label })
            return { status: 'invalid', reason: 'BACKUP_FAILED' }
        }

        const written = await context.store.writeJson(spec.key, migratedValue, spec.maxBytes)
        if (!written.ok) {
            context.logger.error('storage', 'migration_write_failed', {
                kind: spec.label,
                reason: written.reason
            })
            return { status: 'invalid', reason: 'MIGRATION_WRITE_FAILED' }
        }

        context.status.addNotice('DATA_RECOVERED')
        context.logger.info('storage', 'migrated', {
            kind: spec.label,
            version: migration.fromVersion
        })
    }

    const parsed = spec.schema.safeParse(migratedValue)
    if (!parsed.success) {
        context.logger.warn('storage', 'schema_invalid', { kind: spec.label })
        await quarantineFile(context, spec.key, spec.label)
        return { status: 'invalid', reason: 'SCHEMA_INVALID' }
    }

    return {
        status: 'ok',
        value: parsed.data,
        bytes: read.bytes,
        migrated: migration.status === 'migrated'
    }
}

/**
 * loadStoredPreferences
 *
 * Chức năng chính: đọc `preferences.json`, migrate/validate, và trả về preferences an toàn.
 *
 * @param context Phụ thuộc tầng lưu trữ.
 * @returns Preferences hiện tại hoặc giá trị mặc định (khi thiếu/hỏng/mới hơn).
 */
export async function loadStoredPreferences(
    context: StorageRuntimeContext
): Promise<LoadOutcome<PreferencesData>> {
    const outcome = await loadStoredFile<StoredPreferences>(context, {
        key: PREFERENCES_FILE_KEY,
        label: 'preferences',
        schema: storedPreferencesSchema,
        migrations: PREFERENCES_MIGRATIONS,
        targetVersion: PREFERENCES_SCHEMA_VERSION,
        maxBytes: STORAGE_LIMITS.maxPreferencesFileBytes
    })

    if (outcome.status !== 'ok') return outcome

    const { generationSettings, theme } = outcome.value
    return {
        status: 'ok',
        value: { generationSettings, theme },
        bytes: outcome.bytes,
        migrated: outcome.migrated
    }
}

/**
 * normalizeInterruptedMessages
 *
 * Chức năng chính: chuyển mọi tin nhắn `streaming` thành `interrupted`.
 *
 * Không thể có stream nào đang chạy ở thời điểm khởi động, nên đây là dữ liệu dở dang. Nội dung đã
 * lưu được giữ nguyên và `updatedAt` KHÔNG đổi (việc này không phải thao tác của người dùng).
 *
 * @param session Session đọc từ đĩa.
 * @returns Session mới nếu có thay đổi, chính object cũ nếu không.
 */
export function normalizeInterruptedMessages(session: StoredSession): StoredSession {
    let changed = false

    const messages = session.messages.map((message) => {
        if (message.status !== 'streaming') return message
        changed = true
        return { ...message, status: 'interrupted' as const }
    })

    return changed ? { ...session, messages } : session
}

/** Tùy chọn đọc một file session. */
export interface SessionLoadOptions {
    /** Chuyển `streaming` → `interrupted` và ghi lại (dùng lúc khởi động). */
    normalizeInterrupted?: boolean
}

/**
 * loadStoredSession
 *
 * Chức năng chính: đọc + validate một file session theo id, cách ly file hỏng, khóa ghi nếu file
 * thuộc phiên bản mới hơn.
 *
 * @param context Phụ thuộc tầng lưu trữ.
 * @param id Id session (đã là UUID).
 * @param options Chuẩn hóa tin nhắn dở dang hay không.
 * @returns Session kèm kích thước file (để ước lượng trần ghi) hoặc lý do không đọc được.
 */
export async function loadStoredSession(
    context: StorageRuntimeContext,
    id: string,
    options: SessionLoadOptions = {}
): Promise<LoadOutcome<{ session: StoredSession; bytes: number }>> {
    const key = sessionFileKey(id)
    const outcome = await loadStoredFile<StoredSession>(context, {
        key,
        label: `session-${id}`,
        schema: storedSessionSchema,
        migrations: SESSION_MIGRATIONS,
        targetVersion: SESSION_SCHEMA_VERSION,
        maxBytes: STORAGE_LIMITS.maxFileBytes
    })

    if (outcome.status !== 'ok') return outcome

    if (outcome.value.id !== id) {
        // Tên file và `id` bên trong phải khớp; lệch nghĩa là file bị đổi tên/sao chép sai.
        context.logger.warn('storage', 'session_id_mismatch', { kind: 'session' })
        await quarantineFile(context, key, `session-${id}`)
        return { status: 'invalid', reason: 'ID_MISMATCH' }
    }

    let session = outcome.value

    if (options.normalizeInterrupted) {
        const normalized = normalizeInterruptedMessages(session)
        if (normalized !== session) {
            const written = await context.store.writeJson(
                key,
                normalized,
                STORAGE_LIMITS.maxFileBytes
            )
            if (!written.ok) {
                context.logger.warn('storage', 'session_normalize_write_failed', {
                    reason: written.reason
                })
            }
            session = normalized
        }
    }

    return {
        status: 'ok',
        value: { session, bytes: outcome.bytes },
        bytes: outcome.bytes,
        migrated: outcome.migrated
    }
}

/** Chỉ giữ các field cần cho index, suy ra từ chính file session (nguồn sự thật). */
function toIndexEntry(session: StoredSession): SessionIndexEntry {
    return {
        id: session.id,
        title: session.title,
        createdAt: session.createdAt,
        updatedAt: session.updatedAt,
        messageCount: session.messages.length
    }
}

/** So sánh hai entry để biết index có cần ghi lại hay không. */
function entriesEqual(left: SessionIndexEntry, right: SessionIndexEntry): boolean {
    return (
        left.id === right.id &&
        left.title === right.title &&
        left.createdAt === right.createdAt &&
        left.updatedAt === right.updatedAt &&
        left.messageCount === right.messageCount
    )
}

/** Ghi index xuống đĩa; trả `false` khi thất bại (đã được hook sức khỏe ghi báo). */
async function persistIndex(
    context: StorageRuntimeContext,
    entries: SessionIndexEntry[]
): Promise<boolean> {
    const written = await context.store.writeJson(
        SESSION_INDEX_FILE_KEY,
        { schemaVersion: SESSION_INDEX_SCHEMA_VERSION, sessions: entries },
        STORAGE_LIMITS.maxIndexFileBytes
    )

    if (!written.ok) {
        context.logger.error('storage', 'index_write_failed', { reason: written.reason })
        return false
    }

    return true
}

/**
 * runStorageStartup
 *
 * Chức năng chính: một lượt phục hồi đầy đủ khi khởi động (preferences, index, session, quarantine).
 *
 * Hàm luôn hoàn tất: mọi lỗi đọc/ghi được quy về trạng thái an toàn (mặc định/entry bị bỏ) thay vì
 * ném ra ngoài.
 *
 * @param context Phụ thuộc tầng lưu trữ.
 * @returns Danh sách session, preferences và cờ index đã dựng lại.
 */
export async function runStorageStartup(
    context: StorageRuntimeContext
): Promise<StorageStartupResult> {
    await context.store.cleanupStaleTempFiles()
    await context.store.ensureDir(SESSIONS_DIR_KEY)
    await context.store.ensureDir(QUARANTINE_DIR_KEY)

    const preferencesOutcome = await loadStoredPreferences(context)
    let preferences: PreferencesData

    if (preferencesOutcome.status === 'ok') {
        preferences = preferencesOutcome.value
    } else {
        preferences = createDefaultPreferences()
        // `missing` là lần chạy đầu tiên nên không coi là "reset"; chỉ báo khi file có mà hỏng.
        if (preferencesOutcome.status === 'invalid') {
            context.status.addNotice('PREFERENCES_RESET')
        }
    }

    const indexOutcome = await loadStoredFile<StoredSessionIndex>(context, {
        key: SESSION_INDEX_FILE_KEY,
        label: 'index',
        schema: sessionIndexSchema,
        migrations: SESSION_INDEX_MIGRATIONS,
        targetVersion: SESSION_INDEX_SCHEMA_VERSION,
        maxBytes: STORAGE_LIMITS.maxIndexFileBytes
    })

    const indexMissingOrInvalid =
        indexOutcome.status === 'missing' || indexOutcome.status === 'invalid'
    const indexInvalid = indexOutcome.status === 'invalid'
    const indexWritable = indexOutcome.status !== 'newer'
    const storedEntries = indexOutcome.status === 'ok' ? indexOutcome.value.sessions : []

    // Quét toàn bộ file session: phát hiện file mồ côi, chuẩn hóa tin nhắn dở dang, lấy metadata
    // thật từ file (file là nguồn sự thật, index chỉ là bản sao để sidebar đọc nhanh).
    const fileEntries = new Map<string, SessionIndexEntry>()
    for (const fileName of await context.store.listFileNames(SESSIONS_DIR_KEY)) {
        if (!isSessionFileName(fileName)) continue

        const id = sessionIdFromFileName(fileName)
        if (!id) continue

        const loaded = await loadStoredSession(context, id, { normalizeInterrupted: true })
        if (loaded.status !== 'ok') continue

        fileEntries.set(id, toIndexEntry(loaded.value.session))
    }

    const entries: SessionIndexEntry[] = []
    let indexChanged = false
    let adopted = 0
    let dropped = 0

    for (const storedEntry of storedEntries) {
        const fromFile = fileEntries.get(storedEntry.id)

        if (fromFile) {
            entries.push(fromFile)
            fileEntries.delete(storedEntry.id)
            if (!entriesEqual(storedEntry, fromFile)) indexChanged = true
            continue
        }

        if (context.status.isReadOnly(sessionFileKey(storedEntry.id))) {
            // File của phiên bản mới hơn: giữ entry để dữ liệu không biến mất khỏi danh sách.
            entries.push(storedEntry)
            continue
        }

        dropped += 1
        indexChanged = true
    }

    for (const adoptedEntry of fileEntries.values()) {
        entries.push(adoptedEntry)
        adopted += 1
        indexChanged = true
    }

    // Chỉ báo "dựng lại index" khi thực sự có việc phải làm: index hỏng, có file mồ côi/entry mồ
    // côi, hoặc index thiếu nhưng đã có session trên đĩa. Lần chạy đầu tiên hoàn toàn trống thì im.
    const indexRebuilt = indexMissingOrInvalid && entries.length > 0
    const meaningfulRebuild = indexInvalid || adopted > 0 || dropped > 0 || indexRebuilt

    if (meaningfulRebuild) {
        context.status.addNotice('INDEX_REBUILT')
        context.logger.warn('storage', 'index_reconciled', {
            rebuilt: indexRebuilt,
            adopted,
            dropped
        })
    }

    if ((indexChanged || indexMissingOrInvalid) && indexWritable) {
        const persisted = await persistIndex(context, entries)
        if (!persisted) context.logger.error('storage', 'index_persist_failed')
    }

    await pruneQuarantine(context)

    return { sessions: entries, preferences, indexRebuilt }
}
