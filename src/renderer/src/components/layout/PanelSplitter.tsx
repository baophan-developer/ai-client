import {
    useCallback,
    useRef,
    useState,
    type ComponentProps,
    type KeyboardEvent,
    type PointerEvent
} from 'react'
import { cn } from '@/shared/utils/cn'
import { WORKSPACE_LAYOUT } from './workspace-layout.constants'

interface PanelSplitterProps {
    /** `vertical` = vạch dọc, kéo ngang; `horizontal` = vạch ngang, kéo dọc. */
    orientation: 'vertical' | 'horizontal'
    /** Giá trị hiện tại (px). */
    value: number
    /** Giá trị nhỏ nhất. */
    min: number
    /** Giá trị lớn nhất. */
    max: number
    /** Bước phím mũi tên (px). */
    step?: number
    /** Nhãn cho screen reader. */
    label: string
    /** Gọi khi giá trị đổi. */
    onChange: (value: number) => void
    /**
     * `true` khi panel nằm BÊN PHẢI vạch kéo: kéo/phím sang phải làm panel hẹp đi.
     * Dùng cho vạch bên trái của code panel.
     */
    invert?: boolean
    /** Class bổ sung. */
    className?: string
}

/** Kẹp giá trị trong khoảng. */
function clamp(value: number, min: number, max: number): number {
    return Math.min(max, Math.max(min, value))
}

// ─────────────────────────── Styled parts ───────────────────────────

/** Vạch kéo; focus được bằng bàn phím. */
const Separator = ({
    orientation,
    dragging,
    className,
    ...props
}: ComponentProps<'div'> & {
    orientation: 'vertical' | 'horizontal'
    dragging: boolean
}): React.JSX.Element => (
    <div
        role="separator"
        aria-orientation={orientation}
        className={cn(
            'group relative z-10 shrink-0 touch-none bg-transparent transition-colors duration-100 ease-out focus-visible:bg-secondary/30 focus-visible:outline-none',
            orientation === 'vertical'
                ? 'cursor-col-resize self-stretch'
                : 'cursor-row-resize w-full',
            dragging && 'bg-secondary/40',
            className
        )}
        {...props}
    >
        <span
            className={cn(
                'absolute inset-0 m-auto rounded-full bg-outline-variant transition-colors duration-100 ease-out group-hover:bg-secondary',
                orientation === 'vertical' ? 'h-8 w-0.5' : 'h-0.5 w-8'
            )}
            aria-hidden
        />
    </div>
)

// ─────────────────────────── Component ───────────────────────────

/**
 * PanelSplitter
 *
 * Chức năng chính: vạch kéo đổi kích thước panel bằng chuột và bàn phím (D12).
 *
 * Keyboard: ArrowLeft/Right (vạch dọc) hoặc ArrowUp/Down (vạch ngang), Home/End.
 * Với `invert`, phím/kéo ngang được đảo chiều để bề rộng panel bám đúng con trỏ.
 *
 * Cách dùng:
 * @example
 * ```tsx
 * <PanelSplitter orientation="vertical" value={leftWidth} min={240} max={420} label="Điều chỉnh thanh bên" onChange={setLeftWidth} />
 * ```
 */
export function PanelSplitter({
    orientation,
    value,
    min,
    max,
    step = WORKSPACE_LAYOUT.keyboardStep,
    label,
    onChange,
    invert = false,
    className
}: PanelSplitterProps): React.JSX.Element {
    const dragRef = useRef<{
        pointerId: number
        startCoordinate: number
        startValue: number
    } | null>(null)
    const [dragging, setDragging] = useState(false)

    const update = useCallback(
        (next: number): void => {
            onChange(clamp(next, min, max))
        },
        [max, min, onChange]
    )

    const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
        const negativeKey = orientation === 'vertical' ? 'ArrowLeft' : 'ArrowUp'
        const positiveKey = orientation === 'vertical' ? 'ArrowRight' : 'ArrowDown'

        if (event.key === negativeKey || event.key === positiveKey) {
            event.preventDefault()
            const direction = event.key === positiveKey ? 1 : -1
            update(value + (invert ? -direction : direction) * step)
        } else if (event.key === 'Home') {
            event.preventDefault()
            update(min)
        } else if (event.key === 'End') {
            event.preventDefault()
            update(max)
        }
    }

    const handlePointerDown = (event: PointerEvent<HTMLDivElement>): void => {
        event.preventDefault()
        dragRef.current = {
            pointerId: event.pointerId,
            startCoordinate: orientation === 'vertical' ? event.clientX : event.clientY,
            startValue: value
        }
        setDragging(true)
        event.currentTarget.setPointerCapture?.(event.pointerId)
    }

    const handlePointerMove = (event: PointerEvent<HTMLDivElement>): void => {
        const drag = dragRef.current
        if (!drag || drag.pointerId !== event.pointerId) return
        const coordinate = orientation === 'vertical' ? event.clientX : event.clientY
        const delta = coordinate - drag.startCoordinate
        update(drag.startValue + (invert ? -delta : delta))
    }

    const endDrag = (event: PointerEvent<HTMLDivElement>): void => {
        const drag = dragRef.current
        if (!drag || drag.pointerId !== event.pointerId) return
        dragRef.current = null
        setDragging(false)
        event.currentTarget.releasePointerCapture?.(event.pointerId)
    }

    const sizeStyle =
        orientation === 'vertical'
            ? { width: WORKSPACE_LAYOUT.dividerSize }
            : { height: WORKSPACE_LAYOUT.dividerSize }

    return (
        <Separator
            orientation={orientation}
            dragging={dragging}
            tabIndex={0}
            aria-label={label}
            aria-valuemin={min}
            aria-valuemax={max}
            aria-valuenow={Math.round(value)}
            style={sizeStyle}
            className={className}
            onKeyDown={handleKeyDown}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={endDrag}
            onPointerCancel={endDrag}
        />
    )
}
