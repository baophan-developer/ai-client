/**
 * Bố cục thư mục dữ liệu và câu chữ của tầng lưu trữ F4 ở Main.
 *
 * Bố cục (nằm trong `app.getPath('userData')`):
 * ```text
 * data/
 * ├── preferences.json                 # { schemaVersion, generationSettings, theme }
 * ├── sessions/
 * │   ├── index.json                  # { schemaVersion, sessions: [entry] }
 * │   └── <uuid>.json                 # { schemaVersion, id, title, timestamps, messages }
 * └── quarantine/                     # file hỏng/backup, không bao giờ bị xóa ngầm
 * ```
 *
 * Lý do chọn bố cục này: khi streaming chỉ một file session nhỏ bị ghi lại, còn sidebar chỉ cần
 * index; nhờ vậy chi phí ghi không tăng theo số session.
 */

/** Tên thư mục gốc của dữ liệu, nằm ngay trong `userData`. */
export const DATA_DIR_NAME = 'data'

/** Tên thư mục chứa các file session và index. */
export const SESSIONS_DIR_NAME = 'sessions'

/** Tên thư mục cách ly file hỏng/backup trước migrate. */
export const QUARANTINE_DIR_NAME = 'quarantine'

/** Tên file preferences. */
export const PREFERENCES_FILE_NAME = 'preferences.json'

/** Tên file index của session. */
export const SESSION_INDEX_FILE_NAME = 'index.json'

/** Hậu tố bắt đầu của file tạm do ghi atomic tạo ra (phần sau là id duy nhất). */
export const TEMP_FILE_INFIX = '.tmp-'

/**
 * Mẫu nhận diện file tạm do chính app tạo, dùng cho việc dọn file tạm còn sót sau crash.
 *
 * Chỉ khớp đúng hậu tố do `json.file-store.ts` sinh ra; không bao giờ xóa file của người dùng.
 */
export const TEMP_FILE_PATTERN = /\.tmp-[0-9a-z-]{8,64}$/

/** Khóa (đường dẫn tương đối) của file preferences. */
export const PREFERENCES_FILE_KEY = PREFERENCES_FILE_NAME

/** Khóa của thư mục session. */
export const SESSIONS_DIR_KEY = SESSIONS_DIR_NAME

/** Khóa của file index. */
export const SESSION_INDEX_FILE_KEY = `${SESSIONS_DIR_NAME}/${SESSION_INDEX_FILE_NAME}`

/** Khóa của thư mục quarantine. */
export const QUARANTINE_DIR_KEY = QUARANTINE_DIR_NAME

/** Tiền tố khóa của một file session (đặt trước id). */
export const SESSION_FILE_KEY_PREFIX = `${SESSIONS_DIR_NAME}/`

/** Hậu tố file session. */
export const SESSION_FILE_EXTENSION = '.json'

// ─────────────────────────── Câu chữ an toàn cho IPC ───────────────────────────

/**
 * Các message dưới đây được trả về Renderer qua `Result.error.message` nên phải viết sẵn, tiếng
 * Việt, không chứa đường dẫn file, nội dung dữ liệu hay văn bản lỗi thô của hệ điều hành.
 */

/** Payload IPC sai hoặc dữ liệu không qua được validate. */
export const INVALID_INPUT_MESSAGE = 'Dữ liệu không hợp lệ.'

/** Nguồn gửi IPC không tin cậy — không tiết lộ thêm chi tiết. */
export const INVALID_REQUEST_MESSAGE = 'Yêu cầu không hợp lệ.'

/** Lỗi ngoài dự kiến; chi tiết nội bộ chỉ ghi log đã khử dữ liệu nhạy cảm. */
export const UNEXPECTED_ERROR_MESSAGE = 'Đã xảy ra lỗi không mong muốn. Vui lòng thử lại.'

/** Không đọc được dữ liệu đã lưu. */
export const STORAGE_READ_FAILED_MESSAGE =
    'Không đọc được dữ liệu đã lưu. Ứng dụng sẽ tiếp tục với dữ liệu an toàn.'

/** Không ghi được dữ liệu xuống đĩa (đầy đĩa, thiếu quyền...). */
export const STORAGE_WRITE_FAILED_MESSAGE =
    'Không ghi được dữ liệu xuống đĩa. Thay đổi hiện chỉ được giữ trong bộ nhớ.'

/** File thuộc phiên bản mới hơn nên bị khóa ghi. */
export const STORAGE_READ_ONLY_MESSAGE =
    'Dữ liệu được tạo bởi phiên bản mới hơn của ứng dụng nên tạm thời chỉ đọc.'

/** Không tìm thấy session hoặc tin nhắn tương ứng. */
export const STORAGE_NOT_FOUND_MESSAGE = 'Không tìm thấy dữ liệu tương ứng.'

/** Vượt giới hạn số lượng/kích thước đã định. */
export const STORAGE_LIMIT_EXCEEDED_MESSAGE =
    'Dữ liệu đã chạm giới hạn cho phép. Hãy tạo cuộc trò chuyện mới hoặc rút ngắn nội dung.'

/** Không tìm thấy session theo id (F5). */
export const SESSION_NOT_FOUND_MESSAGE = 'Không tìm thấy session này.'

/** Đã chạm số session tối đa (F5). */
export const SESSION_LIMIT_REACHED_MESSAGE =
    'Đã đạt số session tối đa. Hãy xóa bớt session trước khi tạo mới.'

/** Tiêu đề không hợp lệ sau khi làm sạch (F5). */
export const INVALID_TITLE_MESSAGE = 'Tiêu đề session không hợp lệ.'
