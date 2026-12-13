/**
 * Bộ phân tích Server-Sent Events (SSE) thuần, không phụ thuộc Electron/Axios.
 *
 * Vì sao tự viết thay vì dùng thư viện: định dạng cần dùng rất nhỏ (chỉ trường `data`), nhưng các
 * yêu cầu về an toàn thì không nhỏ: giải mã UTF-8 theo luồng để chữ Việt/CJK/emoji bị cắt giữa
 * chunk không bị hỏng, và giới hạn kích thước để một sự kiện lỗi không nuốt hết bộ nhớ.
 *
 * Parser giữ trạng thái giữa các lần `push` nhưng vẫn là module thuần: cùng một chuỗi byte, chia
 * kiểu gì cũng cho cùng kết quả. Không ném lỗi vì dữ liệu sai định dạng (bỏ qua), chỉ ném
 * `SseEventTooLargeError` khi vượt giới hạn bộ nhớ.
 */

/** Một sự kiện SSE đã hoàn chỉnh. Parser không diễn giải nội dung `data`. */
export type SseEvent = {
    /** Giá trị các dòng `data:` nối bằng `\n` theo đúng spec SSE. */
    data: string
}

/** Tùy chọn của parser. */
export interface SseParserOptions {
    /**
     * Số ký tự tối đa của một sự kiện (tính cả các dòng chưa hoàn chỉnh).
     *
     * UTF-8 có thể dùng nhiều byte cho một ký tự nên giới hạn theo ký tự là ước lượng an toàn
     * (không bao giờ nhỏ hơn số byte). Vượt ngưỡng này là dấu hiệu server gửi dữ liệu bất thường.
     */
    maxEventCharacters?: number
}

/** Ném khi một sự kiện (hoặc dòng chưa hoàn chỉnh) vượt giới hạn bộ nhớ. */
export class SseEventTooLargeError extends Error {
    constructor(limit: number) {
        super(`SSE event exceeds the ${limit}-character limit`)
        this.name = 'SseEventTooLargeError'
    }
}

/** Phần line break tìm được trong buffer. */
type LineBreak = {
    /** Vị trí ký tự kết thúc dòng. */
    position: number
    /** Vị trí bắt đầu dòng kế tiếp (có thể bằng độ dài buffer). */
    next: number
}

/** Giới hạn mặc định nếu nơi gọi không truyền vào (an toàn cho mọi trường hợp). */
const DEFAULT_MAX_EVENT_CHARACTERS = 256 * 1024

/**
 * Tìm line break kế tiếp, chấp nhận `\r\n`, `\n` và `\r`.
 *
 * Khi `\r` nằm ở cuối buffer và stream chưa kết thúc, phải chờ chunk sau: có thể đó là nửa đầu của
 * `\r\n` bị cắt giữa hai lần đọc.
 */
function findLineBreak(buffer: string, from: number, isFinal: boolean): LineBreak | null {
    for (let index = from; index < buffer.length; index += 1) {
        const char = buffer[index]
        if (char === '\n') return { position: index, next: index + 1 }
        if (char === '\r') {
            if (index === buffer.length - 1 && !isFinal) return null
            const next = buffer[index + 1] === '\n' ? index + 2 : index + 1
            return { position: index, next }
        }
    }
    return null
}

/** Tách một dòng SSE thành cặp field/value theo đúng luật: cắt ở dấu `:` đầu tiên. */
function parseField(line: string): { field: string; value: string } | null {
    if (line.startsWith(':')) return null // dòng comment / keep-alive
    const separator = line.indexOf(':')
    if (separator === -1) return { field: line, value: '' }
    const value = line.slice(separator + 1).replace(/^ /, '')
    return { field: line.slice(0, separator), value }
}

/**
 * createSseParser
 *
 * Chức năng chính: tạo parser SSE nhận byte chunk ở mọi điểm cắt và trả về các sự kiện hoàn chỉnh.
 *
 * Tính năng:
 * - Giải mã UTF-8 theo luồng bằng `TextDecoder`, không cắt vỡ ký tự nhiều byte.
 * - Chấp nhận `\r\n`, `\n`, `\r`; bỏ qua comment (`:`); nhiều dòng `data:` nối bằng `\n`.
 * - Dòng trống là ranh giới sự kiện; các field khác (`event`, `id`, `retry`) bị bỏ qua.
 * - Giới hạn tổng ký tự của một sự kiện, vượt thì ném `SseEventTooLargeError`.
 *
 * @param options Giới hạn kích thước sự kiện.
 * @returns Parser có `push` (byte chunk) và `flush` (kết thúc stream).
 *
 * @example
 * ```ts
 * const parser = createSseParser({ maxEventCharacters: 256 * 1024 })
 * for await (const chunk of response) {
 *     for (const event of parser.push(chunk)) handle(event.data)
 * }
 * for (const event of parser.flush()) handle(event.data)
 * ```
 */
