import type { Display } from 'electron'
import { describe, expect, it, vi } from 'vitest'
import {
    createWindowStateStore,
    isBoundsVisible,
    resolveInitialWindowState,
    windowStateSchema,
    type WindowState,
    type WindowStatePersistence
} from '@main/app/window-state'
import { silentLogger } from '@main/services/logger/logger.service'

/** Màn hình giả 1920×1080 tại gốc toạ độ. */
function display(x = 0, y = 0, width = 1920, height = 1080): Display {
    return {
        id: 1,
        bounds: { x, y, width, height },
        workArea: { x, y, width, height },
        scaleFactor: 1,
        rotation: 0,
        internal: false,
        label: '',
        touchSupport: 'unknown'
    } as unknown as Display
}

/** Trạng thái lưu hợp lệ. */
function saved(overrides: Partial<WindowState['bounds']> = {}): WindowState {
    return {
        schemaVersion: 1,
        bounds: { x: 100, y: 100, width: 1200, height: 800, ...overrides },
        isMaximized: false
    }
}

describe('resolveInitialWindowState (F8)', () => {
    it('giữ bounds đã lưu khi còn nhìn thấy và khôi phục maximize', () => {
        const result = resolveInitialWindowState({ ...saved(), isMaximized: true }, [display()])

        expect(result).toEqual({
            bounds: { x: 100, y: 100, width: 1200, height: 800 },
            isMaximized: true
        })
    })

    it('quay về mặc định căn giữa khi bounds nằm ngoài màn hình', () => {
        const result = resolveInitialWindowState(saved({ x: 99_999 }), [display()])

        expect(result.bounds).toEqual({ x: 320, y: 130, width: 1280, height: 820 })
        expect(result.isMaximized).toBe(false)
    })

    it('kẹp toạ độ âm để cửa sổ vẫn nằm trong workArea', () => {
        const result = resolveInitialWindowState(saved({ x: -300, y: -200 }), [display()])

        expect(result.bounds.x).toBe(0)
        expect(result.bounds.y).toBe(0)
    })

    it('kẹp kích thước nhỏ hơn tối thiểu', () => {
        const result = resolveInitialWindowState(saved({ width: 400, height: 300 }), [display()])

        expect(result.bounds.width).toBe(960)
        expect(result.bounds.height).toBe(600)
    })

    it('kẹp kích thước lớn hơn workArea', () => {
        const result = resolveInitialWindowState(saved({ width: 5_000, height: 4_000 }), [
            display(0, 0, 1280, 720)
        ])

        expect(result.bounds.width).toBe(1280)
        expect(result.bounds.height).toBe(720)
    })

    it('không có màn hình nào: trả kích thước an toàn, không crash', () => {
        expect(resolveInitialWindowState(null, []).bounds).toEqual({
            x: 0,
            y: 0,
            width: 1280,
            height: 820
        })
    })

    it('isBoundsVisible cần đủ phần nhìn thấy', () => {
        expect(isBoundsVisible({ x: 0, y: 0, width: 100, height: 100 }, display())).toBe(false)
        expect(isBoundsVisible({ x: 0, y: 0, width: 400, height: 300 }, display())).toBe(true)
    })
})

describe('windowStateSchema', () => {
    it('từ chối schemaVersion lạ và field thừa', () => {
        expect(windowStateSchema.safeParse({ ...saved(), schemaVersion: 2 }).success).toBe(false)
        expect(windowStateSchema.safeParse({ ...saved(), extra: true }).success).toBe(false)
        expect(
            windowStateSchema.safeParse({
                ...saved(),
                bounds: { x: 0, y: 0, width: -1, height: 10 }
            }).success
        ).toBe(false)
    })
})

describe('windowStateStore', () => {
    /** Kho giả ghi lại các lần ghi. */
    function createPersistence(initial: unknown | null = saved()): {
        writes: unknown[]
        flushes: () => number
        persistence: WindowStatePersistence
    } {
        const writes: unknown[] = []
        let flushes = 0

        return {
            writes,
            flushes: () => flushes,
            persistence: {
                readJson: vi.fn<WindowStatePersistence['readJson']>(async () =>
                    initial === null
                        ? { status: 'missing' as const }
                        : { status: 'ok' as const, value: initial }
                ),
                writeJson: vi.fn<WindowStatePersistence['writeJson']>(async (_key, value) => {
                    writes.push(value)
                    return { ok: true }
                }),
                flush: vi.fn<NonNullable<WindowStatePersistence['flush']>>(async () => {
                    flushes += 1
                })
            }
        }
    }

    it('đọc trạng thái hợp lệ; file thiếu/hỏng trả null', async () => {
        const store = createWindowStateStore({
            persistence: createPersistence().persistence,
            logger: silentLogger
        })
        expect(await store.load()).toEqual(saved())

        const missing = createWindowStateStore({
            persistence: createPersistence(null).persistence,
            logger: silentLogger
        })
        expect(await missing.load()).toBeNull()

        const corrupt = createWindowStateStore({
            persistence: createPersistence({ schemaVersion: 9 }).persistence,
            logger: silentLogger
        })
        expect(await corrupt.load()).toBeNull()
    })

    it('save debounce và ghi trạng thái mới nhất', async () => {
        vi.useFakeTimers()
        const deps = createPersistence()
        const store = createWindowStateStore({
            persistence: deps.persistence,
            logger: silentLogger,
            debounceMs: 100
        })

        store.save(saved({ width: 1000 }))
        store.save(saved({ width: 1100 }))
        await vi.advanceTimersByTimeAsync(120)

        expect(deps.writes).toHaveLength(1)
        expect((deps.writes[0] as WindowState).bounds.width).toBe(1100)
        vi.useRealTimers()
    })

    it('flush ghi ngay phần đang chờ và chờ kho flush', async () => {
        vi.useFakeTimers()
        const deps = createPersistence()
        const store = createWindowStateStore({
            persistence: deps.persistence,
            logger: silentLogger,
            debounceMs: 1_000
        })

        store.save(saved())
        await store.flush()

        expect(deps.writes).toHaveLength(1)
        expect(deps.flushes()).toBe(1)
        vi.useRealTimers()
    })

    it('từ chối ghi trạng thái không hợp lệ', () => {
        const deps = createPersistence()
        const store = createWindowStateStore({
            persistence: deps.persistence,
            logger: silentLogger,
            debounceMs: 10
        })

        store.save({ schemaVersion: 2 } as never)
        store.dispose()

        expect(deps.writes).toHaveLength(0)
    })
})
