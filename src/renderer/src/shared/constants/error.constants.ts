/**
 * Câu chữ cho error boundary và thông báo lỗi Renderer (F8, A2).
 *
 * Không bao giờ chứa stack/message kỹ thuật; chỉ có mã lỗi ngắn để người dùng đối chiếu với log.
 */

/** Câu chữ của fallback/error toast. */
export const ERROR_MESSAGES = {
    /** Tiêu đề khi cả giao diện lỗi. */
    appTitle: 'Ứng dụng gặp lỗi',
    /** Mô tả khi cả giao diện lỗi. */
    appDescription:
        'Đã xảy ra lỗi không mong muốn khi hiển thị giao diện. Bạn có thể tải lại; dữ liệu trò chuyện vẫn được giữ nguyên.',
    /** Tiêu đề khi một vùng nội dung lỗi. */
    panelTitle: 'Không hiển thị được phần này',
    /** Mô tả khi một vùng nội dung lỗi. */
    panelDescription: 'Phần nội dung này gặp lỗi nhưng các phần khác của ứng dụng vẫn dùng được.',
    /** Nhãn mã lỗi. */
    errorIdLabel: 'Mã lỗi',
    /** Nút sao chép mã lỗi. */
    copyErrorId: 'Sao chép mã lỗi',
    /** Phản hồi sau khi sao chép mã lỗi. */
    copied: 'Đã sao chép mã lỗi',
    /** Phản hồi khi không sao chép được. */
    copyFailed: 'Không sao chép được mã lỗi',
    /** Nút tải lại toàn giao diện. */
    reload: 'Tải lại giao diện',
    /** Nút thử lại một vùng nội dung. */
    retry: 'Thử lại',
    /** Toast khi có lỗi nền. */
    genericToast: (errorId: string): string => `Đã xảy ra lỗi không mong muốn. Mã lỗi: ${errorId}`
} as const

/** Cửa sổ chống spam toast lỗi cho mỗi loại lỗi (ms). */
export const ERROR_TOAST_WINDOW_MS = 60_000
