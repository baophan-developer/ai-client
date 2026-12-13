import type { AppApi } from './types'

declare global {
    interface Window {
        /** API do Preload expose; xem `src/preload/types.ts`. */
        api: AppApi
    }
}
