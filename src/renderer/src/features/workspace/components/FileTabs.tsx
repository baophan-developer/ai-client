import type { ComponentProps, KeyboardEvent } from 'react'
import { X } from 'lucide-react'
import { cn } from '@/shared/utils/cn'
import { useWorkspaceTabs } from '../hooks/useWorkspaceTabs'
import { WORKSPACE_MESSAGES } from '../workspace.constants'

interface FileTabsProps {
    /** Class bổ sung. */
    className?: string
}

// ─────────────────────────── Styled parts ───────────────────────────

/** Thanh tab cuộn ngang. */
const TabList = ({ className, ...props }: ComponentProps<'div'>): React.JSX.Element => (
    <div
        role="tablist"
        aria-label={WORKSPACE_MESSAGES.tabsAriaLabel}
        className={cn(
            'flex min-w-0 flex-1 items-center gap-1 overflow-x-auto px-2 py-1 focus-visible:outline-none',
            className
        )}
        {...props}
    />
)

/** Một tab file. */
const Tab = ({
    active,
    className,
    ...props
}: ComponentProps<'div'> & { active: boolean }): React.JSX.Element => (
    <div
        role="tab"
        aria-selected={active}
        className={cn(
            'group flex h-7 shrink-0 items-center gap-1 rounded-control border border-transparent px-2 text-label-lg text-on-surface-variant transition-colors duration-100 ease-out hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none cursor-pointer',
            active && 'border-outline-variant bg-surface-container text-on-surface',
            className
        )}
        {...props}
    />
)

/** Tên file trong tab. */
const TabLabel = (props: ComponentProps<'span'>): React.JSX.Element => (
    <span className="max-w-40 truncate" {...props} />
)

/** Nút đóng tab. */
const CloseButton = (props: ComponentProps<'button'>): React.JSX.Element => (
    <button
        type="button"
        className="inline-flex size-4 shrink-0 items-center justify-center rounded-sm text-on-surface-variant hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none cursor-pointer"
        {...props}
    >
        <X className="size-3" aria-hidden />
    </button>
)

// ─────────────────────────── Component ───────────────────────────

/**
 * FileTabs
 *
 * Chức năng chính: thanh tab file theo ARIA tabs, cuộn ngang, đóng tab giữa chuột và bàn phím.
 *
 * Phím khi tab có focus: Left/Right/Home/End chuyển tab, Delete đóng tab đang focus.
 *
 * Cách dùng:
 * @example
 * ```tsx
 * <FileTabs />
 * ```
 */
export function FileTabs({ className }: FileTabsProps): React.JSX.Element {
    const { tabs, activeTabPath, labels, activateTab, closeTab } = useWorkspaceTabs()

    const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
        const target = (event.target as HTMLElement | null)?.closest<HTMLElement>('[role="tab"]')
        if (!target) return
        const path = target.dataset.tabPath
        if (!path) return
        const index = tabs.findIndex((tab) => tab.path === path)
        if (index < 0) return

        if (event.key === 'Delete') {
            event.preventDefault()
            closeTab(path)
            return
        }
        if (
            event.key === 'ArrowLeft' ||
            event.key === 'ArrowRight' ||
            event.key === 'Home' ||
            event.key === 'End'
        ) {
            event.preventDefault()
            const nextIndex =
                event.key === 'Home'
                    ? 0
                    : event.key === 'End'
                      ? tabs.length - 1
                      : event.key === 'ArrowLeft'
                        ? (index - 1 + tabs.length) % tabs.length
                        : (index + 1) % tabs.length
            const next = tabs[nextIndex]
            if (!next) return
            activateTab(next.path)
            const container = event.currentTarget
            const candidate = Array.from(
                container.querySelectorAll<HTMLElement>('[role="tab"]')
            ).find((element) => element.dataset.tabPath === next.path)
            candidate?.focus()
        }
    }

    return (
        <TabList className={className} onKeyDown={handleKeyDown}>
            {tabs.map((tab) => {
                const active = tab.path === activeTabPath
                return (
                    <Tab
                        key={tab.path}
                        active={active}
                        data-tab-path={tab.path}
                        tabIndex={active ? 0 : -1}
                        aria-label={labels[tab.path]}
                        title={tab.path}
                        onClick={() => activateTab(tab.path)}
                        onAuxClick={(event) => {
                            if (event.button === 1) {
                                event.preventDefault()
                                closeTab(tab.path)
                            }
                        }}
                    >
                        <TabLabel>{labels[tab.path]}</TabLabel>
                        <CloseButton
                            aria-label={WORKSPACE_MESSAGES.closeTab(labels[tab.path] ?? tab.name)}
                            title={WORKSPACE_MESSAGES.closeTab(labels[tab.path] ?? tab.name)}
                            tabIndex={-1}
                            onClick={(event) => {
                                event.stopPropagation()
                                closeTab(tab.path)
                            }}
                        >
                            <X className="size-3" aria-hidden />
                        </CloseButton>
                    </Tab>
                )
            })}
        </TabList>
    )
}
