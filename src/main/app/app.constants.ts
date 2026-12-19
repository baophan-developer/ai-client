/**
 * Hằng số và câu chữ của tầng ứng dụng Main (F8).
 *
 * Chỉ số/giới hạn và câu chữ tiếng Việt cho dialog/menu; không chứa dữ liệu người dùng.
 */

/** Tên sản phẩm cuối cùng (đã chốt với chủ dự án ở gate F8). */
export const PRODUCT_NAME = 'MintCode Agent'

/** Reverse-DNS app id dùng cho Windows AppUserModelId và bộ cài. */
export const APP_ID = 'com.mintcode.agent'

/** Tên file thực thi trên Windows/Linux. */
export const EXECUTABLE_NAME = 'mintcode-agent'

/** Hậu tố thư mục dữ liệu cho bản chạy dev (không bao giờ đụng dữ liệu thật). */
export const DEV_USER_DATA_SUFFIX = '-dev'

/** Kích thước tối thiểu của cửa sổ: đủ cho sidebar 260px + vùng chat + Cài đặt. */
export const WINDOW_MIN_WIDTH = 960
export const WINDOW_MIN_HEIGHT = 600

/** Kích thước mặc định khi chưa có window-state (căn giữa màn hình chính). */
export const WINDOW_DEFAULT_WIDTH = 1280
export const WINDOW_DEFAULT_HEIGHT = 820

/** Debounce ghi window-state (ms). */
export const WINDOW_STATE_WRITE_DEBOUNCE_MS = 400

/** File và phiên bản schema window-state (file riêng, không đụng F4). */
export const WINDOW_STATE_FILE_KEY = 'window-state.json'
export const WINDOW_STATE_SCHEMA_VERSION = 1

/** Màu nền cửa sổ theo theme đã lưu, tránh nháy trắng trước frame đầu. */
export const WINDOW_BACKGROUND_COLORS = { light: '#f8f9ff', navy: '#0b1f33' } as const

/** Trần thời gian một bước dọn dẹp khi lỗi nghiêm trọng / thoát app (ms). */
export const QUIT_STEP_TIMEOUT_MS = 5_000

/** Số lần tải lại Renderer tối đa trong `RENDERER_RELOAD_WINDOW_MS`. */
export const RENDERER_RELOAD_LIMIT = 3
export const RENDERER_RELOAD_WINDOW_MS = 10 * 60 * 1_000

/** Ngưỡng unhandled rejection trong một cửa sổ thời gian để hiện thông báo (A2). */
export const UNHANDLED_REJECTION_THRESHOLD = 5
export const UNHANDLED_REJECTION_WINDOW_MS = 60_000

/** Giới hạn file log: 1 MB/file, giữ 3 file (tổng ≈ 3 MB). */
export const LOG_MAX_FILE_BYTES = 1_048_576
export const LOG_MAX_FILES = 3

/** Rate limit cho báo lỗi Renderer: tối đa 20 báo cáo / 60 giây. */
export const DIAGNOSTICS_RATE_LIMIT = 20
export const DIAGNOSTICS_RATE_WINDOW_MS = 60_000

/** Thư mục con chứa log trong `userData`. */
export const LOGS_DIRECTORY_NAME = 'logs'

