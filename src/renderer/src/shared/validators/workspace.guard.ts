import type { WorkspaceChangedEvent, WorkspaceInfo } from '../types/workspace'

/**
 * Guard KHÔNG phụ thuộc thư viện cho sự kiện `workspace:changed` ở Preload.
 *
 * Preload chạy trong renderer `sandbox: true`: không được kéo `zod` vào bundle. Guard kiểm tra
 * đúng hình dạng và từ chối field lạ; schema Zod vẫn được dùng ở Main cho payload đầu vào.
 */

/** Regex UUID (mọi phiên bản 1-8), đồng bộ với schema workspace. */
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

/** Giá trị là object thường (không phải mảng/null). */
function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** Tập khóa của object khớp CHÍNH XÁC danh sách cho trước. */
function hasExactKeys(value: Record<string, unknown>, keys: readonly string[]): boolean {
    const actualKeys = Object.keys(value)
    if (actualKeys.length !== keys.length) return false
    return keys.every((key) => Object.prototype.hasOwnProperty.call(value, key))
}

/** Thông tin workspace hợp lệ. */
function isWorkspaceInfo(value: unknown): value is WorkspaceInfo {
    if (!isRecord(value)) return false
    if (!hasExactKeys(value, ['id', 'token', 'name', 'displayPath'])) return false
    return (
        typeof value.id === 'string' &&
        UUID_PATTERN.test(value.id) &&
        typeof value.token === 'string' &&
        UUID_PATTERN.test(value.token) &&
        typeof value.name === 'string' &&
        value.name.length > 0 &&
        value.name.length <= 200 &&
        typeof value.displayPath === 'string' &&
        value.displayPath.length <= 500
    )
}

/**
 * isWorkspaceChangedEvent
 *
 * Chức năng chính: type guard cho payload `workspace:changed` trong Preload.
 *
 * @param value Payload thô từ IPC.
 * @returns `true` nếu đúng `{ workspace: WorkspaceInfo | null }` và không có field lạ.
 */
export function isWorkspaceChangedEvent(value: unknown): value is WorkspaceChangedEvent {
    if (!isRecord(value)) return false
    if (!hasExactKeys(value, ['workspace'])) return false
    return value.workspace === null || isWorkspaceInfo(value.workspace)
}
