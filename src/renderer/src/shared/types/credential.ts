/**
 * Hợp đồng trạng thái credential dùng chung cho Main, Preload và Renderer.
 *
 * QUAN TRỌNG: type này chỉ mô tả metadata không nhạy cảm. API Key — ở bất kỳ dạng nào (nguyên
 * bản, bị che, 4 ký tự cuối, độ dài) — không bao giờ được xuất hiện trong payload trả về
 * Renderer. Chỉ Main giữ key.
 */

/** Trạng thái API Key mà Renderer được phép biết. */
export type CredentialStatus = {
    /** `true` chỉ khi bộ mã hóa an toàn khả dụng VÀ key đã lưu giải mã được bình thường. */
    configured: boolean
    /** `true` khi OS có kho mã hóa an toàn dùng được; `false` thì app từ chối lưu key. */
    secureStorageAvailable: boolean
    /** Thời điểm cập nhật gần nhất (ISO 8601), chỉ là metadata của file, không suy ra từ key. */
    updatedAt?: string
}
