/**
 * Hằng số của hợp đồng API Key, dùng chung cho validator ở Main và ở Renderer.
 *
 * Giữ luật validate ở MỘT nơi để form và IPC handler không bao giờ lệch nhau.
 */

/**
 * Độ dài tối đa của API Key (ký tự, sau khi trim).
 *
 * Chọn 512: rộng rãi cho mọi định dạng key của nhà cung cấp (NVIDIA key hiện tại dài dưới 100
 * ký tự) nhưng vẫn chặn payload rác/DoS. Không suy ra từ định dạng key thật vì định dạng chưa
 * được xác nhận trong tài liệu chính thức.
 */
export const MAX_API_KEY_LENGTH = 512

/**
 * Luật ký tự chung, KHÔNG gắn với nhà cung cấp nào: chấp nhận mọi ký tự in được nhưng cấm
 * khoảng trắng (`\s`, gồm tab và non-breaking space) và ký tự điều khiển (C0 0x00–0x1F, DEL,
 * C1 0x7F–0x9F).
 *
 * Vì sao cấm: khoảng trắng/control char làm hỏng header `Authorization` ở F2 và gần như chắc
 * chắn là lỗi copy-paste. Không áp prefix (ví dụ `nvapi-`) vì định dạng key chưa được xác nhận.
 */
// eslint-disable-next-line no-control-regex -- việc cấm ký tự điều khiển chính là mục đích của luật này.
export const API_KEY_PATTERN = /^[^\s\u0000-\u001F\u007F-\u009F]+$/
