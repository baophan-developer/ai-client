import { describe, expect, it } from 'vitest'
import { parseStreamChunkData } from '@main/services/ai/nvidia.stream.chunk'

/**
 * Fixture chunk theo ĐỊNH DẠNG GIẢ ĐỊNH của OpenAI-compatible streaming.
 *
 * `reasoning_content` lấy theo snippet chính thức của model; `usage` trong chunk là UNVERIFIED
 * (schema chunk không có field này) nên test chỉ kiểm tra khả năng đọc dung nạp.
 */
function chunk(payload: unknown): string {
    return JSON.stringify(payload)
}

describe('parseStreamChunkData', () => {
    it('đọc content của delta', () => {
        expect(
            parseStreamChunkData(chunk({ choices: [{ delta: { content: 'Xin chào' } }] }))
        ).toEqual({ kind: 'chunk', content: 'Xin chào' })
    })

    it('đọc reasoning_content tách riêng khỏi content', () => {
        expect(
            parseStreamChunkData(
                chunk({
                    choices: [{ delta: { reasoning_content: 'Suy nghĩ', content: 'Đáp án' } }]
                })
            )
        ).toEqual({ kind: 'chunk', reasoning: 'Suy nghĩ', content: 'Đáp án' })
    })

    it('đọc tên thay thế `reasoning` khi không có `reasoning_content`', () => {
        expect(
            parseStreamChunkData(chunk({ choices: [{ delta: { reasoning: 'Suy nghĩ' } }] }))
        ).toEqual({ kind: 'chunk', reasoning: 'Suy nghĩ' })
    })

    it('bỏ qua chunk không có choices', () => {
        expect(parseStreamChunkData(chunk({ id: 'x' }))).toEqual({ kind: 'empty' })
    })

    it('bỏ qua chunk có choices rỗng', () => {
        expect(parseStreamChunkData(chunk({ choices: [] }))).toEqual({ kind: 'empty' })
    })

    it('bỏ qua chunk chỉ có role (delta rỗng)', () => {
        expect(
            parseStreamChunkData(chunk({ choices: [{ delta: { role: 'assistant' } }] }))
        ).toEqual({ kind: 'empty' })
    })

    it('coi content null là không có nội dung', () => {
        expect(parseStreamChunkData(chunk({ choices: [{ delta: { content: null } }] }))).toEqual({
            kind: 'empty'
        })
    })

    it('đọc finish_reason và usage của chunk cuối', () => {
        expect(
            parseStreamChunkData(
                chunk({
                    choices: [{ delta: {}, finish_reason: 'stop' }],
                    usage: { prompt_tokens: 9, completion_tokens: 12, total_tokens: 21 }
                })
            )
        ).toEqual({
            kind: 'chunk',
            finishReason: 'stop',
            usage: { promptTokens: 9, completionTokens: 12, totalTokens: 21 }
        })
    })

    it('cắt ngắn finish_reason quá dài', () => {
        const result = parseStreamChunkData(
            chunk({ choices: [{ delta: {}, finish_reason: 'x'.repeat(200) }] })
        )

        expect(result.kind).toBe('chunk')
        if (result.kind !== 'chunk') return
        expect(result.finishReason).toHaveLength(64)
    })

    it('đọc usage ở chunk không có choices', () => {
        expect(parseStreamChunkData(chunk({ choices: [], usage: { total_tokens: 3 } }))).toEqual({
            kind: 'chunk',
            usage: { totalTokens: 3 }
        })
    })

    it('bỏ qua field lạ thay vì hỏng parse', () => {
        expect(
            parseStreamChunkData(
                chunk({
                    id: 'abc',
                    object: 'chat.completion.chunk',
                    choices: [{ index: 0, delta: { content: 'x', role: 'assistant' } }]
                })
            )
        ).toEqual({ kind: 'chunk', content: 'x' })
    })

    it('trả malformed với JSON hỏng', () => {
        expect(parseStreamChunkData('{ không phải json')).toEqual({ kind: 'malformed' })
    })

    it('trả malformed khi hình dạng sai (choices không phải mảng)', () => {
        expect(parseStreamChunkData(chunk({ choices: 'sai' }))).toEqual({ kind: 'malformed' })
    })

    it('map lỗi server trong stream qua status, không lộ văn bản của server', () => {
        const result = parseStreamChunkData(
            chunk({
                error: {
                    message: 'raw vendor detail nvapi-secret',
                    status: 429
                }
            })
        )

        expect(result).toMatchObject({ kind: 'error', error: { code: 'RATE_LIMITED' } })
        expect(JSON.stringify(result)).not.toContain('nvapi-secret')
        expect(JSON.stringify(result)).not.toContain('raw vendor detail')
    })

    it('lỗi server không có status thành SERVER_ERROR', () => {
        expect(parseStreamChunkData(chunk({ error: { message: 'boom' } }))).toMatchObject({
            kind: 'error',
            error: { code: 'SERVER_ERROR' }
        })
    })
})
