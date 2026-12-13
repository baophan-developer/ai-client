/**
 * Danh tính ứng dụng và tách dữ liệu dev/production (F8, A8).
 *
 * BẤT BIẾN: thư mục `userData` của bản dev có hậu tố `-dev` và được đặt TRƯỚC `app.ready`, nên
 * bản dev không bao giờ đọc/ghi dữ liệu thật hay file credential thật.
 */
import path from 'node:path'
import { DEV_USER_DATA_SUFFIX, PRODUCT_NAME } from './app.constants'

/**
 * resolveUserDataPath
 *
 * Chức năng chính: tính thư mục dữ liệu theo chế độ chạy.
 *
 * @param basePath `app.getPath('userData')` mặc định của Electron.
 * @param isPackaged `app.isPackaged`.
 * @returns Đường dẫn tuyệt đối của thư mục dữ liệu (có `-dev` khi chạy dev).
 *
 * @example
 * ```ts
 * resolveUserDataPath('/home/u/.config/MintCode Agent', false) // '…/MintCode Agent-dev'
 * ```
 */
export function resolveUserDataPath(basePath: string, isPackaged: boolean): string {
    const normalized = basePath.replace(/[\\/]+$/, '')
    return isPackaged ? normalized : `${normalized}${DEV_USER_DATA_SUFFIX}`
}

/**
 * isExpectedProductionUserDataPath
 *
 * Chức năng chính: kiểm tra `userData` bản production kết thúc bằng tên sản phẩm.
 *
 * Dùng cho test/khởi động để phát hiện đổi tên sản phẩm (sẽ làm mồ côi dữ liệu cũ).
 *
 * @param userDataPath Đường dẫn thực tế.
 * @returns `true` khi basename bằng {@link PRODUCT_NAME}.
 */
export function isExpectedProductionUserDataPath(userDataPath: string): boolean {
    return path.basename(userDataPath) === PRODUCT_NAME
}
