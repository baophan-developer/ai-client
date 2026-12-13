---
name: ai-integration
description: How to integrate NVIDIA AI models: Axios service in Main, streaming over IPC, typed preload bridge, provider abstraction, renderer hook and error handling. Use when touching NVIDIA API calls, streaming, IPC channels or the preload API.
---

# AI Integration Skill

Rules (see also `rules/security.md`):

- NVIDIA API code lives **only** in `src/main/services/ai/`, using Axios.
- Renderer never calls NVIDIA, never sees the API key.
- Streaming uses start/cancel requests plus pushed events. **No single blocking IPC call for a stream.**
- Chat features depend on a provider **interface**, not NVIDIA-specific formats.
- Verify real model capabilities (streaming, context length, tool support) in the NVIDIA docs before implementing model-specific features.

# 1. Streaming Flow

```text
Renderer hook ──startStream──▶ Preload ──invoke──▶ Main ipc ──▶ AI service ──Axios stream──▶ NVIDIA
      ▲                                                  │
      └───────── onStreamEvent ◀── webContents.send ◀────┘ (delta | done | error)
Renderer ──cancelStream──▶ Main aborts via AbortController
On done: Main/Renderer persists the final message through session storage
```

# 2. Shared Contracts

One source of truth for channels and payloads, imported by Main, Preload and Renderer types.

```ts
// src/main/ipc/channels.ts
export const IPC = {
    SESSION_LIST: 'session:list',
    SESSION_GET: 'session:get',
    SESSION_SAVE: 'session:save',
    SESSION_REMOVE: 'session:remove',
    CREDENTIAL_SAVE: 'credential:save',
    CREDENTIAL_STATUS: 'credential:status',
    CREDENTIAL_DELETE: 'credential:delete',
    AI_STREAM_START: 'ai:stream:start',
    AI_STREAM_CANCEL: 'ai:stream:cancel',
    AI_STREAM_EVENT: 'ai:stream:event' // Main → Renderer push
} as const
```

```ts
// src/main/services/ai/ai.types.ts
import { z } from 'zod'

export const chatMessageSchema = z.object({
    role: z.enum(['system', 'user', 'assistant']),
    content: z.string()
})

export const streamRequestSchema = z.object({
    modelId: z.string().min(1),
    messages: z.array(chatMessageSchema).min(1),
    temperature: z.number().min(0).max(2).optional(),
    maxTokens: z.number().int().positive().max(32768).optional()
})

export type ChatMessageDto = z.infer<typeof chatMessageSchema>
export type StreamRequest = z.infer<typeof streamRequestSchema>

export type StreamEvent =
    | { requestId: string; type: 'delta'; text: string }
    | { requestId: string; type: 'done' }
    | { requestId: string; type: 'error'; error: { code: string; message: string } }
```

# 3. Provider Abstraction

```ts
// src/main/services/ai/ai.provider.ts
import type { StreamRequest } from './ai.types'

export interface AiProvider {
    readonly id: string
    streamChat(
        request: StreamRequest,
        handlers: {
            onDelta: (text: string) => void
            onDone: () => void
            onError: (error: { code: string; message: string }) => void
        },
        signal: AbortSignal
    ): Promise<void>
}
```

# 4. NVIDIA Service (Main)

NVIDIA's endpoint is OpenAI-compatible (`/v1/chat/completions`) and streams Server-Sent Events (`data: {...}` lines, ending with `data: [DONE]`). Confirm the base URL and model IDs in the current NVIDIA documentation.

```ts
// src/main/services/ai/nvidia.provider.ts
import axios, { AxiosError } from 'axios'
import type { Readable } from 'node:stream'
import { z } from 'zod'
import { getApiKey } from '../security/credential.service'
import type { AiProvider } from './ai.provider'

const NVIDIA_BASE_URL = 'https://integrate.api.nvidia.com/v1'

const chunkSchema = z.object({
    choices: z.array(z.object({ delta: z.object({ content: z.string().nullish() }) })).min(1)
})

function mapError(error: unknown): { code: string; message: string } {
    if (axios.isCancel(error)) return { code: 'CANCELLED', message: 'Request cancelled' }
    if (error instanceof AxiosError) {
        const status = error.response?.status
        if (status === 401 || status === 403)
            return { code: 'UNAUTHORIZED', message: 'Invalid or unauthorized API key' }
        if (status === 429)
            return { code: 'RATE_LIMITED', message: 'Rate limit reached, try again later' }
        if (!error.response) return { code: 'NETWORK', message: 'Cannot reach NVIDIA API' }
    }
    return { code: 'UNKNOWN', message: 'Unexpected error while contacting the AI service' }
}

export const nvidiaProvider: AiProvider = {
    id: 'nvidia',

    async streamChat(request, { onDelta, onDone, onError }, signal) {
        const apiKey = await getApiKey()
        if (!apiKey)
            return onError({ code: 'UNAUTHORIZED', message: 'NVIDIA API key is not configured' })

        try {
            const response = await axios.post<Readable>(
                `${NVIDIA_BASE_URL}/chat/completions`,
                {
                    model: request.modelId,
                    messages: request.messages,
                    temperature: request.temperature,
                    max_tokens: request.maxTokens,
                    stream: true
                },
                {
                    headers: { Authorization: `Bearer ${apiKey}`, Accept: 'text/event-stream' },
                    responseType: 'stream',
                    signal,
                    timeout: 30_000 // connection timeout; the stream itself can run longer
                }
            )

            let buffer = ''
            for await (const chunk of response.data) {
                buffer += (chunk as Buffer).toString('utf-8')
                const lines = buffer.split('\n')
                buffer = lines.pop() ?? '' // keep the incomplete last line

                for (const line of lines) {
                    const trimmed = line.trim()
                    if (!trimmed.startsWith('data:')) continue
                    const data = trimmed.slice(5).trim()
                    if (data === '[DONE]') return onDone()

                    const parsed = chunkSchema.safeParse(JSON.parse(data))
                    const text = parsed.success ? parsed.data.choices[0].delta.content : null
                    if (text) onDelta(text)
                }
            }
            onDone()
        } catch (error: unknown) {
            onError(mapError(error)) // never include the key or raw error in the message
        }
    }
}
```

