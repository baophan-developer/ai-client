import { afterEach, describe, expect, it, vi } from 'vitest'
import { GENERATION_DEFAULTS } from '@/shared/constants/generation.constants'
import {
    MAX_CHAT_MESSAGES,
    MAX_CHAT_SNAPSHOT_LENGTH,
    MAX_CHAT_TOTAL_LENGTH
} from '@/shared/constants/chat.constants'
import type { ChatStreamEvent, ChatSubmitData } from '@/shared/types/chat'
import type { Result } from '@/shared/types/result'
import type { ChatSendRequest } from '@/shared/validators/chat.schema'
import type { MessagePatch, StoredMessage, StoredSession } from '@/shared/validators/session.schema'
import { fail, ok } from '@/shared/utils/result'
import type { ChatTarget, ChatStreamRunner } from '@main/services/chat/chat.service'
import { createChatService, type ChatService } from '@main/services/chat/chat.service'
import type { StreamEvent } from '@/shared/types/stream'
import { silentLogger, type Logger } from '@main/services/logger/logger.service'
import type {
    AttachmentSubmission,
    ChatAttachmentsPort
} from '@main/services/attachments/attachment.service'
import type { AttachmentMeta } from '@/shared/types/attachments'

const AT = '2026-01-02T03:04:05.000Z'
const SESSION_ID = '11111111-1111-4111-8111-111111111111'
const OTHER_SESSION_ID = '22222222-2222-4222-8222-222222222222'

let idCounter = 0

/** Sinh UUID tuần tự cho tin nhắn. */
function nextId(): string {
    idCounter += 1
    return `00000000-0000-4000-8000-${String(idCounter).padStart(12, '0')}`
}

/** Tạo tin nhắn đã lưu. */
function storedMessage(
    role: StoredMessage['role'],
    content: string,
    status: StoredMessage['status'] = 'complete',
    overrides: Partial<StoredMessage> = {}
): StoredMessage {
    return {
        id: nextId(),
        role,
        content,
        status,
        createdAt: AT,
        ...overrides
    }
}

/** Tạo session. */
function makeSession(messages: StoredMessage[] = [], id = SESSION_ID): StoredSession {
    return {
        schemaVersion: 2,
        id,
        title: 'Hội thoại',
        createdAt: AT,
        updatedAt: AT,
        messages
    }
}

/** Repository giả có thể cấu hình lỗi. */
class FakeRepository {
    session: StoredSession | null
    appendFailure: Result<void> | null = null
    updateFailure: Result<StoredMessage> | null = null
    readonly appended: StoredMessage[] = []
    readonly updates: Array<{ messageId: string; patch: MessagePatch }> = []

    readonly getSession = vi.fn(async (): Promise<Result<StoredSession | null>> =>
        ok(this.session ? structuredClone(this.session) : null)
    )

    readonly appendMessage = vi.fn(
        async (_sessionId: string, message: StoredMessage): Promise<Result<void>> => {
            if (this.appendFailure) return this.appendFailure
            if (!this.session) return fail('STORAGE_NOT_FOUND', 'missing')
            this.appended.push(structuredClone(message))
            this.session = {
                ...this.session,
                messages: [...this.session.messages, structuredClone(message)]
            }
            return ok(undefined)
        }
    )

    readonly updateMessage = vi.fn(
        async (
            _sessionId: string,
            messageId: string,
            patch: MessagePatch
        ): Promise<Result<StoredMessage>> => {
            this.updates.push({ messageId, patch })
            if (this.updateFailure) return this.updateFailure
            if (!this.session) return fail('STORAGE_NOT_FOUND', 'missing')

            const index = this.session.messages.findIndex((message) => message.id === messageId)
            if (index < 0) return fail('STORAGE_NOT_FOUND', 'missing')

            const defined = Object.fromEntries(
                Object.entries(patch).filter(([, value]) => value !== undefined)
            )
            const updated = { ...this.session.messages[index], ...defined } as StoredMessage
            const messages = this.session.messages.slice()
            messages[index] = updated
            this.session = { ...this.session, messages }
            return ok(structuredClone(updated))
        }
    )

    constructor(initial: StoredSession | null) {
        this.session = initial ? structuredClone(initial) : null
    }
}

/** Stream manager giả: ghi lại yêu cầu và cho phép đẩy sự kiện thủ công. */
class FakeManager implements ChatStreamRunner {
    canStartValue = true
    startFailure: Result<{ requestId: string }> | null = null
    abortMode: 'emit' | 'none' = 'emit'
    lastTarget: ChatStreamTarget | null = null
    lastRequestId = ''
    readonly requests: ChatSendRequest[] = []
    readonly aborts: Array<{ requestId: string; requesterId: number }> = []
    private counter = 0

    readonly canStart = vi.fn(() => this.canStartValue)

    readonly start = vi.fn((input: { request: ChatSendRequest; target: ChatStreamTarget }) => {
        this.requests.push(input.request)
        if (this.startFailure) return this.startFailure

        this.counter += 1
        this.lastRequestId = `request-${this.counter}`
        this.lastTarget = input.target
        return ok({ requestId: this.lastRequestId })
    })

    readonly abort = vi.fn((input: { requestId: string; requesterId: number }) => {
        this.aborts.push(input)
        if (this.abortMode === 'none') return
        if (!this.lastTarget) return

        this.lastTarget.send('test:channel', {
            requestId: input.requestId,
            seq: 1_000_000,
            type: 'aborted'
        })
    })
}

