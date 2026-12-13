import axios, { type AxiosRequestConfig } from 'axios'
import { classifyRequestError, type TransportFailure } from './nvidia.errors'
import {
    NVIDIA_AUTHORIZATION_HEADER,
    NVIDIA_AUTHORIZATION_SCHEME,
    NVIDIA_BASE_URL,
    NVIDIA_CHAT_COMPLETIONS_PATH,
    NVIDIA_MAX_RESPONSE_BYTES
} from './nvidia.constants'

/** Kết quả một lần POST: hoặc dữ liệu JSON, hoặc mô tả thất bại đã khử secret. */
export type ChatTransportOutcome =
    { ok: true; data: unknown } | { ok: false; failure: TransportFailure }

/** Một yêu cầu gửi tới NVIDIA. `apiKey` không bao giờ rời khỏi lời gọi này. */
export interface TransportRequest {
    /** Body JSON đã dựng (không chứa key). */
    body: unknown
    /** API Key chỉ được dùng để dựng header của chính yêu cầu này. */
    apiKey: string
    /** Timeout riêng của yêu cầu (ms). */
    timeoutMs: number
}

/** Tầng HTTP tối thiểu mà provider cần; tách ra để test không cần mạng. */
export interface ChatTransport {
    /** Gửi một POST tới `/chat/completions`, không bao giờ ném lỗi. */
    postChat(request: TransportRequest): Promise<ChatTransportOutcome>
}

/** Chữ ký của hàm gửi thô; khớp với `axios.post` để test có thể thay bằng bản giả. */
export type ChatRequestSender = (
    url: string,
    body: unknown,
    config: AxiosRequestConfig
) => Promise<{ data: unknown }>

/** Bản gửi thật bằng Axios (Axios chỉ tồn tại ở Main). */
const defaultSender: ChatRequestSender = (url, body, config) => axios.post(url, body, config)

/**
 * createNvidiaTransport
 *
 * Chức năng chính: tạo tầng HTTP của NVIDIA, nơi DUY NHẤT dựng header `Authorization`.
 *
 * Bất biến bảo mật:
 * - Key được truyền vào từng lời gọi và chỉ xuất hiện trong header của request đó; không ghi vào
 *   `axios.defaults`, không lưu vào instance, không cache.
 * - Mọi lỗi bị bắt TẠI ĐÂY và chuyển thành `TransportFailure`; object lỗi gốc của Axios (chứa
 *   `config.headers`) bị bỏ ngay, không rethrow, không log.
 * - Có timeout và giới hạn kích thước phản hồi.
 *
 * @param send Hàm gửi thô, mặc định là `axios.post`; test truyền bản giả.
 * @returns Tầng HTTP dùng cho provider.
 *
 * @example
 * ```ts
 * const transport = createNvidiaTransport()
 * const outcome = await transport.postChat({ body, apiKey, timeoutMs: 120_000 })
 * ```
 */
export function createNvidiaTransport(send: ChatRequestSender = defaultSender): ChatTransport {
    return {
        async postChat({ body, apiKey, timeoutMs }): Promise<ChatTransportOutcome> {
            try {
                const response = await send(
                    `${NVIDIA_BASE_URL}${NVIDIA_CHAT_COMPLETIONS_PATH}`,
                    body,
                    {
                        headers: {
                            [NVIDIA_AUTHORIZATION_HEADER]: `${NVIDIA_AUTHORIZATION_SCHEME} ${apiKey}`,
                            'Content-Type': 'application/json',
                            Accept: 'application/json'
                        },
                        timeout: timeoutMs,
                        maxContentLength: NVIDIA_MAX_RESPONSE_BYTES,
                        maxBodyLength: NVIDIA_MAX_RESPONSE_BYTES,
                        responseType: 'json'
                    }
                )

                return { ok: true, data: response.data }
            } catch (error: unknown) {
                return { ok: false, failure: classifyRequestError(error) }
            }
        }
    }
}
