/**
 * Thời gian và câu chữ của feature Chat (F6).
 *
 * UI copy tiếng Việt tập trung một chỗ theo `design-system` §9; không có câu chữ rải trong component.
 */

import {
    ATTACHMENT_ERROR_MESSAGES,
    type AttachmentErrorCode
} from '@/shared/constants/attachments.constants'

/** Gộp cập nhật streaming để mỗi khung hình chỉ render tối đa một lần (ms). */
export const CHAT_STORE_THROTTLE_MS = 16

/** Số session giữ tin nhắn đã tải trong bộ nhớ; quá số này sẽ được tải lại khi cần. */
export const MAX_LOADED_SESSIONS = 5

/** Khoảng cách (px) tới đáy mà vẫn coi là "đang bám đáy". */
export const SCROLL_BOTTOM_THRESHOLD_PX = 80

/** Số dòng tối đa của textarea trước khi cuộn. */
export const MAX_COMPOSER_ROWS = 8

/** Câu chữ của chat. */
export const CHAT_MESSAGES = {
    /** Vai trò người dùng. */
    userRole: 'Bạn',
    /** Vai trò trợ lý. */
    assistantRole: 'AI',
    /** Trạng thái đang tải tin nhắn. */
    loading: 'Đang tải cuộc trò chuyện…',
    /** Tiêu đề khi tải tin nhắn lỗi. */
    loadErrorTitle: 'Không tải được cuộc trò chuyện',
    /** Nút thử tải lại. */
    retryLoad: 'Thử lại',
    /** Session không còn tồn tại. */
    sessionNotFound: 'Session này không còn tồn tại.',
    /** Chưa chọn session. */
    noSessionTitle: 'Chưa có session nào đang mở',
    /** Mô tả khi chưa chọn session. */
    noSessionDescription: 'Chọn một session trong danh sách hoặc tạo session mới để bắt đầu.',
    /** Tiêu đề trạng thái rỗng của session chưa có tin nhắn. */
    emptyTitle: 'Bắt đầu cuộc trò chuyện',
    /** Mô tả trạng thái rỗng. */
    emptyDescription: 'Nhập tin nhắn bên dưới để hỏi AI về bất cứ điều gì.',
    /** Chưa cấu hình API Key. */
    noKeyTitle: 'Chưa kết nối API Key',
    /** Mô tả khi chưa có API Key. */
    noKeyDescription: 'Thêm NVIDIA API Key trong Cài đặt để bắt đầu trò chuyện.',
    /** Thiếu kho mã hóa an toàn. */
    secureStorageTitle: 'Thiếu kho mã hóa an toàn',
    /** Mô tả khi thiếu kho mã hóa. */
    secureStorageDescription: 'Ứng dụng không thể lưu API Key an toàn trên máy này.',
    /** Nhãn nút mở Cài đặt từ trạng thái chặn. */
    openSettings: 'Mở Cài đặt',
    /** Ghi chú khi kho chỉ đọc. */
    readOnlyNote: 'Dữ liệu đang ở chế độ chỉ đọc nên không thể gửi tin nhắn.',
    /** Ghi chú khi lần ghi gần nhất thất bại. */
    writeFailingNote: 'Không ghi được dữ liệu xuống đĩa nên chưa thể gửi tin nhắn.',
    /** Nhãn ô nhập. */
    inputLabel: 'Nội dung tin nhắn',
    /** Placeholder ô nhập. */
    inputPlaceholder: 'Nhập tin nhắn…',
    /** Lỗi khi ô nhập rỗng. */
    emptyInput: 'Hãy nhập nội dung tin nhắn.',
    /** Gợi ý phím tắt dưới ô nhập. */
    inputHint: 'Enter để gửi · Shift+Enter xuống dòng',
    /** Nút gửi. */
    send: 'Gửi tin nhắn',
    /** Nút dừng khi đang stream. */
    stop: 'Dừng tạo câu trả lời',
    /** Bộ đếm ký tự gần giới hạn. */
    lengthCounter: (length: number, max: number): string =>
        `${length.toLocaleString('vi-VN')}/${max.toLocaleString('vi-VN')} ký tự`,
    /** Lỗi khi vượt giới hạn ký tự. */
    tooLong: (max: number): string => `Tin nhắn tối đa ${max.toLocaleString('vi-VN')} ký tự.`,
    /** Nhãn vùng tin nhắn cho screen reader. */
    messageListLabel: 'Cuộc trò chuyện',
    /** Trạng thái ẩn thông báo cho screen reader khi bắt đầu trả lời. */
    announcingStart: 'AI đang trả lời.',
    /** Trạng thái ẩn khi trả lời xong. */
    announcingDone: 'AI đã trả lời xong.',
    /** Nút cuộn xuống tin mới nhất. */
    scrollToLatest: 'Cuộn xuống tin mới nhất',
    /** Chỉ báo session đang tạo câu trả lời (sidebar). */
    generatingIndicator: 'Đang tạo phản hồi',
    /** Tiêu đề phần suy luận khi đang suy nghĩ. */
    thinkingActive: 'Đang suy nghĩ…',
    /** Tiêu đề phần suy luận khi đã xong. */
    thinkingDone: 'Đã suy nghĩ',
    /** Nhãn (aria-label) cho nút mở/đóng phần suy luận. */
    thinkingToggle: 'Hiện hoặc ẩn phần suy nghĩ',
    /** Ghi chú khi câu trả lời hoàn tất nhưng rỗng. */
    emptyAnswerNote:
        'Câu trả lời không có nội dung. Có thể do giới hạn Max tokens hoặc chế độ Thinking; hãy tăng Max tokens hoặc tắt Thinking rồi thử lại.',
    /** Ghi chú khi lịch sử bị cắt bớt. */
    historyTruncatedNote: 'Một phần hội thoại cũ không được gửi đi vì vượt giới hạn.',
    /** Nút thử lại câu trả lời lỗi/đã dừng. */
    retry: 'Thử lại',
    /** Nhãn trạng thái câu trả lời bị dừng. */
    interrupted: 'Đã dừng',
    /** Dấu hiệu đang stream. */
    streamingLabel: 'Đang tạo phản hồi',
    /** Nhãn trạng thái khi AI đang trả lời. */
    statusStreaming: 'Đang trả lời',
    /** Nhãn trạng thái khi sẵn sàng. */
    statusReady: 'Sẵn sàng',
    /** Nhãn đóng ghi chú. */
    dismissNote: 'Đóng ghi chú'
} as const