/** `StreamTarget` của F3 (có channel) để fake manager dùng. */
type ChatStreamTarget = Parameters<ChatStreamRunner['start']>[0]['target']

/** Đích ChatTarget giả, ghi lại sự kiện và mô phỏng cửa sổ chết. */
function createTarget(id = 7): {
    target: ChatTarget
    events: ChatStreamEvent[]
    goAway: () => void
    markDestroyed: () => void
} {
    let destroyed = false
    const goneListeners = new Set<() => void>()
    const events: ChatStreamEvent[] = []

    const target: ChatTarget = {
        id,
        isDestroyed: () => destroyed,
        send: (event) => {
            if (!destroyed) events.push(event)
        },
        onGone: (listener) => {
            goneListeners.add(listener)
            return () => {
                goneListeners.delete(listener)
            }
        }
    }

    return {
        target,
        events,
        goAway: () => {
            destroyed = true
            for (const listener of Array.from(goneListeners)) listener()
        },
        markDestroyed: () => {
            destroyed = true
        }
    }
}

/** `Omit` phân phối trên union (Omit thường chỉ giữ field chung). */
type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never

/** Sự kiện test gửi vào manager target (chưa có requestId/seq). */
type TestEvent = DistributiveOmit<StreamEvent, 'requestId' | 'seq'> & { seq?: number }

interface Harness {
    service: ChatService
    repository: FakeRepository
    manager: FakeManager
    target: ReturnType<typeof createTarget>
    maybeAutoTitle: ReturnType<typeof vi.fn>
    credentials: { getStatus: ReturnType<typeof vi.fn> }
    setReadOnly: (value: boolean) => void
    setWritable: (value: boolean) => void
    setConfigured: (value: boolean) => void
    setSecureStorage: (value: boolean) => void
    emit: (event: TestEvent) => void
    startSession: () => Promise<Result<ChatSubmitData>>
}

let sequence = -1

/** Dựng service với đầy đủ fake. */
function createHarness(
    options: {
        session?: StoredSession | null
        logger?: Logger
        attachments?: ChatAttachmentsPort
    } = {}
): Harness {
    idCounter = 0
    sequence = -1

    const repository = new FakeRepository(
        options.session !== undefined ? options.session : makeSession()
    )
    const manager = new FakeManager()
    const target = createTarget()
    const maybeAutoTitle = vi.fn(async () => ok(null))
    const credentials = {
        getStatus: vi.fn(async () => ({ configured: true, secureStorageAvailable: true }))
    }

    let readOnly = false
    let writable = true

    const service = createChatService({
        repository,
        sessions: { maybeAutoTitle },
        preferences: {
            get: () => ({ generationSettings: { ...GENERATION_DEFAULTS }, theme: 'light' })
        },
        credentials,
        isStorageReadOnly: () => readOnly,
        isStorageWritable: () => writable,
        manager,
        createId: nextId,
        now: () => Date.parse(AT),
        abortTimeoutMs: 5,
        shutdownTimeoutMs: 5,
        logger: options.logger ?? silentLogger,
        ...(options.attachments ? { attachments: options.attachments } : {})
    })

    const emit = (event: TestEvent): void => {
        sequence += 1
        const payload = {
            ...event,
            requestId: manager.lastRequestId,
            seq: event.seq ?? sequence
        } as StreamEvent
        manager.lastTarget?.send('test:channel', payload)
    }

    return {
        service,
        repository,
        manager,
        target,
        maybeAutoTitle,
        credentials,
        setReadOnly: (value) => {
            readOnly = value
        },
        setWritable: (value) => {
            writable = value
        },
        setConfigured: (value) => {
            credentials.getStatus.mockResolvedValue({
                configured: value,
                secureStorageAvailable: true
            })
        },
        setSecureStorage: (value) => {
            credentials.getStatus.mockResolvedValue({
                configured: true,
                secureStorageAvailable: value
            })
        },
        emit,
        startSession: () =>
            service.submit({ sessionId: SESSION_ID, text: 'Xin chào', target: target.target })
    }
}

/** Chờ orchestrator dọn xong luồng (terminal được xử lý async). */
async function waitIdle(harness: Harness): Promise<void> {
    await vi.waitFor(() => expect(harness.service.activeCount()).toBe(0))
}

afterEach(() => {
    vi.useRealTimers()
})

