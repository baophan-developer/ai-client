import { useEffect, useMemo, useState } from 'react'
import { normalizeLanguage } from '@/shared/utils/languageRegistry'
import { highlightCode, type HighlightedLine } from '@/shared/services/highlighter.service'
import { useCopyToClipboard } from '@/shared/hooks/useCopyToClipboard'
import { useDocumentTheme } from '@/shared/hooks/useDocumentTheme'
import { WORKSPACE_LIMITS } from '@/shared/constants/workspace.constants'
import { WORKSPACE_VIEW } from '../workspace.constants'
import type { WorkspaceTab } from '../types/workspace.types'

/** Dòng hiển thị đã áp cap ký tự dài. */
export interface DisplayLine {
    text: string
    long: boolean
}

/**
 * useFileViewer
 *
 * Chức năng chính: tách dòng, highlight lười theo giới hạn F7, cap dòng dài và sao chép nội dung.
 */
export function useFileViewer(tab: WorkspaceTab): {
    lines: DisplayLine[]
    highlighted: HighlightedLine[] | null
    virtualized: boolean
    copyStatus: ReturnType<typeof useCopyToClipboard>['status']
    copy: ReturnType<typeof useCopyToClipboard>['copy']
    rawText: string
} {
    const content = tab.content
    const theme = useDocumentTheme()
    const rawText = content?.kind === 'text' ? content.text : ''
    const lines = useMemo<DisplayLine[]>(() => {
        if (rawText.length === 0) return []
        return rawText
            .split(/\r\n|\r|\n/)
            .map((line) =>
                line.length > WORKSPACE_VIEW.maxDisplayedLineChars
                    ? { text: line.slice(0, WORKSPACE_VIEW.maxDisplayedLineChars), long: true }
                    : { text: line, long: false }
            )
    }, [rawText])

    const language = content?.kind === 'text' ? normalizeLanguage(content.language) : null
    const longestLine = useMemo(
        () => lines.reduce((longest, line) => Math.max(longest, line.text.length), 0),
        [lines]
    )
    const canHighlight =
        content?.kind === 'text' &&
        language !== null &&
        rawText.length > 0 &&
        rawText.length <= WORKSPACE_VIEW.maxHighlightChars &&
        lines.length <= WORKSPACE_VIEW.maxHighlightLines &&
        longestLine <= WORKSPACE_VIEW.maxHighlightLineChars

    const highlightKey =
        canHighlight && content?.kind === 'text'
            ? `${theme}\u0000${tab.path}\u0000${content.version.mtimeMs}\u0000${content.version.size}\u0000${rawText.length}`
            : null
    const [highlightedState, setHighlightedState] = useState<{
        key: string
        lines: HighlightedLine[] | null
    } | null>(null)

    useEffect(() => {
        if (highlightKey === null || language === null) return
        let cancelled = false
        void highlightCode(language, rawText, theme).then((result) => {
            if (!cancelled) setHighlightedState({ key: highlightKey, lines: result })
        })
        return () => {
            cancelled = true
        }
    }, [highlightKey, language, rawText, theme])

    const highlighted =
        highlightKey !== null &&
        highlightedState?.key === highlightKey &&
        highlightedState.lines?.length === lines.length
            ? highlightedState.lines
            : null

    const { status: copyStatus, copy } = useCopyToClipboard()

    return {
        lines,
        highlighted,
        virtualized: lines.length > WORKSPACE_LIMITS.virtualizeAfterLines,
        copyStatus,
        copy,
        rawText
    }
}
