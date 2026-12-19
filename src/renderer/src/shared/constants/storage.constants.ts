/**
 * Giới hạn và thời gian của tầng lưu trữ F4 — MỘT nguồn duy nhất cho cả Main và Renderer.
 *
 * Module này cố tình chỉ chứa số/giới hạn (không chứa tên file hay message) để dùng được ở cả
 * hai process. Mọi giá trị đều kèm lý do để lần sau chỉnh có cơ sở.
 *
 * Quy ước đơn vị: `Ms` là mili giây, `Bytes` là byte UTF-8, `Length` là số ký tự (code unit) sau
 * khi serialize JSON.
 */
export const STORAGE_LIMITS = {
    /**
     * Trần kích thước một file JSON trong `data/` (session, index, preferences).
     *
     * 20 MB đủ cho một session rất dài (hàng nghìn tin nhắn) nhưng vẫn chặn được file rác/hỏng
     * làm hết RAM khi parse. File lớn hơn bị coi là không đọc được và bị cách ly, không bao giờ
     * bị xóa.
     */
    maxFileBytes: 20 * 1024 * 1024,

    /**
     * Trần riêng cho `sessions/index.json`: index chỉ chứa metadata nên phải rất nhỏ.
     *
     * Giữ thấp để một index bị hỏng/phình ra không thể làm chậm khởi động.
     */
    maxIndexFileBytes: 4 * 1024 * 1024,

    /** Trần riêng cho `preferences.json`: vài field cấu hình, không bao giờ cần quá 64 KB. */
    maxPreferencesFileBytes: 64 * 1024,

    /**
     * Độ dài tối đa của `content` một tin nhắn (ký tự).
     *
     * F10 nâng từ 200.000 lên 300.000 để bằng giới hạn văn bản người dùng nhập của F2 sau khi nâng
     * `MAX_CHAT_MESSAGE_LENGTH` (tệp đính kèm chỉ nằm trong request gửi API, KHÔNG nằm trong
     * `content` được lưu). Vẫn đủ nhỏ để chặn phản hồi lỗi khổng lồ ghi xuống đĩa.
     */
    maxMessageContentLength: 300_000,

    /**
     * Độ dài tối đa của `reasoning` (phần suy luận) một tin nhắn.
     *
     * Bằng `content`: suy luận của model có thể dài tương đương câu trả lời.
     */
    maxMessageReasoningLength: 200_000,

    /**
     * Độ dài tối đa của `title` một session.
     *
     * 200 ký tự đủ cho tiêu đề tự sinh (F5) và tiêu đề người dùng nhập; tiêu đề dài hơn bị từ chối
     * thay vì cắt ngầm.
     */
    maxSessionTitleLength: 200,

    /**
     * Số tin nhắn tối đa trong một session.
     *
     * 5.000 tin nhắn ≈ một cuộc trò chuyện rất dài. Vượt ngưỡng thì từ chối thêm tin nhắn mới
     * (không cắt bớt dữ liệu cũ) để thời gian ghi file luôn có trần.
     */
    maxMessagesPerSession: 5_000,

    /**
     * Số session được giữ trong cache bộ nhớ (LRU, chỉ session đang dùng).
     *
     * 20 session đủ cho thao tác qua lại giữa vài cuộc trò chuyện gần nhất mà không giữ cả lịch sử
     * trong RAM.
     */
    maxCachedSessions: 20,

    /**
     * Số file giữ lại trong `quarantine/`.
     *
     * 20 file đủ để người dùng/đội hỗ trợ xem lại dữ liệu hỏng gần đây; vượt thì xóa file cũ nhất.
     */
    maxQuarantineFiles: 20,

    /** Số ngày giữ file trong `quarantine/`. Quá hạn thì dọn dần từ cũ nhất. */
    maxQuarantineAgeDays: 30,

    /**
     * Số thông báo lưu trữ giữ trong bộ nhớ (không persist).
     *
     * Thông báo rất nhẹ và chỉ để hiển thị banner; 20 là trần an toàn để UI không dài vô hạn.
     * Thực tế mỗi `kind` chỉ có một thông báo đang hiện.
     */
    maxStorageNotices: 20,

    /**
     * Số lần thử lại `rename` trên Windows khi file đích đang bị antivirus/indexer giữ.
     *
     * 3 lần với delay tăng dần đủ để vượt qua phần lớn EPERM/EBUSY thoáng qua, vẫn kết thúc
     * nhanh khi lỗi là thật.
     */
    renameMaxRetries: 3,

    /** Delay cơ sở giữa các lần thử `rename` (ms); lần thử thứ n chờ `n * delay`. */
    renameRetryDelayMs: 40,

    /**
     * Debounce ghi file session khi đang streaming (ms).
     *
     * 750 ms: UI cập nhật từng chunk nhưng đĩa chỉ ghi tối đa ~1,3 lần/giây, đủ mượt và không
     * làm hỏng ổ đĩa.
     */
    sessionWriteDebounceMs: 750,

    /**
     * Thời gian chờ tối đa trước khi buộc ghi session dù vẫn đang streaming (ms).
     *
     * 3 s: dữ liệu trên đĩa không bao giờ cũ hơn 3 s, kể cả khi stream chạy liên tục hàng phút.
     */
    sessionWriteMaxWaitMs: 3_000,

    /** Debounce ghi `index.json` (ms). Index đổi khi session đổi nên cần gộp. */
    indexWriteDebounceMs: 500,

    /** Thời gian chờ tối đa trước khi buộc ghi index (ms). */
    indexWriteMaxWaitMs: 3_000,

    /**
     * Debounce ghi `preferences.json` ở Main (ms).
     *
     * 300 ms đủ để gộp vài lần đổi theme/setting liên tiếp nhưng vẫn phản hồi nhanh.
     */
    preferencesWriteDebounceMs: 300,

    /** Thời gian chờ tối đa trước khi buộc ghi preferences (ms). */
    preferencesWriteMaxWaitMs: 2_000,

    /**
     * Trần thời gian flush khi thoát app (ms).
     *
     * 2 s: thoát không bao giờ treo vì đĩa chậm; phần chưa kịp ghi vẫn nằm trong file tạm của lần
     * ghi trước và sẽ được dọn ở lần khởi động sau.
     */
    shutdownFlushTimeoutMs: 2_000,

    /**
     * Trần thời gian Renderer chờ `preferences:get` trước khi hiển thị UI với mặc định (ms).
     *
     * 3 s: máy chậm vẫn kịp, nhưng một Main treo không thể khóa cửa sổ mãi.
     */
    preferencesLoadTimeoutMs: 3_000,

    /** Debounce gộp các thay đổi preference từ Renderer trước khi gọi `preferences:set` (ms). */
    preferencesSaveDebounceMs: 400,

    /** Thời gian chờ tối đa trước khi buộc gửi preference đang gộp (ms). */
    preferencesSaveMaxWaitMs: 2_000
} as const

/**
 * Quyền file/thư mục owner-only (best effort).
 *
 * Chỉ có hiệu lực thật trên macOS/Linux; Windows bỏ qua `mode` và quyền thực tế phụ thuộc ACL của
 * thư mục `%APPDATA%`. Đây là giới hạn đã biết, được nêu trong báo cáo F4.
 */
export const STORAGE_FILE_MODE = 0o600

/** Quyền thư mục chỉ chủ sở hữu truy cập (best effort, xem ghi chú ở `STORAGE_FILE_MODE`). */
export const STORAGE_DIR_MODE = 0o700
