import type { StorageNoticeKind } from '@/shared/types/storage'

/** Nội dung hiển thị của một thông báo lưu trữ. */
export interface StorageNoticeCopy {
    /** Tiêu đề ngắn. */
    title: string
    /** Mô tả một câu, nói người dùng nên làm gì (nếu cần). */
    description: string
}

/**
 * Toàn bộ câu chữ của banner lưu trữ (F4).
 *
 * Theo `design-system/SKILL.md` §9: tiếng Việt, không lộ đường dẫn file, không có văn bản lỗi thô.
 */
export const STORAGE_MESSAGES = {
    /** Nhãn vùng thông báo cho screen reader. */
    bannerRegionLabel: 'Thông báo lưu trữ',
    /** Nhãn nút đóng một thông báo (icon-only nên cần aria-label). */
    dismissAction: 'Đóng thông báo',

    /** Câu chữ theo từng loại thông báo. */
    notice: {
        DATA_RECOVERED: {
            title: 'Đã phục hồi dữ liệu',
            description:
                'Dữ liệu của phiên bản trước đã được chuyển sang định dạng hiện tại; bản gốc vẫn được giữ lại an toàn.'
        },
        DATA_QUARANTINED: {
            title: 'Dữ liệu hỏng đã được cách ly',
            description:
                'Một phần dữ liệu không đọc được nên đã được chuyển sang vùng cách ly thay vì xóa. Ứng dụng tiếp tục với phần dữ liệu còn tốt.'
        },
        INDEX_REBUILT: {
            title: 'Đã dựng lại danh sách session',
            description:
                'Danh sách session được xây lại từ các file trò chuyện đã lưu trên máy này.'
        },
        NEWER_VERSION_READ_ONLY: {
            title: 'Dữ liệu thuộc phiên bản mới hơn',
            description:
                'Ứng dụng không đọc và không ghi đè dữ liệu này để tránh mất dữ liệu của phiên bản mới hơn.'
        },
        WRITE_FAILING: {
            title: 'Không ghi được xuống đĩa',
            description:
                'Thay đổi hiện chỉ được giữ trong bộ nhớ. Hãy kiểm tra dung lượng đĩa và quyền ghi rồi thử lại.'
        },
        PREFERENCES_RESET: {
            title: 'Đã đưa cài đặt về mặc định',
            description:
                'File cài đặt bị hỏng nên đã được cách ly và thay bằng giá trị mặc định của ứng dụng.'
        }
    } satisfies Record<StorageNoticeKind, StorageNoticeCopy>,

    /** Trạng thái chỉ đọc (hiển thị thường trực, không đóng được). */
    readOnly: {
        title: 'Chế độ chỉ đọc',
        description:
            'Dữ liệu trên máy được tạo bởi phiên bản mới hơn của ứng dụng nên hiện không thể lưu thay đổi.'
    } satisfies StorageNoticeCopy,

    /** Trạng thái ghi đang lỗi (hiển thị thường trực, không đóng được). */
    writeFailing: {
        title: 'Không ghi được dữ liệu',
        description:
            'Ứng dụng chưa ghi được thay đổi xuống đĩa. Dữ liệu của phiên này vẫn được giữ trong bộ nhớ.'
    } satisfies StorageNoticeCopy
} as const
