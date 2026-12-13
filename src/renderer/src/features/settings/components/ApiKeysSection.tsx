import { useState } from 'react'
import { KeyRound, Plus } from 'lucide-react'
import { Button } from '@/components/ui'
import { useCredentialStatus } from '../hooks/useCredentialStatus'
import { SETTINGS_MESSAGES } from '../settings.constants'
import { ApiKeyDialog } from './ApiKeyDialog'
import { CredentialStatusCard } from './CredentialStatusCard'
import { SettingsSection } from './SettingsSection'

/**
 * ApiKeysSection
 *
 * Chức năng chính: section "Quản lý API Keys" của trang Cài đặt.
 *
 * Tính năng:
 * - Nút "Thêm Key mới" và nút "Thay Key" trong card cùng mở một `ApiKeyDialog`.
 * - Tiêu đề hộp thoại đổi thành "Thay API Key" khi đã cấu hình.
 * - Toàn bộ logic lưu/xóa key vẫn nằm trong hook và store của F1.
 *
 * Cách dùng:
 * @example
 * ```tsx
 * <ApiKeysSection />
 * ```
 */
export function ApiKeysSection(): React.JSX.Element {
    const [isDialogOpen, setIsDialogOpen] = useState(false)
    const { status } = useCredentialStatus()
    const isConfigured = status?.configured === true

    return (
        <SettingsSection
            icon={KeyRound}
            title={SETTINGS_MESSAGES.apiKeysSectionTitle}
            action={
                <Button onClick={() => setIsDialogOpen(true)}>
                    <Plus className="size-4" aria-hidden />
                    {SETTINGS_MESSAGES.addKeyAction}
                </Button>
            }
        >
            <CredentialStatusCard onEditKey={() => setIsDialogOpen(true)} />
            <ApiKeyDialog
                open={isDialogOpen}
                onOpenChange={setIsDialogOpen}
                configured={isConfigured}
            />
        </SettingsSection>
    )
}