# 5. Stream Manager + IPC Handler (Main)

```ts
// src/main/ipc/ai.ipc.ts
import { ipcMain, type IpcMainInvokeEvent } from 'electron'
import { randomUUID } from 'node:crypto'
import { z } from 'zod'
import { IPC } from './channels'
import { nvidiaProvider } from '../services/ai/nvidia.provider'
import { streamRequestSchema, type StreamEvent } from '../services/ai/ai.types'

const active = new Map<string, AbortController>()

function assertTrustedSender(event: IpcMainInvokeEvent): void {
    const url = event.senderFrame?.url ?? ''
    if (!url.startsWith('file://') && !url.startsWith('http://localhost:')) {
        throw new Error('Untrusted IPC sender')
    }
}

export function registerAiIpc(): void {
    ipcMain.handle(IPC.AI_STREAM_START, (event, payload: unknown) => {
        try {
            assertTrustedSender(event)
            const request = streamRequestSchema.parse(payload)
            const requestId = randomUUID()
            const controller = new AbortController()
            active.set(requestId, controller)

            const send = (e: StreamEvent): void => {
                if (!event.sender.isDestroyed()) event.sender.send(IPC.AI_STREAM_EVENT, e)
            }

            // Fire and forget: the handler returns immediately with the requestId
            void nvidiaProvider
                .streamChat(
                    request,
                    {
                        onDelta: (text) => send({ requestId, type: 'delta', text }),
                        onDone: () => send({ requestId, type: 'done' }),
                        onError: (error) => send({ requestId, type: 'error', error })
                    },
                    controller.signal
                )
                .finally(() => active.delete(requestId))

            return { ok: true, data: { requestId } }
        } catch {
            return { ok: false, error: { code: 'VALIDATION', message: 'Invalid request' } }
        }
    })

    ipcMain.handle(IPC.AI_STREAM_CANCEL, (event, payload: unknown) => {
        assertTrustedSender(event)
        const requestId = z.string().uuid().parse(payload)
        active.get(requestId)?.abort()
        active.delete(requestId)
        return { ok: true, data: undefined }
    })
}
```

# 6. Preload Bridge

```ts
// src/preload/types.ts
import type { StreamEvent, StreamRequest } from '../main/services/ai/ai.types'
import type { Result } from '../renderer/shared/types/result'

export interface AppApi {
    ai: {
        startStream(request: StreamRequest): Promise<Result<{ requestId: string }>>
        cancelStream(requestId: string): Promise<Result<void>>
        /** Returns an unsubscribe function */
        onStreamEvent(listener: (event: StreamEvent) => void): () => void
    }
    credential: {
        save(apiKey: string): Promise<Result<void>>
        status(): Promise<Result<{ configured: boolean }>>
        remove(): Promise<Result<void>>
    }
    session: {/* list, get, save, remove ... */}
}

declare global {
    interface Window {
        api: AppApi
    }
}
```

```ts
// src/preload/index.ts (AI part)
import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron'
import { IPC } from '../main/ipc/channels'
import type { StreamEvent } from '../main/services/ai/ai.types'
import type { AppApi } from './types'

const ai: AppApi['ai'] = {
    startStream: (request) => ipcRenderer.invoke(IPC.AI_STREAM_START, request),
    cancelStream: (requestId) => ipcRenderer.invoke(IPC.AI_STREAM_CANCEL, requestId),
    onStreamEvent: (listener) => {
        // Wrap so the Renderer never receives the raw IpcRendererEvent
        const handler = (_e: IpcRendererEvent, event: StreamEvent): void => listener(event)
        ipcRenderer.on(IPC.AI_STREAM_EVENT, handler)
        return () => ipcRenderer.removeListener(IPC.AI_STREAM_EVENT, handler)
    }
}

contextBridge.exposeInMainWorld('api', { ai /* , credential, session */ })
```

