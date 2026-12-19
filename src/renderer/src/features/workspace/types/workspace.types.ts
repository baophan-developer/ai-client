import type { AppErrorCode } from '@/shared/types/result'
import type { DirEntry, FileContent, FileVersion } from '@/shared/types/workspace'

/** Lỗi đã map sang câu chữ an toàn. */
export interface WorkspaceStoreError {
    code: AppErrorCode
    message: string
}

/** Trạng thái tải của một thư mục trong cây. */
export interface TreeDirectoryState {
    status: 'idle' | 'loading' | 'ready' | 'error'
    entries: DirEntry[]
    truncated: boolean
    error: WorkspaceStoreError | null
}

/** Trạng thái thay đổi trên đĩa của tab đang mở. */
export type TabStaleState = 'changed' | 'deleted' | null

/** Một tab file chỉ đọc. */
export interface WorkspaceTab {
    path: string
    name: string
    content: FileContent | null
    status: 'loading' | 'ready' | 'error'
    error: WorkspaceStoreError | null
    version: FileVersion | null
    stale: TabStaleState
    /** Bộ đếm truy cập nội bộ để chọn tab ít dùng nhất (không hiển thị). */
    lastAccess: number
}
