/**
 * Public API của module Storage ở Renderer (F4).
 *
 * Chỉ export phần bên ngoài cần: banner khôi phục dữ liệu cho app shell và hook trạng thái.
 */
export { RecoveryNoticeBanner } from './components/RecoveryNoticeBanner'
export { useStorageStatus } from './hooks/useStorageStatus'
export { selectStorageLoading, selectStorageStatus, useStorageState } from './store/storage.store'