# 7. Renderer Side

```ts
// src/renderer/infrastructure/ai/ai.client.ts
// Frontend-facing abstraction: components never touch window.api directly
import type { StreamEvent, StreamRequest } from '@main/services/ai/ai.types'

export const aiClient = {
    start: (request: StreamRequest) => window.api.ai.startStream(request),
    cancel: (requestId: string) => window.api.ai.cancelStream(requestId),
    subscribe: (listener: (e: StreamEvent) => void) => window.api.ai.onStreamEvent(listener)
}
```

Streaming state is **separate** from persisted sessions:

```ts
// src/renderer/features/chat/store/stream.store.ts
import { create } from 'zustand'

type StreamState =
    | { status: 'idle' }
    | { status: 'streaming'; requestId: string; content: string }
    | { status: 'error'; message: string }

interface StreamStore {
    state: StreamState
    begin: (requestId: string) => void
    append: (text: string) => void
    fail: (message: string) => void
    reset: () => void
}

export const useStreamStore = create<StreamStore>((set) => ({
    state: { status: 'idle' },
    begin: (requestId) => set({ state: { status: 'streaming', requestId, content: '' } }),
    append: (text) =>
        set((s) =>
            s.state.status === 'streaming'
                ? { state: { ...s.state, content: s.state.content + text } }
                : s
        ),
    fail: (message) => set({ state: { status: 'error', message } }),
    reset: () => set({ state: { status: 'idle' } })
}))
```

```ts
// src/renderer/features/chat/hooks/useChatStream.ts
import { useCallback, useEffect } from 'react'
import { toast } from 'sonner'
import { aiClient } from '@/infrastructure/ai/ai.client'
import { createId } from '@/shared/utils/id'
import { useSessionStore, selectActiveSession } from '@/features/sessions/store/session.store'
import { useStreamStore } from '../store/stream.store'

export function useChatStream() {
    const streamState = useStreamStore((s) => s.state)

    useEffect(() => {
        const unsubscribe = aiClient.subscribe((event) => {
            const { state, append, fail, reset } = useStreamStore.getState()
            if (state.status !== 'streaming' || state.requestId !== event.requestId) return // ignore stale events

            if (event.type === 'delta') return append(event.text)

            if (event.type === 'error') {
                if (event.error.code !== 'CANCELLED') toast.error(event.error.message)
                return event.error.code === 'CANCELLED' ? reset() : fail(event.error.message)
            }

            // done: persist the final message, then clear the transient stream state
            const session = selectActiveSession(useSessionStore.getState())
            if (session) {
                // sessionService.appendAssistantMessage(session, { id: createId(), content: state.content }) ...
            }
            reset()
        })
        return unsubscribe // always clean up the listener
    }, [])

    const send = useCallback(async (userText: string) => {
        const session = selectActiveSession(useSessionStore.getState())
        if (!session) return
        const messages = [...session.messages, { role: 'user' as const, content: userText }]
        const result = await aiClient.start({ modelId: session.modelId, messages })
        if (!result.ok) return toast.error(result.error.message)
        useStreamStore.getState().begin(result.data.requestId)
    }, [])

    const cancel = useCallback(async () => {
        if (streamState.status === 'streaming') await aiClient.cancel(streamState.requestId)
    }, [streamState])

    return { streamState, send, cancel }
}
```

# 8. Error Handling Matrix

| Situation             | Code           | User message                        |
| --------------------- | -------------- | ----------------------------------- |
| No key configured     | `UNAUTHORIZED` | Ask user to add the key in Settings |
| 401 / 403             | `UNAUTHORIZED` | Invalid or unauthorized API key     |
| 429                   | `RATE_LIMITED` | Try again later                     |
| Offline / DNS / reset | `NETWORK`      | Cannot reach NVIDIA API             |
| User pressed Stop     | `CANCELLED`    | No toast, keep partial text         |
| Stream cut mid-way    | `NETWORK`      | Offer retry, keep partial text      |
| Bad payload from UI   | `VALIDATION`   | Invalid request                     |

# 9. Adding a New Provider

1. Implement `AiProvider` in `src/main/services/ai/<name>.provider.ts`.
2. Map its errors to the same error codes.
3. Register it in a provider registry (create only when a second provider is actually requested).
4. No changes to chat UI components.

# 10. Checklist

- [ ] NVIDIA code only in `main/services/ai`
- [ ] Payload validated with Zod in the IPC handler
- [ ] Sender validated
- [ ] Key never leaves Main, never logged
- [ ] Cancellation, network failure and interrupted stream handled
- [ ] Listener unsubscribed on unmount
- [ ] Final message persisted; streaming state kept separate
- [ ] Tests: success, 401, 429, network error, cancel (see `rules/testing.md`)
