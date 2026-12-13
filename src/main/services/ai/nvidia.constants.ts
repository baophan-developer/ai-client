/**
 * Toàn bộ giá trị đặc thù của NVIDIA API được gom về MỘT module này.
 *
 * Không nơi nào khác trong code được hardcode URL, tên header, timeout hay tham số mẫu của nhà
 * cung cấp. Mỗi hằng số đều ghi rõ nguồn (`source:`) hoặc `UNVERIFIED` để lần sau còn biết chỗ
 * phải kiểm chứng lại.
 */

/**
 * Base URL của endpoint hosted.
 *
 * source: OpenAPI của model, `servers[0].url` —
 * https://docs.api.nvidia.com/nim/reference/nvidia-nemotron-3-ultra-550b-a55b-infer
 */
export const NVIDIA_BASE_URL = 'https://integrate.api.nvidia.com/v1'

/** Đường dẫn chat completions (OpenAI-compatible), nối sau `NVIDIA_BASE_URL`. */
export const NVIDIA_CHAT_COMPLETIONS_PATH = '/chat/completions'

/**
 * Tên header xác thực.
 *
 * source: OpenAPI `components.securitySchemes.Token` khai báo `type: http, scheme: bearer`, và
 * snippet curl chính thức gửi `Authorization: Bearer $NVIDIA_API_KEY`.
 */
export const NVIDIA_AUTHORIZATION_HEADER = 'Authorization'

/** Tiền tố của giá trị header xác thực (xem nguồn ở `NVIDIA_AUTHORIZATION_HEADER`). */
export const NVIDIA_AUTHORIZATION_SCHEME = 'Bearer'

/**
 * Timeout của một yêu cầu chat không streaming (ms).
 *
 * Chọn 120.000: phản hồi có suy luận đầy đủ với `max_tokens` 32768 có thể rất lâu. Mốc này trùng
 * với timeout mà tài liệu NVIDIA dùng trong ví dụ client (NeMo Curator, `timeout=120`).
 * UNVERIFIED ở chỗ đây không phải giới hạn do API công bố.
 */
export const NVIDIA_REQUEST_TIMEOUT_MS = 120_000

/**
 * Timeout của "Kiểm tra" kết nối (ms).
 *
 * Yêu cầu kiểm tra tắt suy luận và chỉ sinh vài token nên phải trả lời rất nhanh; chờ lâu hơn chỉ
 * làm người dùng sốt ruột.
 */
export const NVIDIA_CONNECTION_CHECK_TIMEOUT_MS = 30_000

/**
 * Kích thước tối đa (byte) của body phản hồi mà client chấp nhận đọc.
 *
 * Giới hạn phòng thủ: một phản hồi 32768 token vẫn chỉ vài trăm KB, nên 4 MiB là rộng rãi nhưng
 * vẫn chặn được phản hồi bất thường. UNVERIFIED ở chỗ con số này do app chọn, không do API.
 */
export const NVIDIA_MAX_RESPONSE_BYTES = 4 * 1024 * 1024

/**
 * Prompt tối giản cho "Kiểm tra" kết nối.
 *
 * Cố tình ngắn: mục đích chỉ là xác nhận key + kết nối + model đều dùng được, không tạo nội dung
 * có nghĩa. Chi phí mỗi lần kiểm tra xấp xỉ vài chục token (xem báo cáo F2).
 */
export const CONNECTION_CHECK_PROMPT = 'Reply with the single word: OK'

/** `max_tokens` của yêu cầu kiểm tra (nhỏ nhất có thể mà vẫn trả về nội dung). */
export const CONNECTION_CHECK_MAX_TOKENS = 16

/** `temperature` của yêu cầu kiểm tra; phải lớn hơn 0 theo ràng buộc của API. */
export const CONNECTION_CHECK_TEMPERATURE = 0.2

/** `top_p` của yêu cầu kiểm tra, lấy theo giá trị mẫu chính thức của model. */
export const CONNECTION_CHECK_TOP_P = 0.95

/**
 * Độ dài tối đa của `finish_reason` được chuyển tiếp cho Renderer.
 *
 * Đây là dữ liệu do server trả về nên vẫn phải cắt ngắn trước khi rời Main, dù thực tế chỉ là
 * `stop` hoặc `length`.
 */
export const MAX_FINISH_REASON_LENGTH = 64

/**
 * Chuỗi kết thúc stream.
 *
 * source: OpenAPI của model, mô tả `ChatRequest.stream` —
 * "JSON responses are prefixed by `data: ` ... with the stream terminated by a `data: [DONE]`
 * message" —
 * https://docs.api.nvidia.com/nim/reference/nvidia-nemotron-3-ultra-550b-a55b-infer
 */
export const NVIDIA_STREAM_TERMINATOR = '[DONE]'

/**
 * Số ký tự tối đa của MỘT sự kiện SSE trước khi coi stream là bất thường.
 *
 * UNVERIFIED: con số do app chọn, không do API công bố. Một chunk thật chỉ vài chục byte; 256 KiB
 * rộng gấp hàng nghìn lần nhưng vẫn chặn được server gửi một dòng khổng lồ.
 */
export const NVIDIA_STREAM_MAX_EVENT_CHARACTERS = 256 * 1024

/**
 * Thời gian tối đa chờ phản hồi BẮT ĐẦU (nhận được header) của một yêu cầu streaming (ms).
 *
 * UNVERIFIED: không phải giới hạn do API công bố. Prefill một prompt lớn có thể lâu, nên 60s là
 * mức chờ hợp lý trước khi báo `TIMEOUT`.
 */
export const NVIDIA_STREAM_RESPONSE_TIMEOUT_MS = 60_000

/**
 * Thời gian tối đa KHÔNG nhận được byte nào giữa stream (ms) trước khi báo `TIMEOUT`.
 *
 * UNVERIFIED: tài liệu không nói endpoint có thể im lặng bao lâu. 90s đủ rộng cho khoảng nghỉ giữa
 * các chunk (kể cả khi model đang suy luận) nhưng vẫn phát hiện được kết nối treo.
 */
export const NVIDIA_STREAM_IDLE_TIMEOUT_MS = 90_000

/**
 * Tổng thời gian tối đa của một stream (ms) — chặn stream "sống" mãi không kết thúc.
 *
 * UNVERIFIED: do app chọn. 15 phút lớn hơn thời gian sinh tối đa hợp lý của `max_tokens` 32768.
 */
export const NVIDIA_STREAM_MAX_DURATION_MS = 15 * 60_000

/**
 * Tổng số byte thô tối đa đọc từ một stream (byte).
 *
 * Giới hạn phòng thủ để một stream lỗi không nuốt hết bộ nhớ; 4 MiB lớn hơn nhiều so với văn bản
 * của 32768 token. UNVERIFIED ở chỗ đây là chính sách của app.
 */
export const NVIDIA_STREAM_MAX_TOTAL_BYTES = 4 * 1024 * 1024

/**
 * Số sự kiện hỏng LIÊN TIẾP được bỏ qua trước khi coi cả stream là hỏng.
 *
 * Chính sách của app: một sự kiện hỏng đơn lẻ (JSON lỗi, thiếu trường) bị bỏ qua và đếm; vượt
 * ngưỡng này thì dừng stream với `RESPONSE_PARSE_ERROR` thay vì trả về câu trả lời thiếu chữ.
 */
export const NVIDIA_STREAM_MAX_CONSECUTIVE_MALFORMED = 5