/** Câu chữ dialog/menu của F8 (tiếng Việt, không chứa chi tiết kỹ thuật). */
export const APP_MESSAGES = {
    /** Tiêu đề dialog lỗi nghiêm trọng. */
    fatalTitle: `${PRODUCT_NAME} gặp lỗi`,
    /** Nội dung dialog lỗi nghiêm trọng (kèm mã lỗi do code ghép). */
    fatalMessage:
        'Ứng dụng gặp lỗi không mong muốn và cần đóng lại. Dữ liệu đã lưu sẽ được giữ nguyên.',
    /** Nhãn nút mở lại ứng dụng. */
    restart: 'Mở lại ứng dụng',
    /** Nhãn nút thoát. */
    quit: 'Thoát',
    /** Tiêu đề dialog Renderer gặp sự cố. */
    rendererCrashTitle: 'Giao diện gặp sự cố',
    /** Nội dung dialog Renderer gặp sự cố. */
    rendererCrashMessage:
        'Giao diện đã dừng đột ngột. Bạn có thể tải lại giao diện; dữ liệu trò chuyện vẫn được giữ.',
    /** Tiêu đề dialog Renderer không phản hồi. */
    unresponsiveTitle: 'Giao diện không phản hồi',
    /** Nội dung dialog Renderer không phản hồi. */
    unresponsiveMessage: 'Giao diện đang bận quá lâu. Bạn có thể chờ thêm hoặc tải lại giao diện.',
    /** Nhãn nút tải lại giao diện. */
    reload: 'Tải lại giao diện',
    /** Nhãn nút chờ thêm. */
    wait: 'Chờ thêm',
    /** Tiêu đề dialog không tải được giao diện. */
    loadFailedTitle: 'Không tải được giao diện',
    /** Nội dung dialog không tải được giao diện. */
    loadFailedMessage: 'Ứng dụng không tải được giao diện. Hãy thử tải lại hoặc thoát ứng dụng.',
    /** Thông báo lỗi phần mềm lặp lại (unhandled rejection). */
    repeatedErrorTitle: 'Có lỗi lặp lại',
    /** Nội dung cảnh báo lỗi lặp lại. */
    repeatedErrorMessage:
        'Ứng dụng đã gặp vài lỗi liên tiếp nhưng vẫn tiếp tục chạy. Nếu sự cố lặp lại, hãy mở thư mục nhật ký để kiểm tra.',
    /** Nhãn nút mở thư mục nhật ký. */
    openLogs: 'Mở thư mục nhật ký',
    /** Nhãn đóng dialog cảnh báo. */
    dismiss: 'Đóng',
    /** Tiêu đề menu About. */
    aboutTitle: `Giới thiệu ${PRODUCT_NAME}`,
    /** Nhãn "bản phát triển" trong About. */
    developmentBuild: 'Bản phát triển (không dùng dữ liệu thật)',
    /** Ghi chú giấy phép trong About. */
    licensesNote: 'Giấy phép của các thành phần đi kèm nằm trong thư mục ứng dụng (LICENSES).',
    /** Menu: tên ứng dụng (macOS). */
    menuApp: PRODUCT_NAME,
    /** Menu File/Edit/View/Window/Help + item. */
    menuFile: 'Tệp',
    menuNewSession: 'Session mới',
    menuOpenWorkspace: 'Mở thư mục làm việc…',
    menuCloseWorkspace: 'Đóng thư mục làm việc',
    menuSettings: 'Cài đặt…',
    menuQuit: `Thoát ${PRODUCT_NAME}`,
    menuEdit: 'Sửa',
    menuEditUndo: 'Hoàn tác',
    menuEditRedo: 'Làm lại',
    menuEditCut: 'Cắt',
    menuEditCopy: 'Sao chép',
    menuEditPaste: 'Dán',
    menuEditSelectAll: 'Chọn tất cả',
    menuView: 'Hiển thị',
    menuViewReload: 'Tải lại',
    menuViewDevTools: 'Công cụ nhà phát triển',
    menuViewZoomIn: 'Phóng to',
    menuViewZoomOut: 'Thu nhỏ',
    menuViewZoomReset: 'Cỡ mặc định',
    menuWindow: 'Cửa sổ',
    menuWindowMinimize: 'Thu nhỏ',
    menuWindowClose: 'Đóng',
    menuHelp: 'Trợ giúp',
    menuHelpLogs: 'Mở thư mục nhật ký',
    menuHelpAbout: `Giới thiệu ${PRODUCT_NAME}`,
    menuStop: 'Dừng tạo câu trả lời',
    menuFocusComposer: 'Chuyển tới ô soạn tin nhắn',
    menuPrevSession: 'Session trước',
    menuNextSession: 'Session tiếp theo',
    /** Bản phát triển hiển thị trong About. */
    menuDeveloperTools: 'Công cụ nhà phát triển'
} as const

/** Phím tắt cố định của các mục menu workspace (không nằm trong command allowlist F8). */
export const WORKSPACE_MENU_SHORTCUTS = {
    open: 'CmdOrCtrl+O'
} as const
