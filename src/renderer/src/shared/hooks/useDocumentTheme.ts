import { useSyncExternalStore } from 'react'

/** Chế độ nền hiện tại của document, dùng cho code panel. */
export type DocumentThemeMode = 'light' | 'dark'

/**
 * subscribe
 *
 * Chức năng chính: theo dõi thay đổi `data-theme` trên `<html>` do theme store áp xuống.
 */
function subscribe(onStoreChange: () => void): () => void {
    if (typeof document === 'undefined') return () => undefined

    const observer = new MutationObserver(onStoreChange)
    observer.observe(document.documentElement, {
        attributes: true,
        attributeFilter: ['data-theme']
    })
    return () => observer.disconnect()
}

/** Đọc chế độ nền từ `data-theme` của `<html>`. */
function getSnapshot(): DocumentThemeMode {
    if (typeof document === 'undefined') return 'light'
    return document.documentElement.dataset.theme === 'navy' ? 'dark' : 'light'
}

/** Snapshot mặc định khi không có DOM. */
function getServerSnapshot(): DocumentThemeMode {
    return 'light'
}

/**
 * useDocumentTheme
 *
 * Chức năng chính: cung cấp chế độ nền hiện tại (`light`/`dark`) cho vùng hiển thị code mà không
 * phụ thuộc trực tiếp vào store của feature Settings.
 *
 * @returns `light` cho theme sáng, `dark` cho Navy.
 *
 * @example
 * ```ts
 * const theme = useDocumentTheme()
 * await highlightCode(language, code, theme)
 * ```
 */
export function useDocumentTheme(): DocumentThemeMode {
    return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)
}
