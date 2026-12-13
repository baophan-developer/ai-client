import axios, { type AxiosRequestConfig } from 'axios'
import { classifyRequestError, type TransportFailure } from './nvidia.errors'
import {
    NVIDIA_AUTHORIZATION_HEADER,
    NVIDIA_AUTHORIZATION_SCHEME,
    NVIDIA_BASE_URL,
    NVIDIA_CHAT_COMPLETIONS_PATH,
    NVIDIA_MAX_RESPONSE_BYTES,
    NVIDIA_STREAM_RESPONSE_TIMEOUT_MS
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

/** Một yêu cầu mở stream tới `/chat/completions`. `apiKey` không bao giờ rời lời gọi này. */
export interface StreamTransportRequest {
    /** Body JSON đã dựng với `stream: true` (không chứa key). */
    body: unknown
    /** API Key chỉ dùng để dựng header của chính yêu cầu này. */
    apiKey: string
    /** Signal của stream manager; hủy nó phải đóng luôn kết nối HTTP. */
    signal: AbortSignal
}

/** Một stream SSE đã mở. */
export interface StreamResponse {
    /** Các byte chunk theo đúng thứ tự server gửi. */
    chunks: AsyncIterable<Uint8Array>
    /** `Content-Type` (chữ thường) để phát hiện server không trả SSE; rỗng nếu không có. */
    contentType: string
    /** Đóng kết nối phía dưới; idempotent và không bao giờ ném. */
    destroy(): void
}

/** Kết quả mở stream: hoặc stream, hoặc mô tả thất bại đã khử secret. */
export type StreamTransportOutcome =
    { ok: true; response: StreamResponse } | { ok: false; failure: TransportFailure }

/** Tầng HTTP tối thiểu cho streaming; tách khỏi `ChatTransport` để F2 giữ nguyên. */
export interface ChatStreamTransport {
    /** Mở một POST streaming, không bao giờ ném lỗi. */
    postStream(request: StreamTransportRequest): Promise<StreamTransportOutcome>
}

/** Chữ ký của hàm gửi thô; khớp với `axios.post` để test có thể thay bằng bản giả. */
export type ChatRequestSender = (
    url: string,
    body: unknown,
    config: AxiosRequestConfig
) => Promise<{ data: unknown }>

/** Chữ ký của hàm gửi streaming thô; khớp với `axios.post` để test thay bằng bản giả. */
export type ChatStreamSender = (
    url: string,
    body: unknown,
    config: AxiosRequestConfig
) => Promise<{ data: unknown; headers?: unknown }>

/** Bản gửi thật bằng Axios (Axios chỉ tồn tại ở Main). */
const defaultSender: ChatRequestSender = (url, body, config) => axios.post(url, body, config)

/** Bản gửi streaming thật: `responseType: 'stream'` trả về một `Readable` của Node. */
const defaultStreamSender: ChatStreamSender = (url, body, config) => axios.post(url, body, config)

/** Nhận diện object không cần `as`. */
function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null
}

/** Cho biết một giá trị có phải async iterable of bytes hay không. */
function isAsyncIterable(value: unknown): value is AsyncIterable<Uint8Array> {
    if (!isRecord(value)) return false
    return typeof Reflect.get(value, Symbol.asyncIterator) === 'function'
}

/** Đọc `Content-Type` (chữ thường) từ header của Axios mà không giả định kiểu cụ thể. */
function readContentType(headers: unknown): string {
    if (!isRecord(headers)) return ''
    const value = Reflect.get(headers, 'content-type')
    return typeof value === 'string' ? value.toLowerCase() : ''
}

/** Đóng một stream Node (Readable) đang giữ kết nối; nuốt mọi lỗi vì đây là dọn dẹp. */
function destroyStream(value: unknown): void {
    if (!isRecord(value)) return
    const destroy = Reflect.get(value, 'destroy')
    if (typeof destroy !== 'function') return
    try {
        Reflect.apply(destroy, value, [])
    } catch {
        // Không cần báo: stream có thể đã đóng sẵn.
    }
}

/** Đóng body của một phản hồi lỗi (với `responseType: 'stream'` nó cũng là stream). */
function destroyErrorBody(error: unknown): void {
    if (!isRecord(error)) return
    const response = Reflect.get(error, 'response')
    if (!isRecord(response)) return
    destroyStream(Reflect.get(response, 'data'))
}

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
 * Phần streaming (`postStream`) có thêm các bất biến riêng:
 * - Chờ header bằng bộ đếm của app (`NVIDIA_STREAM_RESPONSE_TIMEOUT_MS`) thay vì `timeout` của
 *   Axios: `timeout` của Axios với stream dễ cắt giữa lúc model đang trả lời.
 * - Phản hồi lỗi (4xx/5xx) cũng đến dưới dạng stream; body của nó bị hủy ngay, không đọc, không
 *   chuyển tiếp — chỉ trạng thái HTTP đi vào `TransportFailure`.
 * - `destroy` luôn đóng `Readable` bên dưới để kết nối thật sự đóng khi hủy.
 *
 * @param send Hàm gửi thô, mặc định là `axios.post`; test truyền bản giả.
 * @param sendStream Hàm gửi streaming thô, mặc định là `axios.post`; test truyền bản giả.
 * @returns Tầng HTTP dùng cho provider (thường và streaming).
 *
 * @example
 * ```ts
 * const transport = createNvidiaTransport()
 * const outcome = await transport.postChat({ body, apiKey, timeoutMs: 120_000 })
 * ```
 */
export function createNvidiaTransport(
    send: ChatRequestSender = defaultSender,
    sendStream: ChatStreamSender = defaultStreamSender
): ChatTransport & ChatStreamTransport {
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
        },

        async postStream({ body, apiKey, signal }): Promise<StreamTransportOutcome> {
            if (signal.aborted) {
                return { ok: false, failure: { kind: 'network', code: 'ERR_CANCELED' } }
            }

            // Controller nội bộ để có thể đóng yêu cầu khi hết thời gian chờ header. Signal của
            // manager được nối vào đây, không thay thế: manager vẫn là nơi duy nhất quyết định hủy.
            const controller = new AbortController()
            const forwardAbort = (): void => controller.abort()
            signal.addEventListener('abort', forwardAbort, { once: true })

            let timedOut = false
            const timer = setTimeout(() => {
                timedOut = true
                controller.abort()
            }, NVIDIA_STREAM_RESPONSE_TIMEOUT_MS)

            try {
                const response = await sendStream(
                    `${NVIDIA_BASE_URL}${NVIDIA_CHAT_COMPLETIONS_PATH}`,
                    body,
                    {
                        headers: {
                            [NVIDIA_AUTHORIZATION_HEADER]: `${NVIDIA_AUTHORIZATION_SCHEME} ${apiKey}`,
                            'Content-Type': 'application/json',
                            Accept: 'text/event-stream'
                        },
                        responseType: 'stream',
                        signal: controller.signal
                    }
                )

                if (!isAsyncIterable(response.data)) {
                    destroyStream(response.data)
                    return { ok: false, failure: { kind: 'unexpected-response' } }
                }

                return {
                    ok: true,
                    response: {
                        chunks: response.data,
                        contentType: readContentType(response.headers),
                        destroy: () => destroyStream(response.data)
                    }
                }
            } catch (error: unknown) {
                destroyErrorBody(error)
                if (timedOut) return { ok: false, failure: { kind: 'timeout' } }
                return { ok: false, failure: classifyRequestError(error) }
            } finally {
                clearTimeout(timer)
                signal.removeEventListener('abort', forwardAbort)
            }
        }
    }
}
