/**
 * Hợp đồng của thao tác mở liên kết ngoài (F7, D4).
 *
 * Renderer chỉ gửi URL thô; Main validate lại từ đầu (scheme, độ dài, thông tin đăng nhập) rồi mới
 * gọi `shell.openExternal`. Renderer không bao giờ mở được bất kỳ URL nào mà không qua bước này.
 */

/** Yêu cầu mở một liên kết ra trình duyệt mặc định. */
export type ExternalOpenRequest = {
    /** URL do Renderer chuẩn hóa; Main validate lại, không tin Renderer. */
    url: string
}

/** Kết quả khi Main đã mở (hoặc không mở) liên kết. */
export type ExternalOpenData = {
    /** `true` khi `shell.openExternal` đã được gọi thành công. */
    opened: boolean
}
