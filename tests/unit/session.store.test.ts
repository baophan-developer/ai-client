import { toast } from 'sonner'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DEFAULT_SESSION_TITLE } from '@/shared/constants/session.constants'
import type { SessionIndexEntry } from '@/shared/validators/session.schema'

const clientMock = vi.hoisted(() => ({
    list: vi.fn(),
    create: vi.fn(),
    rename: vi.fn(),
    remove: vi.fn(),
    get: vi.fn(),
    onChanged: vi.fn()
}))

vi.mock('@/infrastructure/storage/session.client', () => ({ sessionClient: clientMock }))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

import {
    resetSessionsForTests,
    useSessionStore,
    type SessionsState
} from '@/features/sessions/store/session.store'
import {
    acquireSessionsSubscription,
    getSessionsSubscriptionCount,
    releaseSessionsSubscription,
    resetSessionsSubscriptionForTests
} from '@/features/sessions/services/session.subscription'

const AT = '2026-01-02T03:04:05.000Z'
const ID_A = '11111111-1111-4111-8111-111111111111'
const ID_B = '22222222-2222-4222-8222-222222222222'
const ID_C = '33333333-3333-4333-8333-333333333333'

/** Tạo entry index. */
function entry(
    id: string,
    title: string,
    overrides: Partial<SessionIndexEntry> = {}
): SessionIndexEntry {
    return {
        id,
        title,
        createdAt: AT,
        updatedAt: AT,
        messageCount: 0,
        ...overrides
    }
}

/** Bọc danh sách trong kết quả IPC thành công. */
function listResult(sessions: SessionIndexEntry[]): {
    ok: true
    data: { sessions: SessionIndexEntry[] }
} {
    return { ok: true, data: { sessions } }
}

const store = (): SessionsState => useSessionStore.getState()

