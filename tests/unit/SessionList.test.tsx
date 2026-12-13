import { act, fireEvent, render, renderHook, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { SessionList } from '@/features/sessions/components/SessionList'
import { SessionSidebar } from '@/components/layout/SessionSidebar'
import { resetSessionsForTests } from '@/features/sessions/store/session.store'
import { resetSessionsSubscriptionForTests } from '@/features/sessions/services/session.subscription'
import { SESSIONS_MESSAGES } from '@/features/sessions/sessions.constants'
import { useNow } from '@/shared/hooks/useNow'
import { useSessionActivityStore } from '@/shared/stores/sessionActivity.store'
import type { SessionIndexEntry } from '@/shared/validators/session.schema'
import { installMockApi } from '../mocks/api'

const AT = '2026-01-02T03:04:05.000Z'
/** Thời điểm "bây giờ" để nhãn tương đối ổn định là "vừa xong". */
const NOW = new Date().toISOString()
const ID_A = '11111111-1111-4111-8111-111111111111'
const ID_B = '22222222-2222-4222-8222-222222222222'

/** Tạo entry session cho mock. */
function entry(
    id: string,
    title: string,
    overrides: Partial<SessionIndexEntry> = {}
): SessionIndexEntry {
    return { id, title, createdAt: AT, updatedAt: NOW, messageCount: 0, ...overrides }
}

describe('SessionList (F5 sidebar)', () => {
    let api: ReturnType<typeof installMockApi>

    beforeEach(() => {
        api = installMockApi()
        resetSessionsForTests()
        resetSessionsSubscriptionForTests()
        useSessionActivityStore.getState().setGeneratingSessions([])
        api.getStorageStatus.mockResolvedValue({
            ok: true,
            data: { readOnly: false, writeHealthy: true, notices: [] }
        })
    })

    afterEach(() => {
        resetSessionsForTests()
        resetSessionsSubscriptionForTests()
        vi.useRealTimers()
    })

    /** Render danh sách với tập session cho trước. */
    function renderList(sessions: SessionIndexEntry[]): void {
        api.listSessions.mockResolvedValue({ ok: true, data: { sessions } })
        render(<SessionList />)
    }

    it('render tiêu đề, thời gian tương đối và đánh dấu session đang mở', async () => {
        renderList([entry(ID_A, 'Session A'), entry(ID_B, 'Session B')])

        const first = await screen.findByRole('button', { name: /^Session A/ })
        const second = screen.getByRole('button', { name: /^Session B/ })

        expect(first).toHaveAttribute('aria-current', 'true')
        expect(first).toHaveAttribute('title', 'Session A')
        expect(second).not.toHaveAttribute('aria-current')
        expect(screen.getAllByText('vừa xong')).toHaveLength(2)
    })

    it('hiện chỉ báo đang tạo phản hồi cho session có luồng chat', async () => {
        renderList([entry(ID_A, 'Session A'), entry(ID_B, 'Session B')])

        const first = await screen.findByRole('button', { name: /^Session A/ })

        act(() => {
            useSessionActivityStore.getState().setSessionGenerating(ID_A, true)
        })

        expect(screen.getByText(SESSIONS_MESSAGES.generatingIndicator)).toBeInTheDocument()
        expect(first.closest('li')).toHaveAttribute('aria-busy', 'true')

        act(() => {
            useSessionActivityStore.getState().setSessionGenerating(ID_A, false)
        })

        expect(screen.queryByText(SESSIONS_MESSAGES.generatingIndicator)).not.toBeInTheDocument()
        expect(first.closest('li')).not.toHaveAttribute('aria-busy')
    })

    it('hiển thị tiêu đề HTML-like dưới dạng văn bản thuần, không render HTML', async () => {
        const title = '<img src=x onerror=alert(1)>'
        renderList([entry(ID_A, title)])

        const text = await screen.findByText(title)

        expect(text.closest('button')).not.toBeNull()
        expect(document.querySelector('img')).toBeNull()
    })

    it('hiển thị tiêu đề rất dài (không khoảng trắng) nguyên văn trong tooltip', async () => {
        const title = 'x'.repeat(500)
        renderList([entry(ID_A, title)])

        const text = await screen.findByText(title)
        expect(text.closest('button')).toHaveAttribute('title', title)
    })

    it('hiển thị trạng thái rỗng khi chưa tạo được session nào', async () => {
        api.listSessions.mockResolvedValue({ ok: true, data: { sessions: [] } })
        api.createSession.mockResolvedValue({
            ok: false,
            error: { code: 'SESSION_LIMIT_REACHED', message: 'đầy' }
        })

        render(<SessionList />)

        expect(await screen.findByText(SESSIONS_MESSAGES.emptyTitle)).toBeInTheDocument()
    })

    it('mở menu thao tác và bắt đầu đổi tên inline', async () => {
        const user = userEvent.setup()
        renderList([entry(ID_A, 'Session A')])

        await user.click(await screen.findByRole('button', { name: 'Tùy chọn cho Session A' }))

        const dialog = await screen.findByRole('dialog')
        expect(within(dialog).getByText(SESSIONS_MESSAGES.actionsDescription)).toBeInTheDocument()

        await user.click(within(dialog).getByRole('button', { name: 'Đổi tên session' }))

        expect(await screen.findByLabelText(SESSIONS_MESSAGES.renameLabel)).toHaveValue('Session A')
    })

    it('mở menu thao tác bằng bàn phím', async () => {
        const user = userEvent.setup()
        renderList([entry(ID_A, 'Session A')])

        const actions = await screen.findByRole('button', {
            name: 'Tùy chọn cho Session A'
        })
        actions.focus()
        await user.keyboard('{Enter}')

        expect(await screen.findByRole('dialog')).toBeInTheDocument()
    })

    it('hiển thị skeleton tĩnh trong lúc tải danh sách', async () => {
        api.listSessions.mockReturnValue(new Promise(() => undefined))

        render(<SessionList />)

        expect(screen.getByLabelText(SESSIONS_MESSAGES.loadingLabel)).toHaveAttribute(
            'aria-busy',
            'true'
        )
    })

    it('lưu tên mới khi nhấn Enter (không phải lúc IME đang tổ hợp)', async () => {
        const user = userEvent.setup()
        renderList([entry(ID_A, 'Session A')])
        api.renameSession.mockResolvedValue({
            ok: true,
            data: { session: entry(ID_A, 'Tên mới', { updatedAt: '2026-01-03T00:00:00.000Z' }) }
        })

        await user.click(await screen.findByRole('button', { name: 'Tùy chọn cho Session A' }))
        await user.click(
            within(await screen.findByRole('dialog')).getByRole('button', {
                name: 'Đổi tên session'
            })
        )

        const input = await screen.findByLabelText(SESSIONS_MESSAGES.renameLabel)
        await user.clear(input)
        await user.type(input, 'Tên mới')
        await user.keyboard('{Enter}')

        await waitFor(() =>
            expect(api.renameSession).toHaveBeenCalledWith({ id: ID_A, title: 'Tên mới' })
        )
        expect(await screen.findByText('Tên mới')).toBeInTheDocument()
    })

    it('không lưu khi Enter đang xác nhận tổ hợp IME', async () => {
        const user = userEvent.setup()
        renderList([entry(ID_A, 'Session A')])

        await user.click(await screen.findByRole('button', { name: 'Tùy chọn cho Session A' }))
        await user.click(
            within(await screen.findByRole('dialog')).getByRole('button', {
                name: 'Đổi tên session'
            })
        )

        const input = await screen.findByLabelText(SESSIONS_MESSAGES.renameLabel)
        await user.clear(input)
        await user.type(input, 'Tiếng Việt')

        fireEvent.keyDown(input, { key: 'Enter', isComposing: true, keyCode: 229 })

        expect(api.renameSession).not.toHaveBeenCalled()
        expect(input).toBeInTheDocument()
    })

    it('hủy đổi tên khi nhấn Escape', async () => {
        const user = userEvent.setup()
        renderList([entry(ID_A, 'Session A')])

        await user.click(await screen.findByRole('button', { name: 'Tùy chọn cho Session A' }))
        await user.click(
            within(await screen.findByRole('dialog')).getByRole('button', {
                name: 'Đổi tên session'
            })
        )

        const input = await screen.findByLabelText(SESSIONS_MESSAGES.renameLabel)
        await user.type(input, 'x')
        await user.keyboard('{Escape}')

        await waitFor(() =>
            expect(screen.queryByLabelText(SESSIONS_MESSAGES.renameLabel)).not.toBeInTheDocument()
        )
        expect(api.renameSession).not.toHaveBeenCalled()
    })

    it('xóa session sau khi xác nhận và chuyển focus sang session đang mở mới', async () => {
        const user = userEvent.setup()
        renderList([
            entry(ID_A, 'Session A', { updatedAt: '2026-01-03T00:00:00.000Z' }),
            entry(ID_B, 'Session B', { updatedAt: '2026-01-02T00:00:00.000Z' })
        ])
        api.deleteSession.mockResolvedValue({ ok: true, data: { id: ID_A } })

        await user.click(await screen.findByRole('button', { name: 'Tùy chọn cho Session A' }))
        await user.click(
            within(await screen.findByRole('dialog')).getByRole('button', { name: 'Xóa session' })
        )

        const confirmDialog = await screen.findByRole('alertdialog')
        expect(within(confirmDialog).getByText(/"Session A"/)).toBeInTheDocument()

        await user.click(within(confirmDialog).getByRole('button', { name: 'Xóa session' }))

        await waitFor(() => expect(api.deleteSession).toHaveBeenCalledWith({ id: ID_A }))
        await waitFor(() => expect(screen.queryByText('Session A')).not.toBeInTheDocument())
        await waitFor(() =>
            expect(document.activeElement).toBe(screen.getByRole('button', { name: /^Session B/ }))
        )
    })

    it('điều hướng bằng ArrowDown/ArrowUp và mở menu xóa bằng phím Delete', async () => {
        const user = userEvent.setup()
        renderList([entry(ID_A, 'Session A'), entry(ID_B, 'Session B')])

        const first = await screen.findByRole('button', { name: /^Session A/ })
        first.focus()

        fireEvent.keyDown(first, { key: 'ArrowDown' })
        await waitFor(() =>
            expect(document.activeElement).toBe(screen.getByRole('button', { name: /^Session B/ }))
        )

        fireEvent.keyDown(document.activeElement as HTMLElement, { key: 'ArrowUp' })
        await waitFor(() => expect(document.activeElement).toBe(first))

        fireEvent.keyDown(first, { key: 'Delete' })
        expect(await screen.findByRole('alertdialog')).toBeInTheDocument()

        await user.click(screen.getByRole('button', { name: 'Giữ lại' }))
        await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument())
    })

    it('F2 mở đổi tên inline khi mục đang focus', async () => {
        renderList([entry(ID_A, 'Session A')])

        const first = await screen.findByRole('button', { name: /^Session A/ })
        first.focus()
        fireEvent.keyDown(first, { key: 'F2' })

        expect(await screen.findByLabelText(SESSIONS_MESSAGES.renameLabel)).toBeInTheDocument()
    })

    it('khóa thao tác và hiện ghi chú khi kho chỉ đọc', async () => {
        api.getStorageStatus.mockResolvedValue({
            ok: true,
            data: { readOnly: true, writeHealthy: true, notices: [] }
        })
        api.listSessions.mockResolvedValue({
            ok: true,
            data: { sessions: [entry(ID_A, 'Session A')] }
        })
        render(<SessionSidebar />)

        expect(await screen.findByText(SESSIONS_MESSAGES.readOnlyNote)).toBeInTheDocument()
        expect(await screen.findByRole('button', { name: 'Tạo session mới' })).toBeDisabled()
        expect(screen.getByRole('button', { name: 'Tùy chọn cho Session A' })).toBeDisabled()
    })

    it('hiển thị lỗi tải danh sách kèm nút thử lại', async () => {
        const user = userEvent.setup()
        api.listSessions.mockResolvedValueOnce({
            ok: false,
            error: { code: 'STORAGE_READ_FAILED', message: 'raw' }
        })
        api.listSessions.mockResolvedValue({
            ok: true,
            data: { sessions: [entry(ID_A, 'Đã tải lại')] }
        })

        render(<SessionList />)

        expect(await screen.findByText(SESSIONS_MESSAGES.errorTitle)).toBeInTheDocument()
        await user.click(screen.getByRole('button', { name: SESSIONS_MESSAGES.retryAction }))

        expect(await screen.findByText('Đã tải lại')).toBeInTheDocument()
    })

    it('không có listener tích lũy sau nhiều chu kỳ mount/unmount', async () => {
        api.listSessions.mockResolvedValue({
            ok: true,
            data: { sessions: [entry(ID_A, 'Session A')] }
        })

        for (let index = 0; index < 3; index += 1) {
            const view = render(<SessionList />)
            await screen.findByText('Session A')
            view.unmount()
        }

        expect(api.sessionListenerCount()).toBe(0)
    })
})

describe('useNow', () => {
    afterEach(() => {
        vi.useRealTimers()
    })

    it('cập nhật theo nhịp và dọn interval khi unmount', () => {
        vi.useFakeTimers()
        const start = new Date('2026-01-02T12:00:00.000Z').getTime()
        vi.setSystemTime(start)

        const { result, unmount } = renderHook(() => useNow(1_000))

        expect(result.current).toBe(start)

        act(() => {
            vi.advanceTimersByTime(1_000)
        })
        expect(result.current).toBe(start + 1_000)

        unmount()
        expect(vi.getTimerCount()).toBe(0)
    })
})
