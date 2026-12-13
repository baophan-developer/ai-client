/**
 * Hợp đồng sự kiện lệnh ứng dụng (F8, A6).
 *
 * Main → Renderer, CHỈ tới cửa sổ đang focus. Payload chỉ có id trong allowlist; không có tham số,
 * không có đối tượng Electron, không có dữ liệu người dùng.
 */
import type { AppCommandId } from '../constants/appCommand.constants'

/** Sự kiện lệnh ứng dụng. */
export type AppCommandEvent = {
    /** Id lệnh đã validate theo allowlist. */
    id: AppCommandId
}
