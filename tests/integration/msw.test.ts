import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import { server } from '../mocks/server'

describe('MSW API mocking', () => {
    it('intercepts default NVIDIA models request', async () => {
        const response = await fetch('https://integrate.api.nvidia.com/v1/models')
        const body = (await response.json()) as { data: Array<{ id: string }> }

        expect(response.status).toBe(200)
        expect(body.data[0].id).toBe('meta/llama-3.1-8b-instruct')
    })

    it('supports per-test handler overrides', async () => {
        server.use(
            http.get('https://integrate.api.nvidia.com/v1/models', () => {
                return HttpResponse.json({ message: 'Rate limited' }, { status: 429 })
            })
        )

        const response = await fetch('https://integrate.api.nvidia.com/v1/models')
        expect(response.status).toBe(429)
    })
})
