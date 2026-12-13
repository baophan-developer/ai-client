/**
 * Trạng thái cửa sổ: file riêng `window-state.json`, có schema riêng (F8, A5).
 *
 * BẤT BIẾN:
 * - Chỉ lưu bounds + maximized; không lưu gì khác về cửa sổ.
 * - Đọc/ghi dùng kho file JSON atomic của F4 (ghi tạm → fsync → rename), debounce khi resize/move và
 *   flush khi thoát.
 * - Khi khôi phục, bounds được kiểm tra với danh sách màn hình HIỆN TẠI; off-screen/ngắt màn hình/
 *   tọa độ âm/ kích thước vô lý đều quy về cửa sổ mặc định căn giữa; luôn kẹp theo kích thước tối
 *   thiểu. File hỏng bị bỏ qua (không crash) và ghi đè ở lần lưu sau.
 */
import type { Display, Rectangle } from 'electron'
import { z } from 'zod'
import type { Logger } from '../services/logger/logger.service'
import { createJsonFileStore } from '../services/storage/json.file-store'
import {
    WINDOW_DEFAULT_HEIGHT,
    WINDOW_DEFAULT_WIDTH,
    WINDOW_MIN_HEIGHT,
    WINDOW_MIN_WIDTH,
    WINDOW_STATE_FILE_KEY,
    WINDOW_STATE_SCHEMA_VERSION,
    WINDOW_STATE_WRITE_DEBOUNCE_MS
} from './app.constants'

/** Phần nhìn thấy tối thiểu của cửa sổ trên một màn hình (px). */
const MIN_VISIBLE_WIDTH = 160
const MIN_VISIBLE_HEIGHT = 120

const boundsSchema = z.strictObject({
    x: z.number().int().finite(),
    y: z.number().int().finite(),
    width: z.number().int().positive().finite(),
    height: z.number().int().positive().finite()
})

/** Schema của `window-state.json` (phiên bản riêng, không liên quan F4 `schemaVersion`). */
export const windowStateSchema = z.strictObject({
    schemaVersion: z.literal(WINDOW_STATE_SCHEMA_VERSION),
    bounds: boundsSchema,
    isMaximized: z.boolean()
})

/** Trạng thái cửa sổ đã validate. */
export type WindowState = z.infer<typeof windowStateSchema>

/** Kích thước tối thiểu. */
export interface SizeLimits {
    width: number
    height: number
}

/** Kích thước mặc định. */
export interface SizeDefaults {
    width: number
    height: number
}

/** Kết quả tính bounds khởi tạo. */
export interface InitialWindowState {
    bounds: Rectangle
    isMaximized: boolean
}

/** Diện tích chồng lấn giữa hai hình chữ nhật. */
function overlap(a: Rectangle, b: Rectangle): { width: number; height: number } {
    const width = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x)
    const height = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y)
    return { width: Math.max(0, width), height: Math.max(0, height) }
}

/**
 * isBoundsVisible
 *
 * Chức năng chính: kiểm tra một bounds còn đủ nhìn thấy trên màn hình hay không.
 *
 * @param bounds Bounds đã lưu.
 * @param display Màn hình cần kiểm tra (dùng workArea).
 * @returns `true` khi có ít nhất 160×120 px nằm trong workArea.
 */
export function isBoundsVisible(bounds: Rectangle, display: Display): boolean {
    const area = overlap(bounds, display.workArea)
    return area.width >= MIN_VISIBLE_WIDTH && area.height >= MIN_VISIBLE_HEIGHT
}

/** Kẹp một giá trị vào khoảng [min, max]. */
function clamp(value: number, min: number, max: number): number {
    return Math.min(Math.max(value, min), max)
}

/**
 * clampBounds
 *
 * Chức năng chính: kẹp kích thước và vị trí vào workArea, tôn trọng kích thước tối thiểu.
 *
 * @param bounds Bounds cần kẹp.
 * @param workArea Vùng làm việc của màn hình.
 * @param minimum Kích thước tối thiểu.
 * @returns Bounds hợp lệ.
 */
export function clampBounds(
    bounds: Rectangle,
    workArea: Rectangle,
    minimum: SizeLimits
): Rectangle {
    const width = Math.max(minimum.width, Math.min(bounds.width, workArea.width))
    const height = Math.max(minimum.height, Math.min(bounds.height, workArea.height))

    const x = clamp(bounds.x, workArea.x, workArea.x + Math.max(0, workArea.width - width))
    const y = clamp(bounds.y, workArea.y, workArea.y + Math.max(0, workArea.height - height))

    return { x, y, width, height }
}

/** Cửa sổ mặc định căn giữa màn hình chính (hoặc màn hình đầu tiên). */
function defaultBounds(
    displays: readonly Display[],
    defaults: SizeDefaults,
    minimum: SizeLimits
): Rectangle {
    const primary = displays.find((display) => display.workArea) ?? displays[0]
    if (!primary) {
        return {
            x: 0,
            y: 0,
            width: Math.max(minimum.width, defaults.width),
            height: Math.max(minimum.height, defaults.height)
        }
    }

    const area = primary.workArea
    const width = Math.max(minimum.width, Math.min(defaults.width, area.width))
    const height = Math.max(minimum.height, Math.min(defaults.height, area.height))

    return {
        x: area.x + Math.round((area.width - width) / 2),
        y: area.y + Math.round((area.height - height) / 2),
        width,
        height
    }
}

