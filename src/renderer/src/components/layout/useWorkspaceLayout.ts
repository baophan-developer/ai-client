import { useCallback, useEffect, useState } from 'react'
import { WORKSPACE_LAYOUT } from './workspace-layout.constants'

/** Giá trị kẹp trong khoảng [min, max]. */
function clamp(value: number, min: number, max: number): number {
    return Math.min(max, Math.max(min, value))
}

/** Kích thước cửa sổ hiện tại (cập nhật khi resize). */
function readWindowSize(): { width: number; height: number } {
    if (typeof window === 'undefined') return { width: 1280, height: 820 }
    return { width: window.innerWidth, height: window.innerHeight }
}

/**
 * useWorkspaceLayout
 *
 * Chức năng chính: state bố cục Session | Chat | Explorer | Code panel — bề rộng panel, divider
 * dọc, chế độ overlay và đóng/mở panel trái (D12). Trạng thái ẩn/hiện code panel nằm trong
 * workspace store để thao tác mở file từ FileTree có thể tự bật lại panel.
 */
export function useWorkspaceLayout(): {
    isOverlay: boolean
    leftWidth: number
    explorerWidth: number
    rightWidth: number
    leftCollapsed: boolean
    setLeftWidth: (value: number) => void
    setExplorerWidth: (value: number) => void
    setRightWidth: (value: number) => void
    collapseLeft: () => void
    showLeft: () => void
} {
    const [windowSize, setWindowSize] = useState(readWindowSize)
    const [leftWidthState, setLeftWidthState] = useState<number>(WORKSPACE_LAYOUT.leftDefaultWidth)
    const [explorerWidthState, setExplorerWidthState] = useState<number>(
        WORKSPACE_LAYOUT.explorerDefaultWidth
    )
    const [rightWidthState, setRightWidthState] = useState<number>(
        WORKSPACE_LAYOUT.rightDefaultWidth
    )
    const [leftCollapsed, setLeftCollapsed] = useState(false)

    useEffect(() => {
        const onResize = (): void => setWindowSize(readWindowSize())
        window.addEventListener('resize', onResize)
        return () => window.removeEventListener('resize', onResize)
    }, [])

    const setLeftWidth = useCallback((value: number): void => {
        setLeftWidthState(
            clamp(value, WORKSPACE_LAYOUT.leftMinWidth, WORKSPACE_LAYOUT.leftMaxWidth)
        )
    }, [])
    const setExplorerWidth = useCallback((value: number): void => {
        setExplorerWidthState(
            clamp(value, WORKSPACE_LAYOUT.explorerMinWidth, WORKSPACE_LAYOUT.explorerMaxWidth)
        )
    }, [])
    const setRightWidth = useCallback((value: number): void => {
        setRightWidthState(
            clamp(value, WORKSPACE_LAYOUT.rightMinWidth, WORKSPACE_LAYOUT.rightMaxWidth)
        )
    }, [])
    return {
        isOverlay: windowSize.width < WORKSPACE_LAYOUT.overlayThresholdPx,
        leftWidth: clamp(
            leftWidthState,
            WORKSPACE_LAYOUT.leftMinWidth,
            WORKSPACE_LAYOUT.leftMaxWidth
        ),
        explorerWidth: clamp(
            explorerWidthState,
            WORKSPACE_LAYOUT.explorerMinWidth,
            WORKSPACE_LAYOUT.explorerMaxWidth
        ),
        rightWidth: clamp(
            rightWidthState,
            WORKSPACE_LAYOUT.rightMinWidth,
            WORKSPACE_LAYOUT.rightMaxWidth
        ),
        leftCollapsed,
        setLeftWidth,
        setExplorerWidth,
        setRightWidth,
        collapseLeft: () => setLeftCollapsed(true),
        showLeft: () => setLeftCollapsed(false)
    }
}
