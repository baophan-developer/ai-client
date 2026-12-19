/**
 * Hợp đồng dữ liệu tệp đính kèm trong chat (F10) dùng chung Main → Preload → Renderer.
 *
 * BẤT BIẾN:
 * - Renderer chỉ nhận METADATA (`AttachmentMeta`) và văn bản xem trước qua `getPreview`.
 * - Không có đường dẫn tuyệt đối, không có nội dung tệp trong metadata được lưu xuống đĩa.
 * - `contentSha256` là băm của đúng văn bản sẽ gửi; không bao giờ được lưu vào session.
 */

/** Dải dòng 1-based inclusive; `null` = toàn bộ tệp. */
export type AttachmentRange = { startLine: number; endLine: number } | null

/**
 * Các loại secret mà bộ quét/che nhận diện (heuristic, không phải nhãn bảo mật tuyệt đối).
 */
export const SECRET_TYPES = [
    'APP_API_KEY',
    'PEM_PRIVATE_KEY',
    'AWS_ACCESS_KEY_ID',
    'AWS_SECRET_ACCESS_KEY',
    'GITHUB_TOKEN',
    'SLACK_TOKEN',
    'GOOGLE_API_KEY',
    'STRIPE_LIVE_KEY',
    'JWT',
    'AUTH_HEADER',
    'URL_CREDENTIALS',
    'NVIDIA_API_KEY',
    'GENERIC_SECRET'
] as const

/** Một loại secret mà bộ quét nhận diện. */
export type SecretType = (typeof SECRET_TYPES)[number]

/** Tóm tắt các lần che: chỉ số lượng + loại, KHÔNG bao giờ giá trị hay vị trí. */
export interface RedactionSummary {
    count: number
    types: SecretType[]
}

/** Metadata của một tệp đính kèm đang chờ gửi (do Main sinh). */
export interface AttachmentMeta {
    /** UUID do Main sinh, khóa của pending registry (chỉ Renderer nhận khi đang chờ). */
    id: string
    /** Id workspace F9 tại thời điểm chuẩn bị. */
    workspaceId: string
    /** Đường dẫn tương đối trong workspace, phân tách bằng '/'. */
    path: string
    /** Tên hiển thị đã làm sạch. */
    name: string
    /** Language id cho hiển thị (không dùng để thực thi gì). */
    language: string
    /** Dải dòng đã chọn (1-based inclusive) hoặc `null` = toàn bộ tệp. */
    range: AttachmentRange
    /** Tổng số dòng của cả tệp (cùng cách đếm với F9). */
    totalLines: number
    /** Số dòng sẽ gửi. */
    sentLines: number
    /** Số byte UTF-8 của đúng văn bản sẽ gửi (sau khi che). */
    sizeBytes: number
    /** Ước tính token (KHÔNG chính xác; nhãn "~"). */
    tokenEstimate: number
    /** Tóm tắt các lần che (không giá trị, không vị trí). */
    redactions: RedactionSummary
    /** SHA-256 hex của đúng văn bản sẽ gửi (chỉ dùng kiểm tra/tests; không lưu). */
    contentSha256: string
}

/** Yêu cầu `attachments.prepare` từ Renderer. */
export interface AttachmentPrepareRequest {
    /** Token workspace hiện tại (F9). */
    token: string
    /** Đường dẫn tương đối trong workspace. */
    path: string
    /** Dải dòng hoặc `null`/bỏ trống = toàn bộ tệp. */
    range?: AttachmentRange
}

/** Dữ liệu `attachments.prepare`. */
export interface AttachmentPrepareData {
    attachment: AttachmentMeta
}

/** Yêu cầu theo id tệp đính kèm đang chờ (getPreview/discard). */
export interface AttachmentIdRequest {
    id: string
}

/** Dữ liệu `attachments.getPreview`. */
export interface AttachmentPreviewData {
    /** Văn bản đã che, tối đa bằng trần preview (có thể là phần đầu nếu bị cắt). */
    text: string
    /** Metadata đầy đủ (kích thước/số dòng của toàn bộ văn bản sẽ gửi). */
    meta: AttachmentMeta
    /** `true` khi văn bản xem trước bị cắt do chạm trần preview. */
    truncated: boolean
}

/** Trạng thái đồng ý gửi nội dung tệp (chỉ đọc từ Renderer). */
export interface AttachmentConsentStatus {
    /** Có bản ghi đồng ý hợp lệ với văn bản công bố hiện tại hay không. */
    consented: boolean
    /** Thời điểm đồng ý (ISO) nếu hợp lệ. */
    consentedAt?: string
    /** Phiên bản văn bản công bố hiện tại (hằng số phía Main). */
    textVersion: number
}
