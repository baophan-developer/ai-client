import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterAll, afterEach, beforeAll } from 'vitest'
import { server } from './mocks/server'

/**
 * Polyfill tối thiểu cho jsdom.
 *
 * Radix UI (dialog/alert-dialog/select) gọi các API chỉ có trong trình duyệt thật. Không có
 * polyfill này, component mở hộp thoại sẽ ném lỗi trong môi trường test.
 */
const resizeObserverStub = {
    observe: (): void => undefined,
    unobserve: (): void => undefined,
    disconnect: (): void => undefined
}

if (!('ResizeObserver' in globalThis)) {
    globalThis.ResizeObserver = resizeObserverStub as unknown as typeof ResizeObserver
}

// Một số file test chạy ở môi trường `node` (ví dụ integration test opt-in của F3), nơi không có
// DOM: chỉ polyfill khi đối tượng tồn tại.
if (typeof HTMLElement !== 'undefined' && !HTMLElement.prototype.hasPointerCapture) {
    HTMLElement.prototype.hasPointerCapture = (): boolean => false
    HTMLElement.prototype.setPointerCapture = (): void => undefined
    HTMLElement.prototype.releasePointerCapture = (): void => undefined
}

if (typeof Element !== 'undefined' && !Element.prototype.scrollIntoView) {
    Element.prototype.scrollIntoView = (): void => undefined
}

beforeAll(() => {
    server.listen({ onUnhandledFrame: 'warn' })
})

afterEach(() => {
    cleanup()
    server.resetHandlers()
})

afterAll(() => {
    server.close()
})
