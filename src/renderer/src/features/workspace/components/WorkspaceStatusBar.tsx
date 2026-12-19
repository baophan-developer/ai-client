import type { ComponentProps, ReactNode } from 'react'
import { GitBranch, PanelRightOpen } from 'lucide-react'
import { Button } from '@/components/ui'
import { languageLabel, normalizeLanguage } from '@/shared/utils/languageRegistry'
import type { FileContent } from '@/shared/types/workspace'
import { cn } from '@/shared/utils/cn'
import { useWorkspaceStatusBar } from '../hooks/useWorkspaceStatusBar'
import { WORKSPACE_MESSAGES } from '../workspace.constants'

interface WorkspaceStatusBarProps {
    /** Hiện nút mở lại code panel (khi panel đang ẩn và có tab). */
    showCodePanelButton?: boolean
    /** Mở lại code panel. */
    onShowCodePanel?: () => void
    /** Class bổ sung. */
    className?: string
}

/** Nhãn encoding thân thiện. */
function encodingLabel(encoding: Extract<FileContent, { kind: 'text' }>['encoding']): string {
    switch (encoding) {
        case 'utf-8':
            return 'UTF-8'
        case 'utf-8-bom':
            return 'UTF-8 BOM'
        case 'utf-16le':
            return 'UTF-16 LE'
        case 'utf-16be':
            return 'UTF-16 BE'
    }
}

/** Nhãn xuống dòng. */
function lineEndingLabel(
    lineEnding: Extract<FileContent, { kind: 'text' }>['lineEnding']
): string | null {
    switch (lineEnding) {
        case 'lf':
            return 'LF'
        case 'crlf':
            return 'CRLF'
        case 'cr':
            return 'CR'
        case 'mixed':
            return 'Mixed'
        case 'none':
            return null
    }
}

/** Nhãn ngôn ngữ hiển thị. */
function languageDisplay(language: string): string {
    const normalized = normalizeLanguage(language)
    return normalized ? languageLabel(normalized) : WORKSPACE_MESSAGES.plainTextLanguage
}

// ─────────────────────────── Styled parts ───────────────────────────

/** Thanh trạng thái dưới cùng của Workspace. */
const Bar = ({ className, ...props }: ComponentProps<'footer'>): React.JSX.Element => (
    <footer
        aria-label={WORKSPACE_MESSAGES.statusAriaLabel}
        className={cn(
            'flex h-7 shrink-0 items-center justify-between gap-3 border-t border-outline-variant bg-surface-container-lowest px-3 text-label-sm text-on-surface-variant',
            className
        )}
        {...props}
    />
)

/** Nhóm item bên trái/phải. */
const Group = ({ className, ...props }: ComponentProps<'div'>): React.JSX.Element => (
    <div className={cn('flex min-w-0 items-center gap-3', className)} {...props} />
)

/** Một item trạng thái. */
const Item = ({
    icon,
    children,
    className,
    ...props
}: ComponentProps<'span'> & { icon?: ReactNode }): React.JSX.Element => (
    <span className={cn('inline-flex min-w-0 items-center gap-1.5', className)} {...props}>
        {icon}
        <span className="truncate tabular-nums">{children}</span>
    </span>
)

/** Vạch ngăn giữa các item. */
const Dot = (): React.JSX.Element => (
    <span className="text-outline" aria-hidden>
        ·
    </span>
)

// ─────────────────────────── Component ───────────────────────────

/**
 * WorkspaceStatusBar
 *
 * Chức năng chính: hiển thị branch, số tệp và thông tin tệp đang mở ở đáy Workspace (D15).
 *
 * Item không có dữ liệu bị bỏ qua; không bao giờ chứa đường dẫn tuyệt đối.
 *
 * Cách dùng:
 * @example
 * ```tsx
 * <WorkspaceStatusBar showCodePanelButton={hidden} onShowCodePanel={show} />
 * ```
 */
export function WorkspaceStatusBar({
    showCodePanelButton = false,
    onShowCodePanel,
    className
}: WorkspaceStatusBarProps): React.JSX.Element {
    const { status, activeTab } = useWorkspaceStatusBar()
    const content = activeTab?.content ?? null
    const branch = status?.branch
    const fileCount = status?.fileCount

    let fileInfo: React.JSX.Element | null = null
    if (content?.kind === 'text') {
        const parts = [
            languageDisplay(content.language),
            encodingLabel(content.encoding),
            lineEndingLabel(content.lineEnding)
        ].filter((part): part is string => part !== null)

        fileInfo = (
            <Item
                title={`${activeTab?.name ?? ''}`}
                aria-label={`${WORKSPACE_MESSAGES.codePanelTitle}: ${activeTab?.name ?? ''}`}
            >
                {parts.join(' · ')}
                <Dot />
                {content.truncated
                    ? WORKSPACE_MESSAGES.lineCountPartial(content.lineCount)
                    : WORKSPACE_MESSAGES.lineCount(content.lineCount)}
            </Item>
        )
    } else if (content?.kind === 'binary') {
        fileInfo = <Item>{WORKSPACE_MESSAGES.binaryStatus}</Item>
    } else if (content?.kind === 'unsupported-encoding') {
        fileInfo = <Item>{WORKSPACE_MESSAGES.unsupportedStatus}</Item>
    }

    return (
        <Bar className={className}>
            <Group>
                {branch ? (
                    <Item
                        icon={<GitBranch className="size-3.5 shrink-0" aria-hidden />}
                        title={WORKSPACE_MESSAGES.branchLabel(branch.name, branch.detached)}
                        aria-label={WORKSPACE_MESSAGES.branchLabel(branch.name, branch.detached)}
                    >
                        {branch.name}
                    </Item>
                ) : null}
                {fileCount ? (
                    <Item
                        aria-label={WORKSPACE_MESSAGES.fileCount(
                            fileCount.count,
                            fileCount.complete
                        )}
                    >
                        {WORKSPACE_MESSAGES.fileCount(fileCount.count, fileCount.complete)}
                    </Item>
                ) : null}
            </Group>
            <Group className="justify-end">
                {fileInfo}
                {showCodePanelButton && onShowCodePanel ? (
                    <Button
                        variant="ghost"
                        size="sm"
                        onClick={onShowCodePanel}
                        aria-label={WORKSPACE_MESSAGES.showCodePanel}
                    >
                        <PanelRightOpen className="size-3.5" aria-hidden />
                        {WORKSPACE_MESSAGES.showCodePanel}
                    </Button>
                ) : null}
            </Group>
        </Bar>
    )
}
