import { describe, expect, it, vi } from 'vitest'
import { createQuitSequence } from '@main/app/quit'
import { silentLogger } from '@main/services/logger/logger.service'

describe('createQuitSequence (F8)', () => {
    it('chạy các bước đúng thứ tự, đúng một lần', async () => {
        const order: string[] = []
        const sequence = createQuitSequence({
            logger: silentLogger,
            timeoutMs: 1_000,
            steps: [
                { name: 'a', run: () => order.push('a') },
                { name: 'b', run: async () => order.push('b') },
                { name: 'c', run: () => order.push('c') }
            ]
        })

        const [first, second] = await Promise.all([sequence.run('test'), sequence.run('test')])

        expect(order).toEqual(['a', 'b', 'c'])
        expect([first, second].sort()).toEqual(['already', 'done'])
        expect(sequence.isFinished()).toBe(true)
    })

    it('dừng trong trần thời gian khi một bước treo', async () => {
        const late = vi.fn()
        const sequence = createQuitSequence({
            logger: silentLogger,
            timeoutMs: 20,
            steps: [
                { name: 'hang', run: () => new Promise<void>(() => undefined) },
                { name: 'late', run: late }
            ]
        })

        const started = Date.now()
        const outcome = await sequence.run('test')

        expect(outcome).toBe('timeout')
        expect(late).not.toHaveBeenCalled()
        expect(Date.now() - started).toBeLessThan(1_000)
    })

    it('lỗi ở một bước được log và không chặn bước sau', async () => {
        const lines: string[] = []
        const order: string[] = []
        const sequence = createQuitSequence({
            logger: {
                debug: () => undefined,
                info: () => undefined,
                warn: () => undefined,
                error: (scope, message) => lines.push(`${scope}:${message}`)
            },
            timeoutMs: 1_000,
            steps: [
                {
                    name: 'boom',
                    run: () => {
                        throw new Error('bí mật')
                    }
                },
                { name: 'ok', run: () => order.push('ok') }
            ]
        })

        expect(await sequence.run('test')).toBe('done')
        expect(order).toEqual(['ok'])
        expect(lines).toContain('quit:step_failed')
        expect(lines.join('\n')).not.toContain('bí mật')
    })
})
