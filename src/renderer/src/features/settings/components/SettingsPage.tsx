import type { ComponentProps } from 'react'
import { Body, Headline } from '@/components/ui'
import { cn } from '@/shared/utils/cn'
import { ApiKeysSection } from './ApiKeysSection'
import { AppearanceSection } from './AppearanceSection'
import { GenerationSettingsSection } from './GenerationSettingsSection'
import { PrivacySection } from './PrivacySection'
import { SETTINGS_MESSAGES } from '../settings.constants'

interface SettingsPageProps {
    /** Class bổ sung cho vùng nội dung. */
    className?: string
}

// ─────────────────────────── Styled parts ───────────────────────────

/** Vùng cuộn của trang; cửa sổ không cuộn, chỉ trang này cuộn. */
const ScrollArea = ({ className, ...props }: ComponentProps<'div'>): React.JSX.Element => (
    <div className={cn('min-h-0 flex-1 overflow-y-auto', className)} {...props} />
)

/** Cột nội dung căn giữa theo design, giới hạn bề rộng để dòng chữ dễ đọc. */
const Page = ({ className, ...props }: ComponentProps<'div'>): React.JSX.Element => (
    <div
        className={cn('mx-auto flex w-full max-w-3xl flex-col gap-8 px-6 py-8', className)}
        {...props}
    />
)

/** Phần đầu trang: tiêu đề và mô tả. */
const Header = ({ className, ...props }: ComponentProps<'div'>): React.JSX.Element => (
    <div className={cn('flex flex-col gap-1', className)} {...props} />
)

/** Các section cài đặt xếp dọc, giữ khoảng thở rộng theo design. */
const Stack = ({ className, ...props }: ComponentProps<'div'>): React.JSX.Element => (
    <div className={cn('flex flex-col gap-8', className)} {...props} />
)

// ─────────────────────────── Component ───────────────────────────

/**
 * SettingsPage
 *
 * Chức năng chính: trang Cài đặt theo design — cột nội dung căn giữa với ba section.
 *
 * Tính năng:
 * - Thứ tự section: "Quản lý API Keys" → "Cấu hình Generation" → "Cấu hình giao diện cơ bản".
 * - Không tự vẽ lại header: nút "Quay lại Workspace" nằm trong `AppHeader`.
 * - Chỉ bố cục; logic key nằm trong `ApiKeysSection`, thiết lập sinh nội dung nằm trong
 *   `GenerationSettingsSection`, logic theme nằm trong `AppearanceSection`.
 *
 * Cách dùng:
 * @example
 * ```tsx
 * { path: '/settings', element: <SettingsPage /> }
 * ```
 */
export function SettingsPage({ className }: SettingsPageProps): React.JSX.Element {
    return (
        <ScrollArea>
            <Page className={className}>
                <Header>
                    <Headline size="lg">{SETTINGS_MESSAGES.pageTitle}</Headline>
                    <Body className="text-on-surface-variant">
                        {SETTINGS_MESSAGES.pageDescription}
                    </Body>
                </Header>

                <Stack>
                    <ApiKeysSection />
                    <GenerationSettingsSection />
                    <AppearanceSection />
                    <PrivacySection />
                </Stack>
            </Page>
        </ScrollArea>
    )
}
