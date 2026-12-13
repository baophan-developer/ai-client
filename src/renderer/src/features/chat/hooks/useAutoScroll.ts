import { useCallback, useEffect, useRef, useState } from 'react'
import { SCROLL_BOTTOM_THRESHOLD_PX } from '../chat.constants'

/** Giá trị `useAutoScroll` trả về. */
export interface AutoScrollResult {
    /** Ref gắn vào vùng cuộn. */
    containerRef: React.RefObject<HTMLDivElement | null>
    /** Đang bám đáy (người dùng chưa cuộn lên). */
    isPinned: boolean
    /** Xử lý sự kiện scroll của vùng cuộn. */
    handleScroll: () => void
    /** Cuộn xuống đáy. */
    scrollToBottom: (smooth?: boolean) => void
    /** Bật lại chế độ bám đáy và cuộn xuống (dùng khi người dùng gửi tin nhắn). */
    pinToBottom: () => void
}

/** `true` khi người dùng đã bật giảm chuyển động. */
function prefersReducedMotion(): boolean {
    return (
        typeof window !== 'undefined' &&
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches
    )
}

/**
 * useAutoScroll
 *
 * Chức năng chính: giữ vùng tin nhắn bám đáy khi có nội dung mới, trừ khi người dùng đã cuộn lên.
 *
 * - Đổi session (`resetKey`) luôn cuộn xuống đáy ngay (không animation).
 * - Trong cùng session, nội dung mới chỉ tự cuộn khi người dùng đang bám đáy (cách đáy ≤ ngưỡng).
 * - Tôn trọng `prefers-reduced-motion`.
 *
 * @param resetKey Khóa reset (id session).
 * @param dependencies Danh sách giá trị thay đổi khi có nội dung mới.
 * @returns Ref + trạng thái bám đáy + handler.
 *
 * @example
 * ```ts
 * const { containerRef, isPinned, handleScroll, scrollToBottom } = useAutoScroll(sessionId, [count, length])
 * ```
 */
export function useAutoScroll(
    resetKey: string | null,
    dependencies: readonly unknown[]
): AutoScrollResult {
    const containerRef = useRef<HTMLDivElement>(null)
    const [isPinned, setIsPinned] = useState(true)
    const isPinnedRef = useRef(true)

    useEffect(() => {
        isPinnedRef.current = isPinned
    }, [isPinned])

    const scrollToBottom = useCallback((smooth = true) => {
        const container = containerRef.current
        if (!container) return

        const behavior: ScrollBehavior = smooth && !prefersReducedMotion() ? 'smooth' : 'auto'
        if (typeof container.scrollTo === 'function') {
            container.scrollTo({ top: container.scrollHeight, behavior })
        } else {
            container.scrollTop = container.scrollHeight
        }
    }, [])

    const handleScroll = useCallback(() => {
        const container = containerRef.current
        if (!container) return

        const distance = container.scrollHeight - container.scrollTop - container.clientHeight
        setIsPinned(distance <= SCROLL_BOTTOM_THRESHOLD_PX)
    }, [])

    const pinToBottom = useCallback(() => {
        setIsPinned(true)
        scrollToBottom(false)
    }, [scrollToBottom])

    // Đổi session: luôn về đáy ngay.
    useEffect(() => {
        const timer = setTimeout(() => {
            setIsPinned(true)
            scrollToBottom(false)
        }, 0)
        return () => clearTimeout(timer)
    }, [resetKey, scrollToBottom])

    // Nội dung mới: chỉ tự cuộn khi đang bám đáy.
    const contentSignature = dependencies.map((value) => String(value)).join('|')

    useEffect(() => {
        if (!isPinned) return
        scrollToBottom(true)
    }, [isPinned, scrollToBottom, contentSignature])

    // Nội dung đổi chiều cao (ảnh/font/stream) mà không có dependency mới: vẫn giữ đáy.
    useEffect(() => {
        const container = containerRef.current
        if (!container || typeof ResizeObserver !== 'function') return

        const observer = new ResizeObserver(() => {
            if (isPinnedRef.current) scrollToBottom(true)
        })
        observer.observe(container.firstElementChild ?? container)

        return () => observer.disconnect()
    }, [scrollToBottom])

    return { containerRef, isPinned, handleScroll, scrollToBottom, pinToBottom }
}
