import { describe, expect, it } from 'vitest'
import { createSseParser, SseEventTooLargeError } from '@main/services/ai/sse.parser'

const encoder = new TextEncoder()

/** Mã hóa text thành byte để mô phỏng chunk của socket. */
function bytes(text: string): Uint8Array {
    return encoder.encode(text)
}

/**
 * Fixture theo ĐỊNH DẠNG GIẢ ĐỊNH của OpenAI-compatible SSE.
 *
 * Định dạng terminator và `data:` được xác nhận bởi OpenAPI của model
 * (https://docs.api.nvidia.com/nim/reference/nvidia-nemotron-3-ultra-550b-a55b-infer), nhưng nội
 * dung chunk dưới đây do test tự dựng, không phải bản ghi thật từ API.
 */
const SAMPLE_STREAM = [
    ': keep-alive',
    'data: {"choices":[{"delta":{"reasoning_content":"Nghĩ "}}]}',
    '',
    'data: {"choices":[{"delta":{"reasoning_content":"tiếp"}}]}',
    '',
    'data: {"choices":[{"delta":{"content":"Xin chào"}}]}',
    '',
    'data: {"choices":[{"delta":{},"finish_reason":"stop"}],"usage":{"prompt_tokens":5}}',
    '',
    'data: [DONE]',
    '',
    ''
].join('\n')

/** Đưa toàn bộ stream vào một lần `push`. */
function parseOneShot(text: string): string[] {
    const parser = createSseParser()
    return [...parser.push(bytes(text)), ...parser.flush()].map((event) => event.data)
}

/** Đưa từng byte một, mô phỏng TCP cắt ở mọi vị trí. */
function parseByteByByte(text: string): string[] {
    const parser = createSseParser()
    const data = bytes(text)
    const events: string[] = []
    for (const byte of data) {
        events.push(...parser.push(Uint8Array.of(byte)).map((event) => event.data))
    }
    events.push(...parser.flush().map((event) => event.data))
    return events
}

describe('createSseParser', () => {
    it('tách đúng các sự kiện của một stream hoàn chỉnh', () => {
        expect(parseOneShot(SAMPLE_STREAM)).toEqual([
            '{"choices":[{"delta":{"reasoning_content":"Nghĩ "}}]}',
            '{"choices":[{"delta":{"reasoning_content":"tiếp"}}]}',
            '{"choices":[{"delta":{"content":"Xin chào"}}]}',
            '{"choices":[{"delta":{},"finish_reason":"stop"}],"usage":{"prompt_tokens":5}}',
            '[DONE]'
        ])
    })

    it('cho cùng kết quả khi chunk bị cắt ở từng byte', () => {
        expect(parseByteByByte(SAMPLE_STREAM)).toEqual(parseOneShot(SAMPLE_STREAM))
    })

    it('không làm hỏng ký tự UTF-8 nhiều byte bị cắt giữa chunk', () => {
        const text = 'data: {"text":"Xin chào 你好 🤖"}\n\n'
        const data = bytes(text)
        const parser = createSseParser()
        const events: string[] = []

        // Cắt ở mọi vị trí byte, kể cả giữa một ký tự tiếng Việt/CJK/emoji.
        for (let index = 0; index < data.length; index += 1) {
            events.push(...parser.push(data.slice(index, index + 1)).map((event) => event.data))
        }
        events.push(...parser.flush().map((event) => event.data))

        expect(events).toEqual(['{"text":"Xin chào 你好 🤖"}'])
    })

    it('tách nhiều sự kiện trong cùng một chunk', () => {
        const events = parseOneShot('data: a\n\ndata: b\n\ndata: c\n\n')
        expect(events).toEqual(['a', 'b', 'c'])
    })

    it('chấp nhận CRLF, LF và CR làm line break', () => {
        expect(parseOneShot('data: a\r\n\r\ndata: b\r\r')).toEqual(['a', 'b'])
    })

    it('chờ được CRLF bị cắt giữa hai chunk', () => {
        const parser = createSseParser()
        const events = [
            ...parser.push(bytes('data: a\r')).map((event) => event.data),
            ...parser.push(bytes('\n\r\ndata: b\r\n\r\n')).map((event) => event.data)
        ]
        expect(events).toEqual(['a', 'b'])
    })

    it('bỏ qua comment/keep-alive và các field không phải data', () => {
        const events = parseOneShot(': keep-alive\nevent: message\nid: 7\nretry: 1000\ndata: x\n\n')
        expect(events).toEqual(['x'])
    })

    it('nối nhiều dòng data bằng ký tự xuống dòng', () => {
        expect(parseOneShot('data: dòng 1\ndata: dòng 2\n\n')).toEqual(['dòng 1\ndòng 2'])
    })

    it('bỏ khoảng trắng đơn ngay sau dấu hai chấm', () => {
        expect(parseOneShot('data:   hai khoảng trắng\n\n')).toEqual(['  hai khoảng trắng'])
    })

    it('giao sự kiện cuối cùng khi stream kết thúc mà không có dòng trống', () => {
        const parser = createSseParser()
        expect(parser.push(bytes('data: cuối'))).toEqual([])
        expect(parser.flush().map((event) => event.data)).toEqual(['cuối'])
    })

    it('giao dữ liệu trước khi stream kết thúc mà không có terminator', () => {
        expect(parseOneShot('data: một\n\ndata: hai\n\n')).toEqual(['một', 'hai'])
    })

    it('flush lần hai không trả gì thêm', () => {
        const parser = createSseParser()
        parser.push(bytes('data: x\n\n'))
        expect(parser.flush()).toEqual([])
        expect(parser.flush()).toEqual([])
    })

    it('ném SseEventTooLargeError khi một sự kiện vượt giới hạn', () => {
        const parser = createSseParser({ maxEventCharacters: 32 })
        expect(() => parser.push(bytes(`data: ${'x'.repeat(64)}\n\n`))).toThrow(
            SseEventTooLargeError
        )
    })

    it('không ném lỗi khi nhiều sự kiện nhỏ nằm trong một chunk lớn', () => {
        const text = 'data: a\n\n'.repeat(100)
        expect(parseOneShot(text)).toHaveLength(100)
    })

    it('bỏ qua dòng trống không có data trước đó', () => {
        expect(parseOneShot('\n\n\n')).toEqual([])
    })
})