describe('session store', () => {
    beforeEach(() => {
        vi.useRealTimers()
        vi.clearAllMocks()
        resetSessionsForTests()
        resetSessionsSubscriptionForTests()
        clientMock.list.mockResolvedValue(listResult([]))
        clientMock.create.mockResolvedValue({
            ok: true,
            data: { session: entry(ID_A, DEFAULT_SESSION_TITLE) }
        })
        clientMock.rename.mockImplementation(async (id: string, title: string) => ({
            ok: true,
            data: { session: entry(id, title) }
        }))
        clientMock.remove.mockResolvedValue({ ok: true, data: { id: ID_A } })
        clientMock.onChanged.mockImplementation(() => () => undefined)
    })

    afterEach(() => {
        resetSessionsForTests()
        resetSessionsSubscriptionForTests()
    })

    it('tải danh sách đã sắp xếp và chọn session mới nhất', async () => {
        clientMock.list.mockResolvedValue(
            listResult([
                entry(ID_A, 'Cũ', { updatedAt: '2026-01-01T00:00:00.000Z' }),
                entry(ID_B, 'Mới', { updatedAt: '2026-01-03T00:00:00.000Z' })
            ])
        )

        await store().load()

        expect(store().sessions.map((item) => item.id)).toEqual([ID_B, ID_A])
        expect(store().activeSessionId).toBe(ID_B)
        expect(store().phase).toBe('ready')
    })

    it('D2: danh sách rỗng thì tự tạo đúng một session dù load gọi chồng', async () => {
        await Promise.all([store().load(), store().load()])

        expect(clientMock.list).toHaveBeenCalledTimes(1)
        expect(clientMock.create).toHaveBeenCalledTimes(1)
        expect(store().sessions).toHaveLength(1)
        expect(store().activeSessionId).toBe(ID_A)
    })

    it('D3: session đang mở rỗng thì tái sử dụng, không tạo thêm', async () => {
        clientMock.list.mockResolvedValue(listResult([entry(ID_A, 'Rỗng', { messageCount: 0 })]))
        await store().load()
        clientMock.create.mockClear()

        await store().createSession()

        expect(clientMock.create).not.toHaveBeenCalled()
        expect(store().activeSessionId).toBe(ID_A)
    })

    it('D3: session đang mở đã có tin nhắn thì tạo session mới và kích hoạt nó', async () => {
        clientMock.list.mockResolvedValue(
            listResult([entry(ID_A, 'Có tin nhắn', { messageCount: 2 })])
        )
        await store().load()
        clientMock.create.mockResolvedValue({
            ok: true,
            data: {
                session: entry(ID_B, DEFAULT_SESSION_TITLE, {
                    updatedAt: '2026-01-04T00:00:00.000Z'
                })
            }
        })

        await store().createSession()

        expect(clientMock.create).toHaveBeenCalledTimes(1)
        expect(store().sessions[0].id).toBe(ID_B)
        expect(store().activeSessionId).toBe(ID_B)
    })

    it('bỏ qua select với id không có trong danh sách', async () => {
        clientMock.list.mockResolvedValue(listResult([entry(ID_A, 'A')]))
        await store().load()

        store().selectSession('99999999-9999-4999-8999-999999999999')

        expect(store().activeSessionId).toBe(ID_A)
    })

    it('đổi tên optimistic: cập nhật ngay, rồi sắp xếp lại theo kết quả Main', async () => {
        clientMock.list.mockResolvedValue(
            listResult([
                entry(ID_B, 'B', { updatedAt: '2026-01-03T00:00:00.000Z' }),
                entry(ID_A, 'A', { updatedAt: '2026-01-01T00:00:00.000Z' })
            ])
        )
        await store().load()
        clientMock.rename.mockResolvedValue({
            ok: true,
            data: {
                session: entry(ID_A, 'Tên mới', { updatedAt: '2026-01-04T00:00:00.000Z' })
            }
        })

        const saving = store().renameSession(ID_A, 'Tên mới')
        expect(store().sessions.find((item) => item.id === ID_A)?.title).toBe('Tên mới')

        const saved = await saving

        expect(saved).toBe(true)
        expect(store().sessions[0].id).toBe(ID_A)
        expect(store().pendingRenameIds).toEqual([])
    })

    it('hoàn tác đổi tên khi Main từ chối và báo toast', async () => {
        clientMock.list.mockResolvedValue(listResult([entry(ID_A, 'Gốc')]))
        await store().load()
        clientMock.rename.mockResolvedValue({
            ok: false,
            error: { code: 'STORAGE_WRITE_FAILED', message: 'hỏng' }
        })

        const saved = await store().renameSession(ID_A, 'Mới')

        expect(saved).toBe(false)
        expect(store().sessions[0].title).toBe('Gốc')
        expect(store().pendingRenameIds).toEqual([])
        expect(toast.error).toHaveBeenCalledTimes(1)
    })

    it('không gửi IPC khi tiêu đề không hợp lệ', async () => {
        clientMock.list.mockResolvedValue(listResult([entry(ID_A, 'Gốc')]))
        await store().load()
        clientMock.rename.mockClear()

        const saved = await store().renameSession(ID_A, '   ')

        expect(saved).toBe(false)
        expect(clientMock.rename).not.toHaveBeenCalled()
        expect(toast.error).toHaveBeenCalledTimes(1)
    })

    it('D6: xóa session đang mở ở giữa thì mở session bên dưới', async () => {
        clientMock.list.mockResolvedValue(
            listResult([
                entry(ID_A, 'A', { updatedAt: '2026-01-03T00:00:00.000Z' }),
                entry(ID_B, 'B', { updatedAt: '2026-01-02T00:00:00.000Z' }),
                entry(ID_C, 'C', { updatedAt: '2026-01-01T00:00:00.000Z' })
            ])
        )
        await store().load()
        store().selectSession(ID_B)

        const nextActive = await store().deleteSession(ID_B)

        expect(nextActive).toBe(ID_C)
        expect(store().activeSessionId).toBe(ID_C)
        expect(store().sessions.map((item) => item.id)).toEqual([ID_A, ID_C])
    })

    it('D6: xóa session đang mở là cuối danh sách thì mở session bên trên', async () => {
        clientMock.list.mockResolvedValue(
            listResult([
                entry(ID_A, 'A', { updatedAt: '2026-01-03T00:00:00.000Z' }),
                entry(ID_B, 'B', { updatedAt: '2026-01-02T00:00:00.000Z' })
            ])
        )
        await store().load()
        store().selectSession(ID_B)

        const nextActive = await store().deleteSession(ID_B)

        expect(nextActive).toBe(ID_A)
    })

    it('D6: xóa session không phải session đang mở thì giữ nguyên lựa chọn', async () => {
        clientMock.list.mockResolvedValue(
            listResult([
                entry(ID_A, 'A', { updatedAt: '2026-01-03T00:00:00.000Z' }),
                entry(ID_B, 'B', { updatedAt: '2026-01-02T00:00:00.000Z' })
            ])
        )
        await store().load()
        store().selectSession(ID_A)

        const nextActive = await store().deleteSession(ID_B)

        expect(nextActive).toBe(ID_A)
        expect(store().activeSessionId).toBe(ID_A)
    })

    it('D6: xóa session duy nhất thì tự tạo session mới', async () => {
        clientMock.list.mockResolvedValue(listResult([entry(ID_A, 'A')]))
        await store().load()
        clientMock.create.mockResolvedValue({
            ok: true,
            data: { session: entry(ID_B, DEFAULT_SESSION_TITLE) }
        })

        const nextActive = await store().deleteSession(ID_A)

        expect(clientMock.create).toHaveBeenCalledTimes(1)
        expect(nextActive).toBe(ID_B)
        expect(store().sessions.map((item) => item.id)).toEqual([ID_B])
    })

    it('không xóa hai lần khi thao tác đang chờ', async () => {
        clientMock.list.mockResolvedValue(listResult([entry(ID_A, 'A')]))
        await store().load()

        let completeRemove: () => void = () => undefined
        clientMock.remove.mockImplementation(
            () =>
                new Promise((resolve) => {
                    completeRemove = () => resolve({ ok: true, data: { id: ID_A } })
                })
        )

        const first = store().deleteSession(ID_A)
        const second = store().deleteSession(ID_A)
        completeRemove()
        await Promise.all([first, second])

        expect(clientMock.remove).toHaveBeenCalledTimes(1)
    })

    it('áp dụng sự kiện upserted/removed idempotent và chịu được lệch thứ tự', async () => {
        clientMock.list.mockResolvedValue(listResult([entry(ID_A, 'A')]))
        await store().load()

        store().applyChange({
            type: 'upserted',
            session: entry(ID_B, 'B', { updatedAt: '2026-01-04T00:00:00.000Z' })
        })
        store().applyChange({
            type: 'upserted',
            session: entry(ID_B, 'B', { updatedAt: '2026-01-04T00:00:00.000Z' })
        })

        expect(store().sessions.map((item) => item.id)).toEqual([ID_B, ID_A])

        store().applyChange({ type: 'removed', id: ID_A })
        store().applyChange({ type: 'removed', id: ID_A })

        expect(store().sessions.map((item) => item.id)).toEqual([ID_B])

        // Sự kiện đến muộn cho session vừa bị xóa (không có trong danh sách) được bỏ qua an toàn.
        store().applyChange({ type: 'removed', id: ID_C })
        expect(store().sessions.map((item) => item.id)).toEqual([ID_B])
    })

    it('sự kiện removed cho session đang mở thì chuyển sang session kế tiếp', async () => {
        clientMock.list.mockResolvedValue(
            listResult([
                entry(ID_A, 'A', { updatedAt: '2026-01-03T00:00:00.000Z' }),
                entry(ID_B, 'B', { updatedAt: '2026-01-02T00:00:00.000Z' })
            ])
        )
        await store().load()
        store().selectSession(ID_A)

        store().applyChange({ type: 'removed', id: ID_A })

        expect(store().activeSessionId).toBe(ID_B)
    })

    it('sự kiện reloaded tải lại danh sách', async () => {
        await store().load()
        clientMock.list.mockClear()
        clientMock.list.mockResolvedValue(listResult([entry(ID_B, 'B')]))

        store().applyChange({ type: 'reloaded' })
        await Promise.resolve()
        await Promise.resolve()

        expect(clientMock.list).toHaveBeenCalled()
        expect(store().sessions.map((item) => item.id)).toEqual([ID_B])
    })

    it('lỗi tải danh sách đặt phase error và giữ lỗi đã map', async () => {
        clientMock.list.mockResolvedValue({
            ok: false,
            error: { code: 'STORAGE_READ_FAILED', message: 'raw' }
        })

        await store().load()

        expect(store().phase).toBe('error')
        expect(store().error).toEqual({
            code: 'STORAGE_READ_FAILED',
            message: 'Không đọc được dữ liệu session đã lưu.'
        })
    })

    it('chỉ có một subscription thật dù acquire nhiều lần', () => {
        acquireSessionsSubscription()
        acquireSessionsSubscription()

        expect(clientMock.onChanged).toHaveBeenCalledTimes(1)
        expect(getSessionsSubscriptionCount()).toBe(1)

        releaseSessionsSubscription()
        expect(getSessionsSubscriptionCount()).toBe(1)

        releaseSessionsSubscription()
        expect(getSessionsSubscriptionCount()).toBe(0)
    })
})
