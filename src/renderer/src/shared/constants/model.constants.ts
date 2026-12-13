/**
 * Model duy nhất mà app này hỗ trợ (xem `.agent/plans/plan.md` §3).
 *
 * Chỉ có MỘT model, không có UI chọn model. Mọi nơi cần tên model đều đọc từ đây để không
 * lệch nhau giữa header, Settings và các feature sau này.
 */

/** ID model gửi lên NVIDIA API. */
export const MODEL_ID = 'nvidia/nemotron-3-ultra-550b-a55b'

/** Tên ngắn của model dùng trong UI (không dùng làm ID gọi API). */
export const MODEL_DISPLAY_NAME = 'Nemotron 3 Ultra'
