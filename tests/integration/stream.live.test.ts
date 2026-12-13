// @vitest-environment node

import { describe, expect, it } from 'vitest'
import { ok } from '@/shared/utils/result'
import type { AppError } from '@/shared/types/result'
import type { StreamCompletion, StreamDelta } from '@/shared/types/stream'
import { runNvidiaChatStream } from '@main/services/ai/nvidia.stream'
import { createNvidiaTransport } from '@main/services/ai/nvidia.transport'

/**
 * Test tích hợp THẬT với NVIDIA API — chỉ chạy khi có biến môi trường `NVIDIA_API_KEY`.
 *
 * Mặc định bị skip để bộ test không cần mạng và không cần key. Không bao giờ in key: chỉ in độ dài
 * văn bản nhận được. Đây là bước kiểm chứng thủ công cho chủ dự án.
 *
 * Chạy:
 * ```powershell
 * $env:NVIDIA_API_KEY = 'nvapi-...'
 * npx vitest run tests/integration/stream.live.test.ts
 * ```
 */
const apiKey = process.env.NVIDIA_API_KEY

describe.skipIf(!apiKey)('NVIDIA stream (live, opt-in)', () => {
    it('nhận được reasoning, content và một sự kiện done từ endpoint thật', async () => {
        const deltas: StreamDelta[] = []
        const completions: StreamCompletion[] = []
        const errors: AppError[] = []

        await runNvidiaChatStream(
            {
                getApiKey: async () => ok(apiKey ?? ''),
                transport: createNvidiaTransport()
            },
            {
                messages: [
                    {
                        role: 'user',
                        content: 'Tính 17 * 23 và trả lời bằng một câu duy nhất.'
                    }
                ],
                settings: { thinkingMode: 'on', temperature: 0.2, topP: 0.95, maxTokens: 256 }
            },
            {
                onDelta: (delta) => deltas.push(delta),
                onDone: (completion) => completions.push(completion),
                onError: (error) => errors.push(error)
            },
            AbortSignal.timeout(120_000)
        )

        expect(errors).toEqual([])
        expect(completions).toHaveLength(1)

        const reasoning = deltas.map((delta) => delta.reasoning ?? '').join('')
        const content = deltas.map((delta) => delta.content ?? '').join('')

        expect(content.trim().length).toBeGreaterThan(0)
        expect(reasoning.length).toBeGreaterThan(0)
    }, 150_000)
})
