import { http, HttpResponse, type HttpHandler } from 'msw'

export const handlers: HttpHandler[] = [
    // Example handler for NVIDIA API health/models check during integration tests
    http.get('https://integrate.api.nvidia.com/v1/models', () => {
        return HttpResponse.json({
            data: [{ id: 'meta/llama-3.1-8b-instruct', object: 'model' }]
        })
    })
]
