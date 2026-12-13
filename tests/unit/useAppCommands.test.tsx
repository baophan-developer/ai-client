import { act, render } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { installMockApi } from '../mocks/api'
import {
    executeAppCommand,
    isModalOpen,
    useAppCommands,
    type AppCommandDeps
} from '@/app/hooks/useAppCommands'
import { useChatStore } from '@/features/chat'
import { useSessionStore } from '@/features/sessions'
import type { AppCommandEvent } from '@/shared/types/appCommand'

/** Chạy hook trong router. */
function Runner(): null {
    useAppCommands()
    return null
}

/** Phụ thuộc giả cho executeAppCommand. */
function createDeps(): AppCommandDeps {
    return {
        navigate: vi.fn(),
        createSession: vi.fn(async () => undefined),
        selectSession: vi.fn(),
        stopChat: vi.fn(async () => undefined),
        focusComposer: vi.fn(),
        listSessionIds: () => ['a', 'b', 'c'],
        activeSessionId: () => 'b',
        isStreaming: () => true
    }
}

describe('executeAppCommand (F8)', () => {
    it('session.new tạo session rồi focus composer', async () => {
        const deps = createDeps()

        expect(executeAppCommand('session.new', deps)).toBe('executed')
        await Promise.resolve()
        expect(deps.createSession).toHaveBeenCalledTimes(1)
        expect(deps.focusComposer).toHaveBeenCalledTimes(1)
    })

    it('settings.open điều hướng tới /settings', () => {
        const deps = createDeps()

        expect(executeAppCommand('settings.open', deps)).toBe('executed')
        expect(deps.navigate).toHaveBeenCalledWith('/settings')
    })

    it('composer.focus và session.previous/next dùng đúng session liền kề', () => {
        const deps = createDeps()

        executeAppCommand('composer.focus', deps)
        expect(deps.focusComposer).toHaveBeenCalledTimes(1)

        executeAppCommand('session.previous', deps)
        executeAppCommand('session.next', deps)
        expect(deps.selectSession).toHaveBeenNthCalledWith(1, 'a')
        expect(deps.selectSession).toHaveBeenNthCalledWith(2, 'c')
    })

    it('chat.stop chỉ chạy khi session đang stream', () => {
        const deps = createDeps()

        executeAppCommand('chat.stop', deps)
        expect(deps.stopChat).toHaveBeenCalledWith('b')

        deps.isStreaming = () => false
        expect(executeAppCommand('chat.stop', deps)).toBe('ignored')
    })

    it('vị trí đầu/cuối không vượt danh sách', () => {
        const deps = createDeps()
        deps.activeSessionId = () => 'a'
        expect(executeAppCommand('session.previous', deps)).toBe('ignored')

        deps.activeSessionId = () => 'c'
        expect(executeAppCommand('session.next', deps)).toBe('ignored')
    })
})

describe('useAppCommands (F8)', () => {
    const originalCreateSession = useSessionStore.getState().createSession
    const originalStop = useChatStore.getState().stop
    let createSession: ReturnType<typeof vi.fn>
    let mockApi: ReturnType<typeof installMockApi>

    beforeEach(() => {
        vi.clearAllMocks()
        mockApi = installMockApi()
        createSession = vi.fn(async () => undefined)
        useSessionStore.setState({
            sessions: [],
            activeSessionId: null,
            createSession: createSession as never
        } as never)
    })

    afterEach(() => {
        useSessionStore.setState({ createSession: originalCreateSession } as never)
        useChatStore.setState({ stop: originalStop } as never)
        document.body.innerHTML = ''
    })

    /** Phát một lệnh trong `act`. */
    function emit(id: string): void {
        act(() => {
            mockApi.emitAppCommand({ id } as AppCommandEvent)
        })
    }

    it('chuyển lệnh session.new tới action store', () => {
        const view = render(
            <MemoryRouter>
                <Runner />
            </MemoryRouter>
        )

        emit('session.new')

        expect(createSession).toHaveBeenCalledTimes(1)
        view.unmount()
    })

    it('bỏ qua lệnh khi đang gõ IME', () => {
        const view = render(
            <MemoryRouter>
                <Runner />
            </MemoryRouter>
        )

        act(() => {
            window.dispatchEvent(new Event('compositionstart'))
        })
        emit('session.new')
        expect(createSession).not.toHaveBeenCalled()

        act(() => {
            window.dispatchEvent(new Event('compositionend'))
        })
        emit('session.new')
        expect(createSession).toHaveBeenCalledTimes(1)
        view.unmount()
    })

    it('bỏ qua lệnh khi có hộp thoại mở', () => {
        const view = render(
            <MemoryRouter>
                <Runner />
            </MemoryRouter>
        )

        const dialog = document.createElement('div')
        dialog.setAttribute('role', 'dialog')
        document.body.appendChild(dialog)
        expect(isModalOpen()).toBe(true)

        emit('session.new')
        expect(createSession).not.toHaveBeenCalled()

        dialog.remove()
        emit('session.new')
        expect(createSession).toHaveBeenCalledTimes(1)
        view.unmount()
    })

    it('bỏ qua id lạ và gỡ listener khi unmount', () => {
        const view = render(
            <MemoryRouter>
                <Runner />
            </MemoryRouter>
        )

        emit('khong-hop-le')
        expect(createSession).not.toHaveBeenCalled()
        expect(mockApi.commandListenerCount()).toBe(1)

        view.unmount()
        expect(mockApi.commandListenerCount()).toBe(0)
    })
})
