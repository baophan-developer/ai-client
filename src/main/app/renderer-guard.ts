/**
 * Xử lý sự cố Renderer: crash, treo, tải lỗi (F8, A2).
 *
 * - Crash (reason khác `clean-exit`): tải lại, nhưng tối đa `reloadLimit` lần trong
 *   `reloadWindowMs`; quá giới hạn thì hỏi người dùng (tải lại/ thoát) để không lặp vô hạn.
 * - Không phản hồi: hỏi "Chờ thêm" / "Tải lại".
 * - Tải lỗi khung chính: bỏ qua `ERR_ABORTED` (-3, do điều hướng bị chặn) và khung phụ; còn lại tải
 *   lại theo cùng giới hạn.
 */
import type { Logger } from '../services/logger/logger.service'
import { RENDERER_RELOAD_LIMIT, RENDERER_RELOAD_WINDOW_MS } from './app.constants'
import { sanitizeLogText } from './redaction'

/** Chi tiết `render-process-gone` tối thiểu cần dùng. */
export interface RenderProcessGoneDetails {
    reason: string
}

/** Chi tiết `did-fail-load` tối thiểu cần dùng. */
export interface DidFailLoadDetails {
    errorCode: number
    isMainFrame: boolean
}

/** Hành động người dùng chọn khi Renderer sự cố. */
export type CrashChoice = 'reload' | 'quit'

/** Hành động người dùng chọn khi Renderer treo. */
export type UnresponsiveChoice = 'wait' | 'reload'

/** Tùy chọn guard Renderer. */
export interface RendererGuardOptions {
    logger: Logger
    /** Tải lại cửa sổ. */
    reload: () => void
    /** Thoát app. */
    exit: () => void
    /** Hỏi người dùng khi Renderer sự cố. */
    confirmCrash: () => Promise<CrashChoice>
    /** Hỏi người dùng khi Renderer treo. */
    confirmUnresponsive: () => Promise<UnresponsiveChoice>
    /** Đồng hồ (ms); inject để test. */
    now?: () => number
    reloadLimit?: number
    reloadWindowMs?: number
}

/** Hợp đồng guard Renderer. */
export interface RendererGuard {
    /** Xử lý `render-process-gone`. */
    handleRenderProcessGone(details: RenderProcessGoneDetails): void
    /** Xử lý `unresponsive`. */
    handleUnresponsive(): void
    /** Xử lý `responsive` (chỉ log). */
    handleResponsive(): void
    /** Xử lý `did-fail-load`. */
    handleDidFailLoad(details: DidFailLoadDetails): void
    /** Số lần tải lại đã dùng trong cửa sổ hiện tại (chẩn đoán/test). */
    reloadCount(): number
}

/**
 * createRendererGuard
 *
 * Chức năng chính: tạo guard chống lặp tải lại và xử lý sự cố Renderer.
 *
 * @param options Callback tải lại/thoát/dialog và giới hạn tải lại.
 * @returns Guard dùng cho các sự kiện `webContents`.
 */
export function createRendererGuard(options: RendererGuardOptions): RendererGuard {
    const {
        logger,
        reload,
        exit,
        confirmCrash,
        confirmUnresponsive,
        now = Date.now,
        reloadLimit = RENDERER_RELOAD_LIMIT,
        reloadWindowMs = RENDERER_RELOAD_WINDOW_MS
    } = options

    const reloads: number[] = []

    function prune(): void {
        const current = now()
        while (reloads.length > 0 && current - reloads[0] > reloadWindowMs) reloads.shift()
    }

    function tryReload(): boolean {
        prune()
        if (reloads.length >= reloadLimit) return false
        reloads.push(now())
        reload()
        return true
    }

    function askForCrash(): void {
        void confirmCrash()
            .then((choice) => {
                if (choice === 'reload') reload()
                else exit()
            })
            .catch(() => exit())
    }

    return {
        handleRenderProcessGone: (details: RenderProcessGoneDetails): void => {
            if (details.reason === 'clean-exit') return

            logger.error('app', 'renderer_gone', { reason: sanitizeLogText(details.reason) })

            if (!tryReload()) {
                logger.warn('app', 'renderer_reload_limited', { reloads: reloads.length })
                askForCrash()
            }
        },

        handleUnresponsive: (): void => {
            logger.warn('app', 'renderer_unresponsive')
            void confirmUnresponsive()
                .then((choice) => {
                    if (choice === 'reload') tryReload()
                })
                .catch(() => undefined)
        },

        handleResponsive: (): void => {
            logger.info('app', 'renderer_responsive')
        },

        handleDidFailLoad: (details: DidFailLoadDetails): void => {
            // -3 = ERR_ABORTED: xảy ra bình thường khi điều hướng bị chặn/đổi hướng.
            if (!details.isMainFrame || details.errorCode === -3) return

            logger.error('app', 'renderer_load_failed', { code: details.errorCode })
            if (!tryReload()) askForCrash()
        },

        reloadCount: (): number => {
            prune()
            return reloads.length
        }
    }
}