describe('chat service — submit', () => {
    it('lưu user + assistant, dựng lịch sử từ dữ liệu đã lưu và mở stream', async () => {
        const harness = createHarness()

        const result = await harness.startSession()

        expect(result.ok).toBe(true)
        if (!result.ok) return
        const data = result.data
        expect(data.userMessage).toMatchObject({
            role: 'user',
            content: 'Xin chào',
            status: 'complete'
        })
        expect(data.assistantMessage).toMatchObject({
            role: 'assistant',
            content: '',
            status: 'streaming'
        })
        expect(data.requestId).toBe(harness.manager.lastRequestId)
        expect(data.historyTruncated).toBe(false)

        expect(harness.repository.appended.map((message) => message.role)).toEqual([
            'user',
            'assistant'
        ])
        expect(harness.repository.session?.messages).toHaveLength(2)
        expect(harness.manager.requests[0]).toEqual({
            messages: [{ role: 'user', content: 'Xin chào' }],
            settings: { ...GENERATION_DEFAULTS }
        })
        expect(harness.maybeAutoTitle).toHaveBeenCalledWith(SESSION_ID, 'Xin chào')
    })

    it('gọi auto-title TRƯỚC khi lưu tin nhắn đầu tiên và không chặn gửi khi auto-title lỗi', async () => {
        const harness = createHarness()
        harness.maybeAutoTitle.mockRejectedValue(new Error('title hỏng'))

        const result = await harness.startSession()

        expect(result.ok).toBe(true)
        const autoTitleOrder = harness.maybeAutoTitle.mock.invocationCallOrder[0]
        const appendOrder = harness.repository.appendMessage.mock.invocationCallOrder[0]
        expect(autoTitleOrder).toBeLessThan(appendOrder)
    })

    it('không auto-title khi session đã có tin nhắn', async () => {
        const harness = createHarness({
            session: makeSession([
                storedMessage('user', 'cũ'),
                storedMessage('assistant', 'trả lời')
            ])
        })

        await harness.startSession()

        expect(harness.maybeAutoTitle).not.toHaveBeenCalled()
    })

    it.each([
        ['no key', (harness: Harness) => harness.setConfigured(false), 'NOT_CONFIGURED'],
        [
            'no secure storage',
            (harness: Harness) => harness.setSecureStorage(false),
            'SECURE_STORAGE_UNAVAILABLE'
        ],
        ['read-only', (harness: Harness) => harness.setReadOnly(true), 'STORAGE_READ_ONLY'],
        ['write failing', (harness: Harness) => harness.setWritable(false), 'STORAGE_WRITE_FAILED'],
        [
            'no stream slot',
            (harness: Harness) => (harness.manager.canStartValue = false),
            'TOO_MANY_STREAMS'
        ]
    ])('từ chối khi %s và không lưu gì', async (_label, configure, code) => {
        const harness = createHarness()
        configure(harness)

        const result = await harness.startSession()

        expect(result).toMatchObject({ ok: false, error: { code } })
        expect(harness.repository.appendMessage).not.toHaveBeenCalled()
        expect(harness.manager.start).not.toHaveBeenCalled()
    })

    it('từ chối khi session không tồn tại', async () => {
        const harness = createHarness({ session: null })

        const result = await harness.startSession()

        expect(result).toMatchObject({ ok: false, error: { code: 'SESSION_NOT_FOUND' } })
        expect(harness.repository.appendMessage).not.toHaveBeenCalled()
    })

    it('từ chối văn bản rỗng/quá dài trước khi chạm đĩa', async () => {
        const harness = createHarness()

        expect(
            await harness.service.submit({
                sessionId: SESSION_ID,
                text: '   ',
                target: harness.target.target
            })
        ).toMatchObject({ ok: false, error: { code: 'INVALID_INPUT' } })

        expect(
            await harness.service.submit({
                sessionId: SESSION_ID,
                text: 'x'.repeat(300_001),
                target: harness.target.target
            })
        ).toMatchObject({ ok: false, error: { code: 'INVALID_INPUT' } })

        expect(harness.repository.appendMessage).not.toHaveBeenCalled()
    })

    it('từ chối gửi khi session đang có stream (SESSION_BUSY)', async () => {
        const harness = createHarness()
        await harness.startSession()
        harness.repository.appendMessage.mockClear()

        const second = await harness.startSession()

        expect(second).toMatchObject({ ok: false, error: { code: 'SESSION_BUSY' } })
        expect(harness.repository.appendMessage).not.toHaveBeenCalled()
    })

    it('từ chối khi session đã đạt giới hạn tin nhắn của F4', async () => {
        const messages = Array.from({ length: 4_999 }, (_, index) =>
            storedMessage(index % 2 === 0 ? 'user' : 'assistant', `m${index}`)
        )
        const harness = createHarness({ session: makeSession(messages) })

        const result = await harness.startSession()

        expect(result).toMatchObject({ ok: false, error: { code: 'STORAGE_LIMIT_EXCEEDED' } })
        expect(harness.repository.appendMessage).not.toHaveBeenCalled()
    })

    it('khi F3 từ chối mở stream: giữ user message và đánh dấu assistant lỗi', async () => {
        const harness = createHarness()
        harness.manager.startFailure = fail('TOO_MANY_STREAMS', 'quá nhiều')

        const result = await harness.startSession()

        expect(result).toMatchObject({ ok: false, error: { code: 'TOO_MANY_STREAMS' } })
        expect(harness.repository.session?.messages).toHaveLength(2)
        expect(harness.repository.session?.messages[0]).toMatchObject({
            role: 'user',
            status: 'complete'
        })
        expect(harness.repository.session?.messages[1]).toMatchObject({
            role: 'assistant',
            status: 'error',
            content: ''
        })
        expect(harness.service.activeCount()).toBe(0)
        expect(harness.target.events).toHaveLength(1)
        expect(harness.target.events[0]).toMatchObject({
            type: 'error',
            sessionId: SESSION_ID,
            messageId: harness.repository.session?.messages[1].id
        })
    })
})