export function createSseParser(options: SseParserOptions = {}): {
    push(chunk: Uint8Array): SseEvent[]
    flush(): SseEvent[]
} {
    const maxEventCharacters = options.maxEventCharacters ?? DEFAULT_MAX_EVENT_CHARACTERS
    const decoder = new TextDecoder('utf-8')

    /** Dòng đang đọc dở (chưa gặp line break). */
    let lineBuffer = ''
    /** Các dòng `data:` của sự kiện đang gom. */
    let dataLines: string[] = []
    /** Số ký tự đã nhận của sự kiện hiện tại (chưa tính `lineBuffer`). */
    let pendingCharacters = 0
    let finished = false

    /**
     * Báo lỗi nếu phần sự kiện đã đọc vượt giới hạn.
     *
     * Chỉ tính cá dòng đã xử lý, không tính phần còn lại của chunk: một chunk chứa nhiều sự kiện
     * nhỏ vẫn hợp lệ dù tổng chunk lớn hơn ngưỡng của MỘT sự kiện.
     */
    function assertEventWithinLimit(): void {
        if (pendingCharacters > maxEventCharacters) {
            throw new SseEventTooLargeError(maxEventCharacters)
        }
    }

    /** Báo lỗi nếu cả sự kiện đang gom lẫn dòng dở vượt giới hạn. */
    function assertBufferWithinLimit(): void {
        if (pendingCharacters + lineBuffer.length > maxEventCharacters) {
            throw new SseEventTooLargeError(maxEventCharacters)
        }
    }

    /** Trả sự kiện đang gom (nếu có data) và reset trạng thái sự kiện. */
    function dispatch(): SseEvent | null {
        if (dataLines.length === 0) {
            pendingCharacters = 0
            return null
        }
        const data = dataLines.join('\n')
        dataLines = []
        pendingCharacters = 0
        return { data }
    }

    /** Xử lý một dòng hoàn chỉnh; trả sự kiện nếu dòng trống kết thúc một sự kiện có data. */
    function handleLine(line: string): SseEvent | null {
        if (line.length === 0) return dispatch()

        pendingCharacters += line.length + 1

        const parsed = parseField(line)
        if (!parsed) return null
        if (parsed.field !== 'data') return null

        dataLines.push(parsed.value)
        return null
    }

    /** Đưa text mới vào và rút ra các sự kiện đã hoàn chỉnh. */
    function consume(text: string, isFinal: boolean): SseEvent[] {
        const events: SseEvent[] = []
        lineBuffer += text

        let cursor = 0
        while (true) {
            const lineBreak = findLineBreak(lineBuffer, cursor, isFinal)
            if (!lineBreak) break

            const line = lineBuffer.slice(cursor, lineBreak.position)
            cursor = lineBreak.next

            const event = handleLine(line)
            if (event) events.push(event)
            assertEventWithinLimit()
        }

        lineBuffer = lineBuffer.slice(cursor)
        assertBufferWithinLimit()
        return events
    }

    return {
        push(chunk: Uint8Array): SseEvent[] {
            if (finished) return []
            return consume(decoder.decode(chunk, { stream: true }), false)
        },

        flush(): SseEvent[] {
            if (finished) return []
            finished = true

            const events = consume(decoder.decode(), true)

            // Stream kết thúc khi dòng cuối chưa có line break: vẫn coi đó là dữ liệu của sự kiện
            // cuối (dung nạp với server không gửi dòng trống cuối), và cũng không làm mất chữ.
            if (lineBuffer.length > 0) {
                const trailing = handleLine(lineBuffer)
                lineBuffer = ''
                if (trailing) events.push(trailing)
                assertEventWithinLimit()
            }

            const last = dispatch()
            if (last) events.push(last)

            return events
        }
    }
}
