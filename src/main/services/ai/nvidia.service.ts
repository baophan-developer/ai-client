import type { ChatSendResult, ConnectionCheckReport } from '../../../renderer/src/shared/types/ai'
import type { Result } from '../../../renderer/src/shared/types/result'
import type { ChatSendRequest } from '../../../renderer/src/shared/validators/chat.schema'
import { fail, ok } from '../../../renderer/src/shared/utils/result'
import { RESPONSE_PARSE_ERROR_MESSAGE, UNEXPECTED_ERROR_MESSAGE } from './ai.constants'
import type { ChatProvider, ChatStreamHandlers } from './chat.provider'
import { NVIDIA_CONNECTION_CHECK_TIMEOUT_MS, NVIDIA_REQUEST_TIMEOUT_MS } from './nvidia.constants'
import { mapTransportFailure } from './nvidia.errors'
import { buildChatRequestBody, buildConnectionCheckRequestBody } from './nvidia.request'
import { isChatCompletionResponse, parseChatCompletion } from './nvidia.response'
import { runNvidiaChatStream } from './nvidia.stream'
import type { ChatStreamTransport, ChatTransport } from './nvidia.transport'

/** Phụ thuộc của provider NVIDIA; mọi thứ phụ thuộc môi trường đều được inject. */
export interface NvidiaChatProviderDeps {
    /**
     * Getter key CHỈ dùng trong Main (F1). Được gọi lại cho MỖI yêu cầu và không bao giờ cache lại.
     */
    getApiKey: () => Promise<Result<string>>
    /** Tầng HTTP; test truyền bản giả để không gọi mạng thật. */
    transport: ChatTransport
    /** Tầng HTTP streaming; test truyền bản giả để không gọi mạng thật. */
    streamTransport: ChatStreamTransport
}

/**
 * createNvidiaChatProvider
 *
 * Chức năng chính: tạo provider chat nói chuyện với NVIDIA API qua tầng transport được inject.
 *
 * Luồng của một yêu cầu:
 * 1. Lấy key từ credential service (Main-only). Thiếu key hoặc kho mã hóa hỏng thì dừng NGAY, không
 *    gọi mạng.
 * 2. Gửi body đã dựng qua transport (header xác thực chỉ tồn tại trong lời gọi này).
 * 3. Map thất bại HTTP/mạng sang `AppError` an toàn, hoặc parse phản hồi thành kết quả chuẩn hóa.
 *
 * @param deps Getter key và tầng HTTP.
 * @returns Provider dùng cho IPC handler.
 *
 * @example
 * ```ts
 * const provider = createNvidiaChatProvider({
 *     getApiKey: () => getCredentialService().getKeyForMainUse(),
 *     transport: createNvidiaTransport()
 * })
 * ```
 */
export function createNvidiaChatProvider(deps: NvidiaChatProviderDeps): ChatProvider {
    const { getApiKey, transport, streamTransport } = deps

    /** Lấy key rồi gửi body; trả body phản hồi thô đã parse JSON. */
    async function requestCompletion(body: unknown, timeoutMs: number): Promise<Result<unknown>> {
        // Lỗi credential (NOT_CONFIGURED, SECURE_STORAGE_UNAVAILABLE, STORAGE_FAILURE) đi thẳng ra
        // ngoài: chưa có gì để gửi nên tuyệt đối không được gọi mạng.
        const keyResult = await getApiKey()
        if (!keyResult.ok) return keyResult

        const outcome = await transport.postChat({
            body,
            apiKey: keyResult.data,
            timeoutMs
        })

        if (!outcome.ok) return { ok: false, error: mapTransportFailure(outcome.failure) }
        return ok(outcome.data)
    }

    async function send(request: ChatSendRequest): Promise<Result<ChatSendResult>> {
        const completion = await requestCompletion(
            buildChatRequestBody(request),
            NVIDIA_REQUEST_TIMEOUT_MS
        )
        if (!completion.ok) return completion

        return parseChatCompletion(completion.data)
    }

    async function checkConnection(): Promise<Result<ConnectionCheckReport>> {
        const startedAt = Date.now()
        const completion = await requestCompletion(
            buildConnectionCheckRequestBody(),
            NVIDIA_CONNECTION_CHECK_TIMEOUT_MS
        )
        if (!completion.ok) return completion

        // Một 200 có body đúng cấu trúc nghĩa là key, kết nối và model đều dùng được. Không đòi
        // nội dung khác rỗng như `send`, vì mục đích của "Kiểm tra" không phải lấy câu trả lời.
        if (!isChatCompletionResponse(completion.data)) {
            return fail('RESPONSE_PARSE_ERROR', RESPONSE_PARSE_ERROR_MESSAGE)
        }

        return ok({ latencyMs: Date.now() - startedAt })
    }

    async function streamChat(
        request: ChatSendRequest,
        handlers: ChatStreamHandlers,
        signal: AbortSignal
    ): Promise<void> {
        try {
            await runNvidiaChatStream(
                { getApiKey, transport: streamTransport },
                request,
                handlers,
                signal
            )
        } catch {
            // `runNvidiaChatStream` không ném lỗi theo hợp đồng; đây chỉ là lưới an toàn để một lỗi
            // lập trình không làm treo stream (manager vẫn nhận được sự kiện kết thúc).
            handlers.onError({ code: 'UNKNOWN', message: UNEXPECTED_ERROR_MESSAGE }, false)
        }
    }

    return { id: 'nvidia', send, checkConnection, streamChat }
}
