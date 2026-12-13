import { STORAGE_LIMITS } from './storage.constants'

/**
 * Hằng số của tính năng quản lý session (F5) — dùng chung Main và Renderer.
 *
 * Mọi giới hạn đều kèm lý do; không có magic number rải trong code.
 */

/**
 * Tiêu đề mặc định của một session mới.
 *
 * Dùng chung cho Main (khi tạo session) và Renderer (khi hiển thị trạng thái mờ và khi áp dụng quy
 * tắc auto-title D5: chỉ auto-title khi tiêu đề đang đúng chuỗi này).
 */
export const DEFAULT_SESSION_TITLE = 'Cuộc trò chuyện mới'

/**
 * Độ dài tối đa của tiêu đề, tính theo GRAPHEME (đơn vị người dùng nhìn thấy).
 *
 * Lấy đúng giới hạn của F4 (`STORAGE_LIMITS.maxSessionTitleLength`) nhưng đo bằng grapheme để một
 * chữ có dấu tổ hợp không bị coi là nhiều ký tự. Vì F4 vẫn đo bằng UTF-16, validator còn kiểm tra
 * thêm giới hạn code unit (xem `sessionTitle.ts`) để không bao giờ đưa Main vào trạng thái ghi hỏng.
 */
export const SESSION_TITLE_MAX_GRAPHEMES = STORAGE_LIMITS.maxSessionTitleLength

/** Độ dài tối đa của chuỗi tiêu đề thô TRƯỚC khi làm sạch (chặn payload lớn trước khi xử lý). */
export const SESSION_TITLE_RAW_MAX_LENGTH = 1_000

/**
 * Số session tối đa.
 *
 * F4 không định nghĩa giới hạn; 500 session là mức thận trọng: sidebar vẫn mượt với vài trăm dòng,
 * index vẫn nhỏ, và người dùng có thể xóa bớt khi chạm trần.
 */
export const MAX_SESSIONS = 500

/**
 * Nhịp làm mới nhãn thời gian tương đối (ms).
 *
 * 60 giây: đủ để "5 phút trước" đổi đúng phút mà không tạo timer dày; nhãn chỉ là thông tin phụ.
 */
export const SESSION_RELATIVE_TIME_REFRESH_MS = 60_000

/** Ký tự ellipsis dùng khi cắt tiêu đề; một grapheme, không phải ba dấu chấm. */
export const TITLE_ELLIPSIS = '…'