describe('chat service — stream events', () => {
    it('cộng dồn delta, ghi tiến độ và gửi sự kiện kèm id định tuyến', async () => {
        const harness = createHarness()
        await harness.startSession()

        harness.emit({ type: 'started' })
        harness.emit({ type: 'delta', reasoning: 'Nghĩ ' })
        harness.emit({ type: 'delta', reasoning: 'tiếp', content: 'Xin ' })
        harness.emit({ type: 'delta', content: 'chào' })

        await vi.waitFor(() =>
            expect(harness.repository.session?.messages[1]).toMatchObject({
                content: 'Xin chào',
                reasoning: 'Nghĩ tiếp'
            })
        )

        const data = harness.target.events[0]
        expect(data).toMatchObject({ type: 'started', sessionId: SESSION_ID })
        const deltas = harness.target.events.filter((event) => event.type === 'delta')
        expect(deltas.map((event) => ('content' in event ? event.content : undefined))).toEqual([
            undefined,
            'Xin ',
            'chào'
        ])
    })

    it('done: ghi complete kèm finishReason/usage và phát đúng một terminal', async () => {
        const harness = createHarness()
        await harness.startSession()

        harness.emit({ type: 'delta', content: 'Trả lời' })
        harness.emit({ type: 'done', finishReason: 'stop', usage: { totalTokens: 12 } })

        await waitIdle(harness)

        expect(harness.repository.session?.messages[1]).toMatchObject({
            status: 'complete',
            content: 'Trả lời',
            finishReason: 'stop',
            usage: { totalTokens: 12 }
        })
        const terminals = harness.target.events.filter((event) =>
            ['done', 'error', 'aborted'].includes(event.type)
        )
        expect(terminals).toHaveLength(1)
        expect(terminals[0]).toMatchObject({ type: 'done', sessionId: SESSION_ID })
    })

    it('error: giữ nội dung đã stream và lưu mã lỗi ổn định', async () => {
        const harness = createHarness()
        await harness.startSession()

        harness.emit({ type: 'delta', content: 'Một nửa' })
        harness.emit({
            type: 'error',
            error: { code: 'NETWORK_ERROR', message: 'mất mạng' },
            partial: true
        })

        await waitIdle(harness)

        expect(harness.repository.session?.messages[1]).toMatchObject({
            status: 'error',
            content: 'Một nửa',
            error: { code: 'NETWORK_ERROR' }
        })
        expect(harness.target.events.at(-1)).toMatchObject({ type: 'error' })
    })

    it('bỏ qua terminal thứ hai và không ghi lặp', async () => {
        const harness = createHarness()
        await harness.startSession()

        harness.emit({ type: 'delta', content: 'x' })
        harness.emit({ type: 'done' })
        harness.emit({ type: 'done' })

        await waitIdle(harness)

        const completeUpdates = harness.repository.updates.filter(
            (update) => update.patch.status === 'complete'
        )
        expect(completeUpdates).toHaveLength(1)
        const terminals = harness.target.events.filter((event) => event.type === 'done')
        expect(terminals).toHaveLength(1)
    })

    it('lỗi ghi giữa stream không làm dừng stream', async () => {
        const harness = createHarness()
        await harness.startSession()
        harness.repository.updateFailure = fail('STORAGE_WRITE_FAILED', 'disk')

        harness.emit({ type: 'delta', content: 'a' })
        harness.emit({ type: 'delta', content: 'b' })
        harness.emit({ type: 'done' })

        await waitIdle(harness)

        expect(harness.target.events.at(-1)).toMatchObject({ type: 'done' })
        expect(harness.service.activeCount()).toBe(0)
    })

    it('cửa sổ đóng giữa stream: ghi interrupted và dọn luồng', async () => {
        const harness = createHarness()
        await harness.startSession()
        harness.emit({ type: 'delta', content: 'dở' })

        // Giống stream manager thật: manager đăng ký listener vòng đời trên target.
        harness.manager.lastTarget?.onGone(() => undefined)
        harness.target.goAway()

        await waitIdle(harness)

        expect(harness.repository.session?.messages[1]).toMatchObject({
            status: 'interrupted',
            content: 'dở'
        })
    })

    it('getActive cắt nội dung theo trần bộ nhớ của F6', async () => {
        const harness = createHarness()
        await harness.startSession()
        harness.emit({
            type: 'delta',
            content: 'x'.repeat(MAX_CHAT_SNAPSHOT_LENGTH + 100),
            reasoning: 'y'.repeat(MAX_CHAT_SNAPSHOT_LENGTH + 100)
        })

        const snapshot = harness.service.getActive()

        expect(snapshot.streams[0].content).toHaveLength(MAX_CHAT_SNAPSHOT_LENGTH)
        expect(snapshot.streams[0].reasoning).toHaveLength(MAX_CHAT_SNAPSHOT_LENGTH)
    })

    it('không ghi nội dung tin nhắn vào log', async () => {
        const logger = {
            debug: vi.fn(),
            info: vi.fn(),
            warn: vi.fn(),
            error: vi.fn()
        }
        const harness = createHarness({ logger })
        harness.maybeAutoTitle.mockRejectedValue(new Error('hỏng'))

        await harness.startSession()

        const serialized = JSON.stringify([
            logger.debug.mock.calls,
            logger.info.mock.calls,
            logger.warn.mock.calls,
            logger.error.mock.calls
        ])
        expect(serialized).not.toContain('Xin chào')
    })
})

