/**
 * Public API của feature Settings.
 *
 * Chỉ export những gì bên ngoài feature được dùng. Component, service, schema nội bộ không export
 * để tránh phụ thuộc chéo vào chi tiết triển khai.
 */
export { SettingsPage } from './components/SettingsPage'
export { FirstRunApiKeyDialog } from './components/FirstRunApiKeyDialog'
export { useCredentialStatus } from './hooks/useCredentialStatus'
export { useConnectionCheck } from './hooks/useConnectionCheck'
export { useApplyTheme } from './hooks/useApplyTheme'
export { useThemeSelection } from './hooks/useThemeSelection'
export {
    applyPreferences,
    hydratePreferences,
    queuePreferencesSave
} from './services/preferences.service'
export {
    selectCredentialStatus,
    selectIsConfigured,
    useCredentialStore
} from './store/credential.store'
export {
    getGenerationSettings,
    selectGenerationSettings,
    useGenerationStore
} from './store/generation.store'
export { selectTheme, useThemeStore, type Theme } from './store/theme.store'
