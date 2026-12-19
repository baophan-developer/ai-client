/**
 * Khung migrate dữ liệu đã lưu.
 *
 * BẤT BIẾN:
 * - Mỗi bước là một hàm THUẦN `vN -> vN+1`: không đọc/ghi đĩa, không phụ thuộc thời gian. Nhờ vậy
 *   từng bước test được bằng fixture đóng băng và chuỗi migrate có thể chạy lại nhiều lần.
 * - Không bao giờ migrate "ngầm" một file có version MỚI HƠN bản đang biết: làm vậy sẽ ghi đè dữ
 *   liệu của bản mới hơn (ví dụ sau khi người dùng downgrade app). Trường hợp đó trả `newer` để
 *   tầng trên khóa ghi và báo cho người dùng.
 * - File thiếu `schemaVersion` hoặc không có đường migrate hợp lệ được coi là `invalid`.
 */

/** Một bước migrate từ `from` lên `to` (thường là `from + 1`). */
export interface MigrationStep {
    /** Version nguồn. */
    from: number
    /** Version đích. */
    to: number
    /** Chuyển dữ liệu thô sang dạng của version đích; ném lỗi khi dữ liệu không chuyển được. */
    migrate: (input: unknown) => unknown
}

/** Kết quả của quá trình migrate. */
export type MigrationOutcome =
    | { status: 'current'; value: unknown }
    | { status: 'migrated'; value: unknown; fromVersion: number }
    | { status: 'newer'; version: number }
    | { status: 'invalid'; reason: 'MISSING_VERSION' | 'NO_PATH' | 'MIGRATION_FAILED' }

/** Số bước tối đa để chặn chuỗi migrate bị lặp vô hạn do cấu hình sai. */
const MAX_MIGRATION_STEPS = 20

/**
 * readSchemaVersion
 *
 * Chức năng chính: đọc `schemaVersion` từ dữ liệu thô mà không ném lỗi.
 *
 * @param value Dữ liệu vừa `JSON.parse`.
 * @returns Số nguyên dương, hoặc `null` khi không hợp lệ.
 */
export function readSchemaVersion(value: unknown): number | null {
    if (typeof value !== 'object' || value === null || Array.isArray(value)) return null

    const version = (value as { schemaVersion?: unknown }).schemaVersion
    if (typeof version !== 'number' || !Number.isInteger(version) || version < 0) return null
    return version
}

/**
 * migrateToVersion
 *
 * Chức năng chính: đưa dữ liệu thô về đúng `targetVersion` bằng chuỗi bước thuần.
 *
 * @param value Dữ liệu thô đã parse JSON.
 * @param targetVersion Version mà code hiện tại hiểu.
 * @param steps Danh sách bước migrate (thứ tự bất kỳ; hàm tự tìm bước theo `from`).
 * @returns `current` khi đã đúng version, `migrated` khi đã nâng cấp, `newer` khi file của bản mới
 *   hơn, `invalid` khi thiếu version/không có đường migrate/migrate lỗi.
 *
 * @example
 * ```ts
 * const outcome = migrateToVersion(raw, SESSION_SCHEMA_VERSION, SESSION_MIGRATIONS)
 * if (outcome.status === 'newer') markReadOnly(key)
 * ```
 */
export function migrateToVersion(
    value: unknown,
    targetVersion: number,
    steps: readonly MigrationStep[]
): MigrationOutcome {
    const version = readSchemaVersion(value)
    if (version === null) return { status: 'invalid', reason: 'MISSING_VERSION' }

    if (version > targetVersion) return { status: 'newer', version }
    if (version === targetVersion) return { status: 'current', value }

    const fromVersion = version
    let current: unknown = value
    let currentVersion = version

    for (let stepIndex = 0; stepIndex < MAX_MIGRATION_STEPS; stepIndex += 1) {
        if (currentVersion === targetVersion) {
            return { status: 'migrated', value: current, fromVersion }
        }

        const step = steps.find((candidate) => candidate.from === currentVersion)
        if (!step) return { status: 'invalid', reason: 'NO_PATH' }

        try {
            current = step.migrate(current)
        } catch {
            return { status: 'invalid', reason: 'MIGRATION_FAILED' }
        }

        if (readSchemaVersion(current) !== step.to) {
            // Một bước migrate sai tự nó là lỗi lập trình; không ghi dữ liệu nửa vời xuống đĩa.
            return { status: 'invalid', reason: 'MIGRATION_FAILED' }
        }

        currentVersion = step.to
    }

    return { status: 'invalid', reason: 'NO_PATH' }
}

/**
 * Các bước migrate đã đăng ký của từng loại file.
 *
 * `SESSION_MIGRATIONS` có bước v1 → v2 (F10): thêm field tùy chọn `attachments` (metadata tệp
 * đính kèm) cho tin nhắn người dùng. Dữ liệu v1 giữ nguyên, chỉ đổi `schemaVersion`; schema
 * strict của v2 chấp nhận mọi tin nhắn cũ (không có `attachments`). Index và preferences vẫn v1.
 */
export const SESSION_INDEX_MIGRATIONS: readonly MigrationStep[] = []
export const SESSION_MIGRATIONS: readonly MigrationStep[] = [
    {
        from: 1,
        to: 2,
        migrate: (input) => {
            if (typeof input !== 'object' || input === null || Array.isArray(input)) {
                throw new Error('SESSION_V1_INVALID')
            }
            return { ...(input as Record<string, unknown>), schemaVersion: 2 }
        }
    }
]
export const PREFERENCES_MIGRATIONS: readonly MigrationStep[] = []
