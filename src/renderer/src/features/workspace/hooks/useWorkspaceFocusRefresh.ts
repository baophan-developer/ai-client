import { useEffect } from 'react'
import { WORKSPACE_VIEW } from '../workspace.constants'
import { useWorkspaceStore } from '../store/workspace.store'

/**
 * useWorkspaceFocusRefresh
 *
 * Chức năng chính: khi cửa sổ được focus lại, debounce rồi liệt kê lại các thư mục đang mở và kiểm
 * tra các tab đang mở (D4). Không có watcher thường trực.
 */
export function useWorkspaceFocusRefresh(): void {
    useEffect(() => {
        let timer: ReturnType<typeof setTimeout> | null = null

        const handleFocus = (): void => {
            if (timer !== null) clearTimeout(timer)
            timer = setTimeout(() => {
                timer = null
                void useWorkspaceStore.getState().refreshOnFocus()
            }, WORKSPACE_VIEW.focusRefreshDebounceMs)
        }

        window.addEventListener('focus', handleFocus)
        return () => {
            window.removeEventListener('focus', handleFocus)
            if (timer !== null) clearTimeout(timer)
        }
    }, [])
}
