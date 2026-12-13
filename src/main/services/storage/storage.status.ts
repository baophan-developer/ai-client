import { randomUUID } from 'node:crypto'
import { STORAGE_LIMITS } from '../../../renderer/src/shared/constants/storage.constants'
import type {
    StorageNotice,
    StorageNoticeKind,
    StorageStatus
} from '../../../renderer/src/shared/types/storage'
import type { StorageFailureReason } from './storage.errors'

/**
 * Theo dõi trạng thái lưu trữ (đọc/ghi được hay không) và danh sách thông báo.
 *
 * BẤT BIẾN:
 * - Chỉ chứa mã loại + thời điểm + id; KHÔNG chứa đường dẫn file, nội dung dữ liệu hay văn bản lỗi
 *   thô. Đây chính là dữ liệu đi qua `storage:status` nên không được lộ chi tiết hệ thống.
 * - Trạng thái `readOnly` và `writeHealthy` do tầng dưới báo lên; tracker chỉ tổng hợp.
 */

/** Tùy chọn khởi tạo tracker. */
export interface StorageStatusTrackerOptions {
    /** Sinh id thông báo (inject để test). */
    createId?: () => string
    /** Đồng hồ (ms); inject để test. */
    now?: () => number
    /** Trần số thông báo giữ trong bộ nhớ. */
    maxNotices?: number
}

/** Hợp đồng của tracker. */
export interface StorageStatusTracker {
    /** Báo một lần ghi thất bại cho một file: thêm file vào danh sách lỗi và bật `WRITE_FAILING`. */
    markWriteFailure(reason: StorageFailureReason, key: string): void
    /** Báo một file đã ghi thành công: gỡ file khỏi danh sách lỗi (hết lỗi mới coi là khỏe lại). */
    markWriteSuccess(key: string): void
    /** Đánh dấu một file thuộc version mới hơn là chỉ đọc. */
    markReadOnly(key: string): void
    /** File có đang bị khóa ghi vì version mới hơn hay không. */
    isReadOnly(key: string): boolean
    /** Thêm thông báo (gộp theo loại: mỗi loại chỉ có tối đa một thông báo). */
    addNotice(kind: StorageNoticeKind): StorageNotice
    /** Danh sách thông báo hiện có (mới nhất trước). */
    listNotices(): StorageNotice[]
    /** Bỏ các thông báo theo id; trả số thông báo đã bỏ. */
    dismiss(ids: readonly string[]): number
    /** Ảnh chụp trạng thái để trả qua IPC. */
    snapshot(): StorageStatus
}

/**
 * createStorageStatusTracker
 *
 * Chức năng chính: tạo tracker trạng thái lưu trữ dùng chung cho recovery/repository/preferences.
 *
 * @param options Sinh id, đồng hồ và trần số thông báo.
 * @returns Tracker trạng thái.
 *
 * @example
 * ```ts
 * const status = createStorageStatusTracker()
 * status.addNotice('INDEX_REBUILT')
 * status.snapshot() // { readOnly: false, writeHealthy: true, notices: [...] }
 * ```
 */
export function createStorageStatusTracker(
    options: StorageStatusTrackerOptions = {}
): StorageStatusTracker {
    const {
        createId = randomUUID,
        now = Date.now,
        maxNotices = STORAGE_LIMITS.maxStorageNotices
    } = options

    const notices: StorageNotice[] = []
    const readOnlyKeys = new Set<string>()
    const failedKeys = new Set<string>()

    function removeNoticeOfKind(kind: StorageNoticeKind): void {
        const index = notices.findIndex((notice) => notice.kind === kind)
        if (index >= 0) notices.splice(index, 1)
    }

    function addNotice(kind: StorageNoticeKind): StorageNotice {
        const existing = notices.find((notice) => notice.kind === kind)
        if (existing) return existing

        const notice: StorageNotice = {
            id: createId(),
            kind,
            at: new Date(now()).toISOString()
        }

        notices.unshift(notice)
        if (notices.length > maxNotices) notices.length = maxNotices
        return notice
    }

    return {
        markWriteFailure: (_reason: StorageFailureReason, key: string) => {
            failedKeys.add(key)
            addNotice('WRITE_FAILING')
        },

        markWriteSuccess: (key: string) => {
            failedKeys.delete(key)
            // Chỉ coi là khỏe lại khi KHÔNG còn file nào đang lỗi ghi: một lần ghi thành công của
            // file khác không xóa được lỗi còn tồn tại.
            if (failedKeys.size === 0) removeNoticeOfKind('WRITE_FAILING')
        },

        markReadOnly: (key: string) => {
            readOnlyKeys.add(key)
            addNotice('NEWER_VERSION_READ_ONLY')
        },

        isReadOnly: (key: string) => readOnlyKeys.has(key),

        addNotice,

        listNotices: () => notices.slice(),

        dismiss: (ids: readonly string[]) => {
            const wanted = new Set(ids)
            let removed = 0

            for (let index = notices.length - 1; index >= 0; index -= 1) {
                const notice = notices[index]
                if (!wanted.has(notice.id)) continue
                notices.splice(index, 1)
                removed += 1
            }

            return removed
        },

        snapshot: () => ({
            readOnly: readOnlyKeys.size > 0,
            writeHealthy: failedKeys.size === 0,
            notices: notices.slice()
        })
    }
}
