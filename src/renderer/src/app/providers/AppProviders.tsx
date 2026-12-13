import type { ReactNode } from 'react'
import { Toaster } from 'sonner'
import { useApplyTheme } from '@/features/settings'

/**
 * AppProviders
 *
 * Chức năng chính: gắn các provider toàn cục của UI quanh cây app.
 *
 * - Gắn `Toaster` của sonner một lần duy nhất theo `design-system/SKILL.md` §10.
 * - Áp theme đã chọn vào `<html data-theme>` để token Tailwind đổi theo toàn app.
 *
 * @param children Cây app cần bọc.
 *
 * @example
 * ```tsx
 * <AppProviders><RouterProvider router={router} /></AppProviders>
 * ```
 */
export function AppProviders({ children }: { children: ReactNode }): React.JSX.Element {
    useApplyTheme()

    return (
        <>
            {children}
            <Toaster position="bottom-right" />
        </>
    )
}
