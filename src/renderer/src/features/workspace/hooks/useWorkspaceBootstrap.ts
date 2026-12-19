import { useEffect } from 'react'
import { useWorkspaceStore } from '../store/workspace.store'

/**
 * useWorkspaceBootstrap
 *
 * Chức năng chính: khởi động store workspace và subscription sự kiện một lần cho app.
 *
 * Cleanup gỡ subscription để StrictMode/hot reload không tích lũy listener; mount lại sẽ đăng ký
 * lại và không tải trùng vì store giữ trạng thái đã sẵn sàng.
 */
export function useWorkspaceBootstrap(): void {
    useEffect(() => {
        void useWorkspaceStore.getState().init()
        return () => {
            useWorkspaceStore.getState().disposeSubscription()
        }
    }, [])
}
