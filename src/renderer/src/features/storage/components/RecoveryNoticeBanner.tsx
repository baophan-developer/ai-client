import type { ComponentProps } from 'react'
import { AlertTriangle, Info, X } from 'lucide-react'
import type { StorageNoticeKind, StorageStatus } from '@/shared/types/storage'
import { cn } from '@/shared/utils/cn'
import { useStorageStatus } from '../hooks/useStorageStatus'
import { STORAGE_MESSAGES } from '../storage.constants'

/** Một dòng trên banner, đã quy đổi từ trạng thái lưu trữ. */
interface BannerItem {
    /** Khóa ổn định cho React. */
    key: string
    /** Sắc thái: `error` cho lỗi/khóa ghi, `warning` cho dữ liệu đã được xử lý an toàn. */
    tone: 'warning' | 'error'
    /** Tiêu đề ngắn. */
    title: string
    /** Mô tả một câu. */
    description: string
    /** Id thông báo nếu dòng này đóng được; bỏ trống với trạng thái thường trực. */
    noticeId?: string
}

/** Sắc thái của từng loại thông báo. */
const NOTICE_TONE: Record<StorageNoticeKind, BannerItem['tone']> = {
    DATA_RECOVERED: 'warning',
    DATA_QUARANTINED: 'error',
    INDEX_REBUILT: 'warning',
    NEWER_VERSION_READ_ONLY: 'error',
    WRITE_FAILING: 'error',
    PREFERENCES_RESET: 'warning'
}

/**
 * Quy đổi trạng thái lưu trữ thành các dòng hiển thị.
 *
 * Hai trạng thái `readOnly` và `writeHealthy: false` luôn hiển thị thường trực (không đóng được)
 * cho tới khi được giải quyết; thông báo tương ứng bị ẩn để không lặp lại cùng một nội dung.
 */
function buildBannerItems(status: StorageStatus | null): BannerItem[] {
    if (!status) return []

    const items: BannerItem[] = []

    if (status.readOnly) {
        items.push({
            key: 'read-only',
            tone: 'error',
            title: STORAGE_MESSAGES.readOnly.title,
            description: STORAGE_MESSAGES.readOnly.description
        })
    }

    if (!status.writeHealthy) {
        items.push({
            key: 'write-failing',
            tone: 'error',
            title: STORAGE_MESSAGES.writeFailing.title,
            description: STORAGE_MESSAGES.writeFailing.description
        })
    }

    for (const notice of status.notices) {
        if (notice.kind === 'NEWER_VERSION_READ_ONLY' && status.readOnly) continue
        if (notice.kind === 'WRITE_FAILING' && !status.writeHealthy) continue

        const copy = STORAGE_MESSAGES.notice[notice.kind]
        items.push({
            key: notice.id,
            tone: NOTICE_TONE[notice.kind],
            title: copy.title,
            description: copy.description,
            noticeId: notice.id
        })
    }

    return items
}

// ─────────────────────────── Styled parts ───────────────────────────

/** Vùng banner nằm ngay dưới header; nền theo token để không phá tông của shell. */
const Region = ({ className, ...props }: ComponentProps<'section'>): React.JSX.Element => (
    <section className={cn('flex shrink-0 flex-col gap-2 px-4 pt-2', className)} {...props} />
)

/** Danh sách dòng thông báo. */
const List = ({ className, ...props }: ComponentProps<'ul'>): React.JSX.Element => (
    <ul className={cn('flex flex-col gap-2', className)} {...props} />
)

/** Một dòng thông báo; `tone` quyết định màu nền và viền. */
const NoticeRow = ({
    tone,
    className,
    ...props
}: ComponentProps<'li'> & { tone: BannerItem['tone'] }): React.JSX.Element => (
    <li
        className={cn(
            'flex items-start gap-3 rounded-card border px-4 py-2.5',
            tone === 'error'
                ? 'border-error/40 bg-error-container text-on-error-container'
                : 'border-outline-variant bg-surface-container-low text-on-surface',
            className
        )}
        {...props}
    />
)