describe('chat service — abort / retry / active snapshot', () => {
    it('hủy luồng: ghi interrupted, trả aborted true; gọi lại trả false', async () => {
        const harness = createHarness()
        await harness.startSession()
        harness.emit({ type: 'delta', content: 'dở' })

        const abort = await harness.service.abort(SESSION_ID)
        const again = await harness.service.abort(SESSION_ID)

        expect(abort).toEqual({ ok: true, data: { aborted: true } })
        expect(again).toEqual({ ok: true, data: { aborted: false } })
        expect(harness.manager.aborts).toHaveLength(1)
        expect(harness.repository.session?.messages[1]).toMatchObject({
            status: 'interrupted',
            content: 'dở'
        })
    })

    it('hủy vẫn kết thúc khi F3 không phát terminal trong thời gian chờ', async () => {
        const harness = createHarness()
        await harness.startSession()
        harness.manager.abortMode = 'none'

        const result = await harness.service.abort(SESSION_ID)

        expect(result).toEqual({ ok: true, data: { aborted: true } })
        expect(harness.repository.session?.messages[1]).toMatchObject({ status: 'interrupted' })
        expect(harness.service.activeCount()).toBe(0)
    })

    it('retry dùng lại id câu trả lời lỗi, reset nội dung và mở stream mới', async () => {
        const existing = storedMessage('assistant', 'dở', 'error', {
            error: { code: 'NETWORK_ERROR' }
        })
        const harness = createHarness({
            session: makeSession([storedMessage('user', 'Câu hỏi'), existing])
        })

        const result = await harness.service.retry({
            sessionId: SESSION_ID,
            target: harness.target.target
        })

        expect(result.ok).toBe(true)
        if (!result.ok) return
        expect(result.data.assistantMessage).toMatchObject({
            id: existing.id,
            content: '',
            status: 'streaming'
        })
        expect(harness.repository.updates[0]).toMatchObject({
            messageId: existing.id,
            patch: { content: '', reasoning: '', status: 'streaming' }
        })
        expect(harness.manager.requests[0].messages).toEqual([{ role: 'user', content: 'Câu hỏi' }])

        harness.emit({ type: 'delta', content: 'Trả lời mới' })
        harness.emit({ type: 'done' })
        await waitIdle(harness)

        expect(harness.repository.session?.messages[1]).toMatchObject({
            id: existing.id,
            status: 'complete',
            content: 'Trả lời mới'
        })
    })

    it('retry bị từ chối khi câu trả lời cuối đã complete hoặc đang stream', async () => {
        const completeHarness = createHarness({
            session: makeSession([
                storedMessage('user', 'Câu hỏi'),
                storedMessage('assistant', 'Xong', 'complete')
            ])
        })
        expect(
            await completeHarness.service.retry({
                sessionId: SESSION_ID,
                target: completeHarness.target.target
            })
        ).toMatchObject({ ok: false, error: { code: 'NOTHING_TO_RETRY' } })
        expect(completeHarness.repository.updateMessage).not.toHaveBeenCalled()
    })

    it('retry bị từ chối khi session đang có stream', async () => {
        const harness = createHarness({
            session: makeSession([
                storedMessage('user', 'Câu hỏi'),
                storedMessage('assistant', 'dở', 'error')
            ])
        })
        await harness.startSession()

        const result = await harness.service.retry({
            sessionId: SESSION_ID,
            target: harness.target.target
        })

        expect(result).toMatchObject({ ok: false, error: { code: 'SESSION_BUSY' } })
        expect(harness.manager.start).toHaveBeenCalledTimes(1)
    })

    it('getActive trả nội dung/reasoning đã cộng dồn và lastSeq', async () => {
        const harness = createHarness()
        await harness.startSession()
        harness.emit({ type: 'started' })
        harness.emit({ type: 'delta', reasoning: 'Nghĩ', content: 'Xin' })

        const snapshot = harness.service.getActive()

        expect(snapshot.streams).toHaveLength(1)
        expect(snapshot.streams[0]).toMatchObject({
            sessionId: SESSION_ID,
            content: 'Xin',
            reasoning: 'Nghĩ'
        })
        expect(snapshot.streams[0].lastSeq).toBeGreaterThanOrEqual(1)
        expect(snapshot.streams[0].requestId).toBe(harness.manager.lastRequestId)
    })

    it('shutdown hủy mọi session và ghi interrupted trong thời gian cho phép', async () => {
        const harness = createHarness({ session: makeSession([], SESSION_ID) })
        await harness.startSession()

        // Tạo luồng thứ hai ở session khác bằng cách đổi session hiện tại.
        harness.repository.session = makeSession([], OTHER_SESSION_ID)
        await harness.service.submit({
            sessionId: OTHER_SESSION_ID,
            text: 'Tin hai',
            target: harness.target.target
        })
        expect(harness.service.activeCount()).toBe(2)

        harness.manager.abortMode = 'none'
        await harness.service.shutdown()

        expect(harness.service.activeCount()).toBe(0)
        const statuses = harness.repository.session?.messages
            .filter((message) => message.role === 'assistant')
            .map((message) => message.status)
        expect(statuses).toEqual(['interrupted'])
    })
})

