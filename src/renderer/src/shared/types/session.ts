import type { SessionIndexEntry, StoredSession } from '../validators/session.schema'

/**
 * Kiểu dữ liệu của miền session dùng chung Main/Preload/Renderer (F5).
 *
 * Nguyên tắc: chỉ metadata của index và session đã lưu; không bao giờ có đường dẫn file, thông báo
 * lỗi thô hay nội dung tin nhắn trong sự kiện thay đổi.
 */

/** Yêu cầu có id session (get/delete). */
export interface SessionIdRequest {
    /** Id UUID của session. */
    id: string
}

/** Yêu cầu đổi tên session. */
export interface SessionRenameRequest extends SessionIdRequest {
    /** Tiêu đề mới (chưa qua làm sạch ở Renderer; Main validate lại). */
    title: string
}

/** Dữ liệu của `sessions:list` (đã sắp xếp theo D1). */
export interface SessionsListData {
    /** Danh sách session mới hoạt động trước. */
    sessions: SessionIndexEntry[]
}

/** Dữ liệu của `sessions:create` và `sessions:rename`. */
export interface SessionMutationData {
    /** Entry index của session sau thao tác. */
    session: SessionIndexEntry
}

/** Dữ liệu của `sessions:delete` (idempotent). */
export interface SessionDeleteData {
    /** Id vừa được yêu cầu xóa. */
    id: string
}

/** Dữ liệu của `sessions:get`. */
export interface SessionGetData {
    /** Session đầy đủ (chỉ đọc). */
    session: StoredSession
}

/**
 * Sự kiện thay đổi danh sách session do Main phát.
 *
 * - `upserted`: một session được tạo/đổi tên/auto-title; Renderer cập nhật hoặc chèn.
 * - `removed`: một session bị xóa; Renderer gỡ khỏi danh sách.
 * - `reloaded`: Main dựng lại index (ví dụ phục hồi lúc khởi động); Renderer tải lại toàn bộ.
 */
export type SessionsChangedEvent =
    | { type: 'upserted'; session: SessionIndexEntry }
    | { type: 'removed'; id: string }
    | { type: 'reloaded' }

/** Mã lỗi riêng của miền session. */
export type SessionErrorCode = 'SESSION_NOT_FOUND' | 'SESSION_LIMIT_REACHED' | 'INVALID_TITLE'