/**
 * resolveInitialWindowState
 *
 * Chức năng chính: biến trạng thái đã lưu (+ màn hình hiện tại) thành bounds an toàn để mở cửa sổ.
 *
 * @param saved Trạng thái đã lưu hoặc `null`.
 * @param displays Danh sách màn hình hiện tại.
 * @param options Kích thước mặc định và tối thiểu.
 * @returns Bounds + trạng thái maximize.
 *
 * @example
 * ```ts
 * const { bounds, isMaximized } = resolveInitialWindowState(saved, screen.getAllDisplays(), { defaults, minimum })
 * ```
 */
export function resolveInitialWindowState(
    saved: WindowState | null,
    displays: readonly Display[],
    options: { defaults?: SizeDefaults; minimum?: SizeLimits } = {}
): InitialWindowState {
    const defaults = options.defaults ?? {
        width: WINDOW_DEFAULT_WIDTH,
        height: WINDOW_DEFAULT_HEIGHT
    }
    const minimum = options.minimum ?? { width: WINDOW_MIN_WIDTH, height: WINDOW_MIN_HEIGHT }

    if (saved) {
        const target = displays.find((display) => isBoundsVisible(saved.bounds, display))
        if (target) {
            return {
                bounds: clampBounds(saved.bounds, target.workArea, minimum),
                isMaximized: saved.isMaximized
            }
        }
    }

    return { bounds: defaultBounds(displays, defaults, minimum), isMaximized: false }
}

/** Kết quả đọc JSON tối thiểu mà store cần. */
type WindowStateReadResult =
    { status: 'missing' } | { status: 'ok'; value: unknown } | { status: 'failed'; reason: string }

/** Phần kho file mà store cần (để test inject bản giả). */
export interface WindowStatePersistence {
    readJson(key: string): Promise<WindowStateReadResult>
    writeJson(key: string, value: unknown): Promise<{ ok: boolean }>
    flush?(): Promise<void>
}

/** Tùy chọn của store trạng thái cửa sổ. */
export interface WindowStateStoreOptions {
    persistence: WindowStatePersistence
    logger: Logger
    debounceMs?: number
    now?: () => number
}

/** Hợp đồng store trạng thái cửa sổ. */
export interface WindowStateStore {
    /** Đọc trạng thái đã lưu; lỗi/hỏng trả `null`. */
    load(): Promise<WindowState | null>
    /** Ghi trạng thái (debounce). */
    save(state: WindowState): void
    /** Ghi ngay phần đang chờ (dùng khi thoát). */
    flush(): Promise<void>
    /** Hủy timer (test/app dispose). */
    dispose(): void
}

/**
 * createWindowStateStore
 *
 * Chức năng chính: đọc/ghi `window-state.json` với validate và debounce.
 *
 * @param options Kho file, logger, debounce.
 * @returns Store trạng thái cửa sổ.
 */
export function createWindowStateStore(options: WindowStateStoreOptions): WindowStateStore {
    const { persistence, logger, debounceMs = WINDOW_STATE_WRITE_DEBOUNCE_MS } = options

    let timer: ReturnType<typeof setTimeout> | null = null
    let pending: WindowState | null = null
    let writing: Promise<void> | null = null

    function clearTimer(): void {
        if (timer !== null) {
            clearTimeout(timer)
            timer = null
        }
    }

    async function writeNow(): Promise<void> {
        const state = pending
        pending = null
        if (!state) return

        const outcome = await persistence.writeJson(WINDOW_STATE_FILE_KEY, state)
        if (!outcome.ok) logger.warn('window-state', 'write_failed')
    }

    async function drain(): Promise<void> {
        if (writing) {
            await writing
            return
        }

        writing = (async () => {
            while (pending) await writeNow()
        })()

        try {
            await writing
        } finally {
            writing = null
        }
    }

    return {
        load: async (): Promise<WindowState | null> => {
            try {
                const outcome = await persistence.readJson(WINDOW_STATE_FILE_KEY)
                if (outcome.status === 'missing') return null
                if (outcome.status === 'failed') {
                    logger.warn('window-state', 'read_failed', { code: outcome.reason })
                    return null
                }

                const parsed = windowStateSchema.safeParse(outcome.value)
                if (!parsed.success) {
                    logger.warn('window-state', 'invalid')
                    return null
                }

                return parsed.data
            } catch {
                logger.warn('window-state', 'read_failed', { code: 'THREW' })
                return null
            }
        },

        save: (state: WindowState): void => {
            const parsed = windowStateSchema.safeParse(state)
            if (!parsed.success) {
                logger.warn('window-state', 'save_rejected')
                return
            }

            pending = parsed.data
            clearTimer()
            timer = setTimeout(() => {
                timer = null
                void drain()
            }, debounceMs)

            const candidate = timer as unknown as { unref?: () => void }
            candidate.unref?.()
        },

        flush: async (): Promise<void> => {
            clearTimer()
            await drain()
            await persistence.flush?.()
        },

        dispose: (): void => {
            clearTimer()
        }
    }
}

/**
 * createWindowStatePersistence
 *
 * Chức năng chính: tạo phần đọc/ghi atomic cho `window-state.json` bằng kho file của F4.
 *
 * @param rootDir Thư mục `userData` (file nằm trực tiếp trong đó).
 * @param logger Logger.
 * @returns Phần persistence cho {@link createWindowStateStore}.
 */
export function createWindowStatePersistence(
    rootDir: string,
    logger: Logger
): WindowStatePersistence {
    const store = createJsonFileStore({ rootDir, logger })

    return {
        readJson: (key) => store.readJson(key, 64 * 1024),
        writeJson: (key, value) => store.writeJson(key, value, 64 * 1024),
        flush: () => store.flush()
    }
}