describe('chat service — history truncation', () => {
    it('trả historyTruncated và gửi tối đa MAX_CHAT_MESSAGES tin', async () => {
        const messages = Array.from({ length: MAX_CHAT_MESSAGES + 5 }, (_, index) =>
            storedMessage(index % 2 === 0 ? 'user' : 'assistant', `tin ${index}`)
        )
        const harness = createHarness({ session: makeSession(messages) })

        const result = await harness.startSession()

        expect(result.ok).toBe(true)
        if (!result.ok) return
        expect(result.data.historyTruncated).toBe(true)
        expect(harness.manager.requests[0].messages).toHaveLength(MAX_CHAT_MESSAGES)
        expect(harness.manager.requests[0].messages.at(-1)).toEqual({
            role: 'user',
            content: 'Xin chào'
        })
    })
})

// ─────────────────────────── F10: tệp đính kèm trong orchestrator ───────────────────────────

function attachmentMeta(overrides: Partial<AttachmentMeta> = {}): AttachmentMeta {
    return {
        id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
        workspaceId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
        path: 'src/app.ts',
        name: 'app.ts',
        language: 'typescript',
        range: null,
        totalLines: 3,
        sentLines: 3,
        sizeBytes: 30,
        tokenEstimate: 8,
        redactions: { count: 0, types: [] },
        contentSha256: 'c'.repeat(64),
        ...overrides
    }
}

function storedAttachmentFromMeta(
    meta: AttachmentMeta
): NonNullable<StoredMessage['attachments']>[number] {
    return {
        workspaceId: meta.workspaceId,
        path: meta.path,
        name: meta.name,
        language: meta.language,
        range: meta.range,
        totalLines: meta.totalLines,
        sentLines: meta.sentLines,
        sizeBytes: meta.sizeBytes,
        tokenEstimate: meta.tokenEstimate,
        redactions: meta.redactions
    }
}

interface FakeAttachmentPort {
    port: ChatAttachmentsPort
    submission: AttachmentSubmission
    resolveForSubmit: ReturnType<typeof vi.fn>
    ensureConsent: ReturnType<typeof vi.fn>
    hasConsent: ReturnType<typeof vi.fn>
    buildCurrentContent: ReturnType<typeof vi.fn>
    consume: ReturnType<typeof vi.fn>
    getSnapshot: ReturnType<typeof vi.fn>
    clearSession: ReturnType<typeof vi.fn>
}

function createFakeAttachmentPort(): FakeAttachmentPort {
    const meta = attachmentMeta()
    const submission: AttachmentSubmission = { entries: [{ meta, text: 'TỆP_SENTINEL_NỘI_DUNG' }] }
    const resolveForSubmit = vi.fn(() => ok(submission))
    const ensureConsent = vi.fn(async () => ok({}))
    const hasConsent = vi.fn(() => true)
    const buildCurrentContent = vi.fn(() => ok('KHỐI_TỆP_ĐÃ_GỬI\nXin chào'))
    const consume = vi.fn()
    const getSnapshot = vi.fn(() => submission as AttachmentSubmission | null)
    const clearSession = vi.fn()
    const port: ChatAttachmentsPort = {
        resolveForSubmit,
        ensureConsent,
        hasConsent,
        buildCurrentContent,
        consume,
        getSnapshot,
        clearSession
    }
    return {
        port,
        submission,
        resolveForSubmit,
        ensureConsent,
        hasConsent,
        buildCurrentContent,
        consume,
        getSnapshot,
        clearSession
    }
}

