/**
 * Kiểu dữ liệu trạng thái lưu trữ mà Main trả cho Renderer.
 *
 * BẤT BIẾN: các object này là TOÀN BỘ thông tin Renderer được biết về lỗi lưu trữ. Chúng không
 * bao giờ chứa đường dẫn file, nội dung file, tiêu đề session, hay văn bản lỗi thô từ hệ điều
 * hành — chỉ là mã loại thông báo và thời điểm.
 */

/**
 * Các loại thông báo lưu trữ.
 *
 * - `DATA_RECOVERED`: dữ liệu đã được phục hồi từ bản sao lưu trước khi migrate.
 * - `DATA_QUARANTINED`: một file hỏng đã được chuyển vào `quarantine/` (không xóa).
 * - `INDEX_REBUILT`: `sessions/index.json` được dựng lại từ các file session.
 * - `NEWER_VERSION_READ_ONLY`: file được tạo bởi phiên bản mới hơn → chỉ đọc.
 * - `WRITE_FAILING`: lần ghi gần nhất thất bại (đầy đĩa, thiếu quyền...).
 * - `PREFERENCES_RESET`: preferences hỏng nên tạm dùng giá trị mặc định.
 */
export const STORAGE_NOTICE_KINDS = [
    'DATA_RECOVERED',
    'DATA_QUARANTINED',
    'INDEX_REBUILT',
    'NEWER_VERSION_READ_ONLY',
    'WRITE_FAILING',
    'PREFERENCES_RESET'
] as const

/** Một loại thông báo lưu trữ. */
export type StorageNoticeKind = (typeof STORAGE_NOTICE_KINDS)[number]

/** Một thông báo lưu trữ hiển thị trên banner. Không chứa dữ liệu nhạy cảm. */
export interface StorageNotice {
    /** Id để Renderer gọi `storage:dismissNotice`. */
    id: string
    /** Loại thông báo; quyết định câu chữ hiển thị. */
    kind: StorageNoticeKind
    /** Thời điểm phát sinh (ISO 8601). */
    at: string
}

/** Trạng thái lưu trữ tổng hợp trả qua IPC. */
export interface StorageStatus {
    /** `true` khi có ít nhất một file không được ghi vì phiên bản mới hơn. */
    readOnly: boolean
    /** `false` khi lần ghi gần nhất thất bại; bật lại khi một lần ghi thành công. */
    writeHealthy: boolean
    /** Các thông báo đang hiển thị (đã gộp theo loại). */
    notices: StorageNotice[]
}
