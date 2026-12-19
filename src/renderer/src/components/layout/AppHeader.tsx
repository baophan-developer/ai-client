import type { ComponentProps } from 'react'
import { ArrowLeft, Settings } from 'lucide-react'
import { NavLink, useLocation } from 'react-router-dom'
import { APP_DISPLAY_NAME, APP_WORKSPACE_SLUG } from '@/shared/constants/app.constants'
import { APP_COMMAND_SHORTCUTS } from '@/shared/constants/appCommand.constants'
import { cn } from '@/shared/utils/cn'
import { formatShortcut } from '@/shared/utils/formatShortcut'
import { HeaderStatusPill } from './HeaderStatusPill'
import { useCredentialStatus } from '@/features/settings'
import { LAYOUT_MESSAGES } from './layout.constants'
import dogIcon from '../../assets/dog-agent.png'

// ─────────────────────────── Styled parts ───────────────────────────

/** Thanh header navy, cao cố định và không cuộn theo nội dung. */
const Header = ({ className, ...props }: ComponentProps<'header'>): React.JSX.Element => (
    <header
        className={cn(
            'flex h-14 shrink-0 items-center justify-between gap-4 border-b border-on-primary-container/10',
            'bg-primary-container px-5',
            className
        )}
        {...props}
    />
)

/** Nhóm thương hiệu bên trái: logo + tên + slug workspace. */
const BrandGroup = ({ className, ...props }: ComponentProps<typeof NavLink>): React.JSX.Element => (
    <NavLink
        className={cn(
            'flex min-w-0 items-center gap-2.5 rounded-control transition-opacity duration-100 ease-out hover:opacity-90',
            className
        )}
        {...props}
    />
)

/** Ô logo mint, biểu tượng terminal navy. */
const LogoBox = ({ className, ...props }: ComponentProps<'span'>): React.JSX.Element => (
    <span
        className={cn(
            'flex size-8 shrink-0 items-center justify-center rounded-control bg-secondary-container text-on-secondary-container',
            className
        )}
        {...props}
    />
)

/** Tên thương hiệu, chữ sáng trên nền navy. */
const BrandName = ({ className, ...props }: ComponentProps<'span'>): React.JSX.Element => (
    <span
        className={cn('truncate text-title-md text-on-primary-container', className)}
        {...props}
    />
)

/** Slug workspace dạng chip mono, chỉ để nhận diện, không tương tác. */
const WorkspaceSlug = ({ className, ...props }: ComponentProps<'span'>): React.JSX.Element => (
    <span
        className={cn(
            'hidden rounded-full border border-on-primary-container/25 px-2 py-0.5',
            'font-mono text-label-sm text-on-primary-container/70 lg:inline',
            className
        )}
        {...props}
    />
)

/** Nhóm hành động bên phải header. */
const RightSide = ({ className, ...props }: ComponentProps<'div'>): React.JSX.Element => (
    <div className={cn('flex min-w-0 items-center gap-2', className)} {...props} />
)

/** Nút điều hướng dạng outline trên nền navy (dùng cho "Quay lại Workspace"). */
const BackLink = ({ className, ...props }: ComponentProps<typeof NavLink>): React.JSX.Element => (
    <NavLink
        className={cn(
            'inline-flex h-9 items-center gap-2 rounded-control border border-on-primary-container/30 px-3',
            'text-label-lg text-on-primary-container transition-colors duration-100 ease-out',
            'hover:bg-on-primary-container/10 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
            className
        )}
        {...props}
    />
)

/** Nút mở Cài đặt: nền sáng mờ trên header navy. */
const SettingsLink = ({
    className,
    ...props
}: ComponentProps<typeof NavLink>): React.JSX.Element => (
    <NavLink
        className={cn(
            'inline-flex h-9 items-center gap-2 rounded-control bg-on-primary-container/10 px-3',
            'text-label-lg text-on-primary-container transition-colors duration-100 ease-out',
            'hover:bg-on-primary-container/20 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
            className
        )}
        {...props}
    />
)

/** Cụm icon trong nút header; giữ kích thước và màu đồng nhất. */
const ActionIcon = ({ icon: Icon }: { icon: typeof Settings }): React.JSX.Element => (
    <Icon className="size-4" aria-hidden />
)

// ─────────────────────────── Component ───────────────────────────

/**
 * AppHeader
 *
 * Chức năng chính: header toàn cục navy của app, hiển thị thương hiệu và hành động theo route.
 *
 * Tính năng:
 * - Workspace: chip slug, viên thuốc "model · trạng thái API Key" và nút "Cài đặt".
 * - Cài đặt: nút "Quay lại Workspace".
 * - Không chứa logic nghiệp vụ; trạng thái API Key đọc qua store dùng chung.
 *
 * Cách dùng:
 * @example
 * ```tsx
 * <AppHeader />
 * ```
 */
export function AppHeader(): React.JSX.Element {
    const { pathname } = useLocation()
    const isSettings = pathname.startsWith('/settings')
    const { status, isLoading } = useCredentialStatus()

    return (
        <Header>
            <BrandGroup to="/" aria-label={APP_DISPLAY_NAME}>
                <LogoBox>
                    <img src={dogIcon} />
                </LogoBox>
                <BrandName>{APP_DISPLAY_NAME}</BrandName>
                <WorkspaceSlug aria-hidden>{APP_WORKSPACE_SLUG}</WorkspaceSlug>
            </BrandGroup>

            <RightSide>
                {isSettings ? (
                    <BackLink to="/">
                        <ActionIcon icon={ArrowLeft} />
                        {LAYOUT_MESSAGES.backToWorkspaceAction}
                    </BackLink>
                ) : (
                    <>
                        <HeaderStatusPill
                            status={status}
                            isLoading={isLoading}
                            className="hidden sm:inline-flex"
                        />
                        <SettingsLink
                            to="/settings"
                            title={`${LAYOUT_MESSAGES.settingsAction} (${formatShortcut(APP_COMMAND_SHORTCUTS['settings.open'])})`}
                        >
                            <ActionIcon icon={Settings} />
                            {LAYOUT_MESSAGES.settingsAction}
                        </SettingsLink>
                    </>
                )}
            </RightSide>
        </Header>
    )
}
