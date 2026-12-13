import type { Result } from '@/shared/types/result'
import type {
    SessionDeleteData,
    SessionGetData,
    SessionMutationData,
    SessionsChangedEvent,
    SessionsListData
} from '@/shared/types/session'

/**
 * Cầu nối duy nhất từ Renderer tới Preload API cho session (F5).
 *
 * Component/store không gọi `window.api` trực tiếp; mọi lời gọi đi qua đây để dễ mock và để chỉ có
 * một chỗ biết hình dạng payload.
 *
 * @example
 * ```ts
 * const result = await sessionClient.list()
 * ```
 */
export const sessionClient = {
    /** Lấy danh sách session (Main đã sắp xếp theo D1). */
    list: (): Promise<Result<SessionsListData>> => window.api.sessions.list(),
    /** Tạo session mới (Main sinh id và tiêu đề mặc định). */
    create: (): Promise<Result<SessionMutationData>> => window.api.sessions.create(),
    /** Đổi tên session. */
    rename: (id: string, title: string): Promise<Result<SessionMutationData>> =>
        window.api.sessions.rename({ id, title }),
    /** Xóa session (idempotent). */
    remove: (id: string): Promise<Result<SessionDeleteData>> => window.api.sessions.delete({ id }),
    /** Đọc một session đầy đủ (chỉ đọc; F6 dùng). */
    get: (id: string): Promise<Result<SessionGetData>> => window.api.sessions.get({ id }),
    /** Đăng ký nhận thay đổi danh sách; trả hàm unsubscribe. */
    onChanged: (listener: (event: SessionsChangedEvent) => void): (() => void) =>
        window.api.sessions.onChanged(listener)
}
