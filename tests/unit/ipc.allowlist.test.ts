import { describe, expect, it } from 'vitest'
import { IPC } from '@main/ipc/channels'

/**
 * Guard: danh sách kênh IPC là bề mặt bảo mật. Thêm/bớt kênh phải sửa test này một cách có chủ đích.
 */
const EXPECTED_CHANNELS = [
    'APP_COMMAND',
    'ATTACHMENTS_DISCARD',
    'ATTACHMENTS_GET_CONSENT_STATUS',
    'ATTACHMENTS_GET_PREVIEW',
    'ATTACHMENTS_PREPARE',
    'ATTACHMENTS_RESET_CONSENT',
    'CHAT_ABORT',
    'CHAT_GET_ACTIVE',
    'CHAT_RETRY',
    'CHAT_SEND',
    'CHAT_STREAM_EVENT',
    'CHAT_SUBMIT',
    'CONNECTION_CHECK',
    'CREDENTIAL_CLEAR',
    'CREDENTIAL_SET',
    'CREDENTIAL_STATUS',
    'DIAGNOSTICS_REPORT',
    'EXTERNAL_OPEN',
    'PREFERENCES_GET',
    'PREFERENCES_SET',
    'SESSIONS_CHANGED',
    'SESSIONS_CREATE',
    'SESSIONS_DELETE',
    'SESSIONS_GET',
    'SESSIONS_LIST',
    'SESSIONS_RENAME',
    'STORAGE_DISMISS_NOTICE',
    'STORAGE_STATUS',
    'WORKSPACE_CHANGED',
    'WORKSPACE_CHECK_FILES',
    'WORKSPACE_CLOSE',
    'WORKSPACE_GET_CURRENT',
    'WORKSPACE_GET_STATUS',
    'WORKSPACE_LIST_DIRECTORY',
    'WORKSPACE_LIST_RECENT',
    'WORKSPACE_OPEN_RECENT',
    'WORKSPACE_READ_FILE',
    'WORKSPACE_REMOVE_RECENT',
    'WORKSPACE_SELECT'
]

describe('IPC allowlist', () => {
    it('có đúng bộ kênh đã được review (F8)', () => {
        expect(Object.keys(IPC).sort()).toEqual(EXPECTED_CHANNELS)
    })

    it('không còn kênh `ai:stream:*` của F3', () => {
        expect(Object.keys(IPC)).not.toContain('AI_STREAM_START')
        expect(Object.keys(IPC)).not.toContain('AI_STREAM_ABORT')
        expect(Object.keys(IPC)).not.toContain('AI_STREAM_EVENT')
        expect(Object.values(IPC).some((channel) => channel.startsWith('ai:stream'))).toBe(false)
    })

    it('tên kênh theo quy ước domain:action và không trùng', () => {
        const values = Object.values(IPC)

        for (const channel of values) {
            expect(channel).toMatch(/^[a-z]+:[a-zA-Z-]+(:[a-zA-Z]+)?$/)
        }
        expect(new Set(values).size).toBe(values.length)
    })
})
