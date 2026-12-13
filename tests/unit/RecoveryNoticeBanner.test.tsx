import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'
import { RecoveryNoticeBanner } from '@/features/storage/components/RecoveryNoticeBanner'
import { STORAGE_MESSAGES } from '@/features/storage/storage.constants'
import { useStorageState } from '@/features/storage/store/storage.store'
import type { StorageNoticeKind, StorageStatus } from '@/shared/types/storage'
import { installMockApi } from '../mocks/api'

const NOTICE_ID = '55555555-5555-4555-8555-555555555555'
const OTHER_NOTICE_ID = '66666666-6666-4666-8666-666666666666'
const AT = '2026-01-02T03:04:05.000Z'

/** Trạng thái không có vấn đề. */
const HEALTHY: StorageStatus = { readOnly: false, writeHealthy: true, notices: [] }

/** Tạo status với một thông báo đóng được. */
function statusWithNotice(kind: StorageNoticeKind): StorageStatus {
    return {
        readOnly: false,
        writeHealthy: true,
        notices: [{ id: NOTICE_ID, kind, at: AT }]
    }
}

describe('RecoveryNoticeBanner', () => {
    let api: ReturnType<typeof installMockApi>

    beforeEach(() => {
        api = installMockApi()
        useStorageState.setState({ status: null, isLoading: false })
    })

    it('không render gì khi lưu trữ bình thường', async () => {
        api.getStorageStatus.mockResolvedValue({ ok: true, data: HEALTHY })

        const { container } = render(<RecoveryNoticeBanner />)

        await waitFor(() => expect(api.getStorageStatus).toHaveBeenCalled())
        await waitFor(() => expect(container).toBeEmptyDOMElement())
    })

    it.each<[StorageNoticeKind, string]>([
        ['DATA_RECOVERED', STORAGE_MESSAGES.notice.DATA_RECOVERED.title],
        ['DATA_QUARANTINED', STORAGE_MESSAGES.notice.DATA_QUARANTINED.title],
        ['INDEX_REBUILT', STORAGE_MESSAGES.notice.INDEX_REBUILT.title],
        ['NEWER_VERSION_READ_ONLY', STORAGE_MESSAGES.notice.NEWER_VERSION_READ_ONLY.title],
        ['WRITE_FAILING', STORAGE_MESSAGES.notice.WRITE_FAILING.title],
        ['PREFERENCES_RESET', STORAGE_MESSAGES.notice.PREFERENCES_RESET.title]
    ])('hiển thị câu chữ riêng cho thông báo %s', async (kind, title) => {
        api.getStorageStatus.mockResolvedValue({ ok: true, data: statusWithNotice(kind) })

        render(<RecoveryNoticeBanner />)

        expect(await screen.findByText(title)).toBeInTheDocument()
        expect(
            screen.getByRole('region', { name: STORAGE_MESSAGES.bannerRegionLabel })
        ).toBeInTheDocument()
    })

    it('hiển thị trạng thái chỉ đọc thường trực và không cho đóng', async () => {
        api.getStorageStatus.mockResolvedValue({
            ok: true,
            data: {
                readOnly: true,
                writeHealthy: true,
                notices: [{ id: NOTICE_ID, kind: 'NEWER_VERSION_READ_ONLY', at: AT }]
            }
        })

        render(<RecoveryNoticeBanner />)

        expect(await screen.findByText(STORAGE_MESSAGES.readOnly.title)).toBeInTheDocument()
        // Thông báo trùng nội dung với trạng thái thường trực bị ẩn.
        expect(
            screen.queryByText(STORAGE_MESSAGES.notice.NEWER_VERSION_READ_ONLY.title)
        ).not.toBeInTheDocument()
        expect(
            screen.queryByRole('button', { name: STORAGE_MESSAGES.dismissAction })
        ).not.toBeInTheDocument()
    })

    it('hiển thị trạng thái ghi lỗi thường trực và không cho đóng', async () => {
        api.getStorageStatus.mockResolvedValue({
            ok: true,
            data: {
                readOnly: false,
                writeHealthy: false,
                notices: [{ id: NOTICE_ID, kind: 'WRITE_FAILING', at: AT }]
            }
        })

        render(<RecoveryNoticeBanner />)

        expect(await screen.findByText(STORAGE_MESSAGES.writeFailing.title)).toBeInTheDocument()
        expect(
            screen.queryByRole('button', { name: STORAGE_MESSAGES.dismissAction })
        ).not.toBeInTheDocument()
    })

    it('đóng một thông báo qua IPC và gỡ dòng đó khỏi banner', async () => {
        const user = userEvent.setup()
        api.getStorageStatus.mockResolvedValue({
            ok: true,
            data: {
                readOnly: false,
                writeHealthy: true,
                notices: [
                    { id: NOTICE_ID, kind: 'DATA_QUARANTINED', at: AT },
                    { id: OTHER_NOTICE_ID, kind: 'INDEX_REBUILT', at: AT }
                ]
            }
        })
        api.dismissStorageNotice.mockResolvedValue({ ok: true, data: undefined })

        render(<RecoveryNoticeBanner />)

        await screen.findByText(STORAGE_MESSAGES.notice.DATA_QUARANTINED.title)
        expect(
            screen.getAllByRole('button', { name: STORAGE_MESSAGES.dismissAction })
        ).toHaveLength(2)

        await user.click(screen.getAllByRole('button', { name: STORAGE_MESSAGES.dismissAction })[0])

        expect(api.dismissStorageNotice).toHaveBeenCalledWith([NOTICE_ID])
        await waitFor(() =>
            expect(
                screen.queryByText(STORAGE_MESSAGES.notice.DATA_QUARANTINED.title)
            ).not.toBeInTheDocument()
        )
        expect(screen.getByText(STORAGE_MESSAGES.notice.INDEX_REBUILT.title)).toBeInTheDocument()
    })

    it('giữ nguyên banner khi lời gọi dismiss thất bại', async () => {
        const user = userEvent.setup()
        api.getStorageStatus.mockResolvedValue({
            ok: true,
            data: statusWithNotice('DATA_QUARANTINED')
        })
        api.dismissStorageNotice.mockResolvedValue({
            ok: false,
            error: { code: 'INVALID_INPUT', message: 'Yêu cầu không hợp lệ.' }
        })

        render(<RecoveryNoticeBanner />)

        await screen.findByText(STORAGE_MESSAGES.notice.DATA_QUARANTINED.title)
        await user.click(screen.getByRole('button', { name: STORAGE_MESSAGES.dismissAction }))

        expect(screen.getByText(STORAGE_MESSAGES.notice.DATA_QUARANTINED.title)).toBeInTheDocument()
    })

    it('không render đường dẫn file hay nội dung thô', async () => {
        api.getStorageStatus.mockResolvedValue({
            ok: true,
            data: {
                readOnly: true,
                writeHealthy: false,
                notices: [{ id: NOTICE_ID, kind: 'DATA_QUARANTINED', at: AT }]
            }
        })

        const { container } = render(<RecoveryNoticeBanner />)

        await screen.findByText(STORAGE_MESSAGES.readOnly.title)
        const text = container.textContent ?? ''

        expect(text).not.toContain('.json')
        expect(text).not.toContain('C:\\')
        expect(text).not.toContain('/data/')
        expect(text).not.toContain('ENOSPC')
    })
})
