/**
 * Bề mặt công khai của feature chat cho F6/F7.
 *
 * Chỉ export phần typed API của streaming; không export component nào (F3 không có UI).
 */
export { chatStreamService, createChatStreamService } from './services/stream.service'
export type { ChatStreamService } from './services/stream.service'
export { useStreamRequest } from './hooks/useStreamRequest'
export type { UseStreamRequestResult } from './hooks/useStreamRequest'
export { selectIsStreaming, selectStreamRequest, useStreamStore } from './store/stream.store'
export type { StreamRequestState, StreamStoreState } from './store/stream.store'