/** Ô icon của dòng thông báo. */
const NoticeIcon = ({
    tone,
    className,
    ...props
}: ComponentProps<'span'> & { tone: BannerItem['tone'] }): React.JSX.Element => (
    <span
        className={cn(
            'mt-0.5 shrink-0',
            tone === 'error' ? 'text-on-error-container' : 'text-warning',
            className
        )}
        aria-hidden
        {...props}
    />
)

/** Khối chữ: tiêu đề + mô tả. */
const TextBlock = ({ className, ...props }: ComponentProps<'div'>): React.JSX.Element => (
    <div className={cn('flex min-w-0 flex-1 flex-col gap-0.5', className)} {...props} />
)

/** Tiêu đề dòng thông báo. */
const NoticeTitle = ({ className, ...props }: ComponentProps<'p'>): React.JSX.Element => (
    <p className={cn('text-label-lg', className)} {...props} />
)

/** Mô tả dòng thông báo. */
const NoticeDescription = ({ className, ...props }: ComponentProps<'p'>): React.JSX.Element => (
    <p className={cn('text-body-md', className)} {...props} />
)

/** Nút đóng một thông báo (chỉ icon nên cần aria-label). */
const DismissButton = ({
    label,
    className,
    ...props
}: ComponentProps<'button'> & { label: string }): React.JSX.Element => (
    <button
        type="button"
        aria-label={label}
        className={cn(
            'shrink-0 rounded-control p-1 transition-colors duration-100 ease-out',
            'hover:bg-surface-container/60 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
            className
        )}
        {...props}
    >
        <X className="size-4" aria-hidden />
    </button>
)

// ─────────────────────────── Component ───────────────────────────

/**
 * RecoveryNoticeBanner
 *
 * Chức năng chính: banner cảnh báo/khôi phục dữ liệu của F4, render trong slot dành sẵn của shell
 * (ngay dưới header, phía trên nội dung).
 *
 * Tính năng:
 * - Hiển thị một dòng cho mỗi thông báo lưu trữ; mỗi dòng đóng được riêng qua `storage:dismissNotice`.
 * - `readOnly` và `writeHealthy: false` hiển thị thường trực cho tới khi được giải quyết.
 * - Không hiển thị đường dẫn file, nội dung file hay dữ liệu chat; chỉ câu chữ đã viết sẵn.
 * - Không render gì khi mọi thứ bình thường.
 *
 * Cách dùng:
 * @example
 * ```tsx
 * <RecoveryNoticeSlot><RecoveryNoticeBanner /></RecoveryNoticeSlot>
 * ```
 */
export function RecoveryNoticeBanner(): React.JSX.Element | null {
    const { status, dismissNotice } = useStorageStatus()
    const items = buildBannerItems(status)

    if (items.length === 0) return null

    return (
        <Region aria-label={STORAGE_MESSAGES.bannerRegionLabel}>
            <List>
                {items.map((item) => {
                    const noticeId = item.noticeId

                    return (
                        <NoticeRow key={item.key} tone={item.tone}>
                            <NoticeIcon tone={item.tone}>
                                {item.tone === 'error' ? (
                                    <AlertTriangle className="size-4" />
                                ) : (
                                    <Info className="size-4" />
                                )}
                            </NoticeIcon>
                            <TextBlock>
                                <NoticeTitle>{item.title}</NoticeTitle>
                                <NoticeDescription>{item.description}</NoticeDescription>
                            </TextBlock>
                            {noticeId ? (
                                <DismissButton
                                    label={STORAGE_MESSAGES.dismissAction}
                                    onClick={() => dismissNotice(noticeId)}
                                />
                            ) : null}
                        </NoticeRow>
                    )
                })}
            </List>
        </Region>
    )
}