/**
 * chatErrorMessage
 *
 * Chức năng chính: map mã lỗi ổn định sang câu chữ người dùng cho banner tin nhắn.
 *
 * @param code Mã lỗi từ `AppError`.
 * @returns Câu chữ an toàn (không chứa chi tiết nội bộ).
 */
export function chatErrorMessage(code: string): string {
    switch (code) {
        case 'NOT_CONFIGURED':
            return 'Chưa cấu hình NVIDIA API Key. Thêm key trong Cài đặt rồi thử lại.'
        case 'SECURE_STORAGE_UNAVAILABLE':
            return 'Không có kho lưu trữ an toàn nên không thể dùng API Key trên máy này.'
        case 'AUTH_FAILED':
            return 'API Key không hợp lệ hoặc đã bị thu hồi. Kiểm tra lại key trong Cài đặt.'
        case 'FORBIDDEN':
            return 'API Key không có quyền gọi model này. Kiểm tra quyền của key.'
        case 'QUOTA_EXCEEDED':
            return 'Tài khoản NVIDIA đã hết hạn mức sử dụng.'
        case 'RATE_LIMITED':
            return 'Đã chạm giới hạn số yêu cầu. Chờ một lát rồi thử lại.'
        case 'NETWORK_ERROR':
            return 'Không kết nối được NVIDIA API. Kiểm tra mạng rồi thử lại.'
        case 'TIMEOUT':
            return 'NVIDIA API phản hồi quá lâu nên câu trả lời đã dừng. Hãy thử lại.'
        case 'SERVER_ERROR':
            return 'Máy chủ NVIDIA API đang lỗi. Thử lại sau ít phút.'
        case 'BAD_REQUEST':
            return 'NVIDIA API từ chối yêu cầu. Kiểm tra lại thiết lập sinh nội dung.'
        case 'RESPONSE_PARSE_ERROR':
            return 'Không đọc được phản hồi của NVIDIA API. Thử lại.'
        case 'STORAGE_READ_ONLY':
            return 'Dữ liệu đang ở chế độ chỉ đọc nên không thể lưu tin nhắn.'
        case 'STORAGE_WRITE_FAILED':
            return 'Không ghi được dữ liệu xuống đĩa. Thử lại sau.'
        case 'SESSION_BUSY':
            return 'Session này đang tạo câu trả lời. Hãy dừng câu trả lời hiện tại trước.'
        case 'NOTHING_TO_RETRY':
            return 'Không có câu trả lời lỗi hoặc đã dừng để thử lại.'
        case 'TOO_MANY_STREAMS':
            return 'Đang có quá nhiều câu trả lời cùng lúc. Chờ một câu trả lời kết thúc.'
        case 'SESSION_NOT_FOUND':
            return 'Session này không còn tồn tại.'
        default:
            return (
                ATTACHMENT_ERROR_MESSAGES[code as AttachmentErrorCode] ??
                'Đã xảy ra lỗi không mong muốn. Vui lòng thử lại.'
            )
    }
}

/** Mã lỗi nên hiển thị kèm liên kết tới Cài đặt để kiểm tra API Key. */
export const CREDENTIAL_ERROR_CODES: readonly string[] = [
    'NOT_CONFIGURED',
    'SECURE_STORAGE_UNAVAILABLE',
    'AUTH_FAILED',
    'FORBIDDEN'
]