describe('chat service — F10 tệp đính kèm', () => {
    it('submit: xác thực → consent → khối nội dung → lưu metadata → consume → stream', async () => {
        const fake = createFakeAttachmentPort()
        fake.buildCurrentContent.mockReturnValue(ok('KHỐI_TỆP_ĐÃ_GỬI\nXin chào'))
        const harness = createHarness({ attachments: fake.port })
        const meta = fake.submission.entries[0].meta

        const result = await harness.service.submit({
            sessionId: SESSION_ID,
            text: 'Xin chào',
            target: harness.target.target,
            attachmentIds: [meta.id]
        })

        expect(result.ok).toBe(true)
        expect(fake.resolveForSubmit).toHaveBeenCalledTimes(2)
        expect(fake.resolveForSubmit).toHaveBeenNthCalledWith(1, 7, [meta.id])
        expect(fake.ensureConsent).toHaveBeenCalledWith(7)
        expect(fake.buildCurrentContent).toHaveBeenCalledWith(fake.submission, 'Xin chào')
        expect(harness.maybeAutoTitle).toHaveBeenCalledWith(SESSION_ID, 'Xin chào')

        // Request gửi API dùng khối đã dựng; văn bản người dùng đã nằm trong khối đó.
        expect(harness.manager.requests[0].messages.at(-1)).toEqual({
            role: 'user',
            content: 'KHỐI_TỆP_ĐÃ_GỬI\nXin chào'
        })
        // Lưu xuống đĩa: CHỈ văn bản người dùng gõ + metadata; KHÔNG nội dung/khối/id/hash.
        const appended = harness.repository.appended
        expect(appended[0]).toMatchObject({
            role: 'user',
            content: 'Xin chào',
            attachments: [
                {
                    workspaceId: meta.workspaceId,
                    path: meta.path,
                    name: meta.name,
                    language: meta.language,
                    range: null,
                    totalLines: 3,
                    sentLines: 3,
                    sizeBytes: 30,
                    tokenEstimate: 8,
                    redactions: { count: 0, types: [] }
                }
            ]
        })
        expect(appended[0].attachments?.[0]).not.toHaveProperty('id')
        expect(appended[0].attachments?.[0]).not.toHaveProperty('contentSha256')
        const persisted = JSON.stringify(appended)
        expect(persisted).not.toContain('TỆP_SENTINEL_NỘI_DUNG')
        expect(persisted).not.toContain('KHỐI_TỆP_ĐÃ_GỬI')
        expect(fake.consume).toHaveBeenCalledTimes(1)
        expect(fake.consume).toHaveBeenCalledWith(
            fake.submission,
            SESSION_ID,
            (result as { ok: true; data: ChatSubmitData }).data.userMessage.id
        )
    })

    it('consent bị từ chối: không lưu gì, không consume, không auto-title, không stream', async () => {
        const fake = createFakeAttachmentPort()
        fake.ensureConsent.mockResolvedValue(fail('CONSENT_DECLINED', 'Bạn đã hủy'))
        const harness = createHarness({ attachments: fake.port })

        const result = await harness.service.submit({
            sessionId: SESSION_ID,
            text: 'Xin chào',
            target: harness.target.target,
            attachmentIds: [fake.submission.entries[0].meta.id]
        })

        expect(result).toMatchObject({ ok: false, error: { code: 'CONSENT_DECLINED' } })
        expect(harness.repository.appendMessage).not.toHaveBeenCalled()
        expect(fake.consume).not.toHaveBeenCalled()
        expect(harness.manager.start).not.toHaveBeenCalled()
        expect(harness.maybeAutoTitle).not.toHaveBeenCalled()
        expect(fake.buildCurrentContent).not.toHaveBeenCalled()
    })

    it('precondition sai thì không hỏi consent và không chạm tệp đính kèm', async () => {
        const fake = createFakeAttachmentPort()
        const harness = createHarness({ session: null, attachments: fake.port })
        const result = await harness.service.submit({
            sessionId: SESSION_ID,
            text: 'Xin chào',
            target: harness.target.target,
            attachmentIds: [fake.submission.entries[0].meta.id]
        })
        expect(result).toMatchObject({ ok: false, error: { code: 'SESSION_NOT_FOUND' } })
        expect(fake.resolveForSubmit).not.toHaveBeenCalled()
        expect(fake.ensureConsent).not.toHaveBeenCalled()
        expect(fake.consume).not.toHaveBeenCalled()
    })

    it('vượt giới hạn ngữ cảnh của lượt hiện tại → CONTEXT_TOO_LARGE, không lưu/consume', async () => {
        const fake = createFakeAttachmentPort()
        fake.buildCurrentContent.mockReturnValue(ok('x'.repeat(MAX_CHAT_TOTAL_LENGTH + 1)))
        const harness = createHarness({ attachments: fake.port })
        const result = await harness.service.submit({
            sessionId: SESSION_ID,
            text: 'Xin chào',
            target: harness.target.target,
            attachmentIds: [fake.submission.entries[0].meta.id]
        })
        expect(result).toMatchObject({ ok: false, error: { code: 'CONTEXT_TOO_LARGE' } })
        expect(harness.repository.appendMessage).not.toHaveBeenCalled()
        expect(fake.consume).not.toHaveBeenCalled()
        expect(harness.manager.start).not.toHaveBeenCalled()
    })

    it('workspace đổi giữa consent và khóa → WORKSPACE_CHANGED, pending không bị tiêu thụ', async () => {
        const fake = createFakeAttachmentPort()
        fake.resolveForSubmit
            .mockReturnValueOnce(ok(fake.submission))
            .mockReturnValueOnce(fail('WORKSPACE_CHANGED', 'đã đổi'))
        const harness = createHarness({ attachments: fake.port })
        const result = await harness.service.submit({
            sessionId: SESSION_ID,
            text: 'Xin chào',
            target: harness.target.target,
            attachmentIds: [fake.submission.entries[0].meta.id]
        })
        expect(result).toMatchObject({ ok: false, error: { code: 'WORKSPACE_CHANGED' } })
        expect(fake.ensureConsent).toHaveBeenCalledTimes(1)
        expect(fake.consume).not.toHaveBeenCalled()
        expect(harness.repository.appendMessage).not.toHaveBeenCalled()
    })

    it('KHÔNG giữ khóa session trong lúc hộp thoại consent đang mở (abort vẫn chạy được)', async () => {
        const fake = createFakeAttachmentPort()
        let releaseConsent: (value: Result<Record<string, never>>) => void = () => undefined
        fake.ensureConsent.mockImplementation(
            () =>
                new Promise<Result<Record<string, never>>>((resolve) => {
                    releaseConsent = resolve
                })
        )
        const harness = createHarness({ attachments: fake.port })
        const submitPromise = harness.service.submit({
            sessionId: SESSION_ID,
            text: 'Xin chào',
            target: harness.target.target,
            attachmentIds: [fake.submission.entries[0].meta.id]
        })

        await vi.waitFor(() => expect(fake.ensureConsent).toHaveBeenCalled())
        // Trong lúc dialog mở, abort (cùng khóa session) vẫn hoàn tất ngay.
        const aborted = await harness.service.abort(SESSION_ID)
        expect(aborted).toEqual({ ok: true, data: { aborted: false } })
        expect(harness.repository.appendMessage).not.toHaveBeenCalled()

        releaseConsent(ok({}))
        const result = await submitPromise
        expect(result.ok).toBe(true)
        expect(fake.consume).toHaveBeenCalledTimes(1)
    })

    it('retry dùng snapshot đã gửi (không đọc lại tệp), gửi lại đúng nội dung hiện tại', async () => {
        const meta = attachmentMeta()
        const session = makeSession([
            storedMessage('user', 'Giải thích tệp', 'complete', {
                attachments: [storedAttachmentFromMeta(meta)]
            }),
            storedMessage('assistant', '', 'error', { error: { code: 'TIMEOUT' } })
        ])
        const fake = createFakeAttachmentPort()
        fake.buildCurrentContent.mockReturnValue(ok('SNAPSHOT_BLOCK\nGiải thích tệp'))
        const harness = createHarness({ session, attachments: fake.port })

        const result = await harness.service.retry({
            sessionId: SESSION_ID,
            target: harness.target.target
        })

        expect(result.ok).toBe(true)
        expect(fake.getSnapshot).toHaveBeenCalledWith(SESSION_ID, session.messages[0].id)
        expect(fake.resolveForSubmit).not.toHaveBeenCalled()
        expect(harness.manager.requests[0].messages.at(-1)).toEqual({
            role: 'user',
            content: 'SNAPSHOT_BLOCK\nGiải thích tệp'
        })
    })

    it('retry khi snapshot bị mất → ATTACHMENT_SNAPSHOT_UNAVAILABLE, không reset/không stream', async () => {
        const meta = attachmentMeta()
        const session = makeSession([
            storedMessage('user', 'Giải thích tệp', 'complete', {
                attachments: [storedAttachmentFromMeta(meta)]
            }),
            storedMessage('assistant', 'đã trả lời dở', 'interrupted')
        ])
        const fake = createFakeAttachmentPort()
        fake.getSnapshot.mockReturnValue(null)
        const harness = createHarness({ session, attachments: fake.port })
        const result = await harness.service.retry({
            sessionId: SESSION_ID,
            target: harness.target.target
        })
        expect(result).toMatchObject({
            ok: false,
            error: { code: 'ATTACHMENT_SNAPSHOT_UNAVAILABLE' }
        })
        expect(harness.repository.updateMessage).not.toHaveBeenCalled()
        expect(harness.manager.start).not.toHaveBeenCalled()
    })

    it('retry có consent reset → hỏi lại native dialog (ngoài khóa) trước khi dùng snapshot', async () => {
        const meta = attachmentMeta()
        const session = makeSession([
            storedMessage('user', 'Giải thích tệp', 'complete', {
                attachments: [storedAttachmentFromMeta(meta)]
            }),
            storedMessage('assistant', '', 'error', { error: { code: 'TIMEOUT' } })
        ])
        const fake = createFakeAttachmentPort()
        let consented = false
        fake.hasConsent.mockImplementation(() => consented)
        fake.ensureConsent.mockImplementation(async () => {
            consented = true
            return ok({})
        })
        const harness = createHarness({ session, attachments: fake.port })
        const result = await harness.service.retry({
            sessionId: SESSION_ID,
            target: harness.target.target
        })
        expect(result.ok).toBe(true)
        expect(fake.ensureConsent).toHaveBeenCalledWith(7)
    })

    it('lượt cũ có tệp chỉ gửi ghi chú đường dẫn + dải dòng, không gửi lại nội dung', async () => {
        const meta = attachmentMeta({
            path: 'src/old.ts',
            name: 'old.ts',
            range: { startLine: 2, endLine: 4 }
        })
        const session = makeSession([
            storedMessage('user', 'Câu hỏi cũ', 'complete', {
                attachments: [storedAttachmentFromMeta(meta)]
            }),
            storedMessage('assistant', 'Trả lời cũ', 'complete')
        ])
        const harness = createHarness({ session })
        const result = await harness.startSession()
        expect(result.ok).toBe(true)
        const oldUser = harness.manager.requests[0].messages[0]
        expect(oldUser.role).toBe('user')
        expect(oldUser.content).toContain('Câu hỏi cũ')
        expect(oldUser.content).toContain('src/old.ts dòng 2-4')
        expect(oldUser.content).toContain('không gửi lại')
    })

    it('lịch sử bị cắt vẫn giữ nguyên tệp đính kèm của lượt hiện tại', async () => {
        const fake = createFakeAttachmentPort()
        const bigCurrent = `KHỐI_TỆP_HIỆN_TAI\n${'y'.repeat(250_000)}`
        fake.buildCurrentContent.mockReturnValue(ok(bigCurrent))
        const messages = Array.from({ length: 10 }, (_, index) =>
            storedMessage(index % 2 === 0 ? 'user' : 'assistant', 'z'.repeat(30_000))
        )
        const harness = createHarness({ session: makeSession(messages), attachments: fake.port })
        const result = await harness.service.submit({
            sessionId: SESSION_ID,
            text: 'Xin chào',
            target: harness.target.target,
            attachmentIds: [fake.submission.entries[0].meta.id]
        })
        expect(result.ok).toBe(true)
        if (!result.ok) return
        expect(result.data.historyTruncated).toBe(true)
        const sent = harness.manager.requests[0].messages
        expect(sent.at(-1)).toEqual({ role: 'user', content: bigCurrent })
        expect(sent.reduce((sum, message) => sum + message.content.length, 0)).toBeLessThanOrEqual(
            MAX_CHAT_TOTAL_LENGTH
        )
    })
})
