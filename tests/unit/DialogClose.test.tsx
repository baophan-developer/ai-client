import { useState } from 'react'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogTitle,
    Sheet,
    SheetContent,
    SheetDescription,
    SheetHeader,
    SheetTitle
} from '@/components/ui'
import { ApiKeyDialog } from '@/features/settings/components/ApiKeyDialog'
import { installMockApi } from '../mocks/api'

/**
 * Regression: nút X của `DialogContent`/`SheetContent` từng là `<Button>` thuần nên bấm không đóng
 * gì cả. Test này khoá lại hành vi "nút X phải đóng hộp thoại".
 */

/** Dialog có state thật để kiểm chứng việc đóng thực sự xảy ra. */
function DialogHarness(): React.JSX.Element {
    const [open, setOpen] = useState(true)

    return (
        <Dialog open={open} onOpenChange={setOpen}>
            <DialogContent>
                <DialogTitle>Hộp thoại thử</DialogTitle>
                <DialogDescription>Nội dung thử.</DialogDescription>
            </DialogContent>
        </Dialog>
    )
}

/** Sheet có state thật để kiểm chứng việc đóng thực sự xảy ra. */
function SheetHarness(): React.JSX.Element {
    const [open, setOpen] = useState(true)

    return (
        <Sheet open={open} onOpenChange={setOpen}>
            <SheetContent>
                <SheetHeader>
                    <SheetTitle>Drawer thử</SheetTitle>
                    <SheetDescription>Nội dung thử.</SheetDescription>
                </SheetHeader>
            </SheetContent>
        </Sheet>
    )
}

describe('nút đóng hộp thoại', () => {
    it('đóng Dialog khi bấm nút X', async () => {
        const user = userEvent.setup()
        render(<DialogHarness />)

        expect(await screen.findByRole('dialog')).toBeInTheDocument()

        await user.click(screen.getByRole('button', { name: 'Đóng' }))

        await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    })

    it('đóng Sheet khi bấm nút X', async () => {
        const user = userEvent.setup()
        render(<SheetHarness />)

        expect(await screen.findByRole('dialog')).toBeInTheDocument()

        await user.click(screen.getByRole('button', { name: 'Đóng' }))

        await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    })

    it('đóng ApiKeyDialog bằng nút X và báo onOpenChange(false)', async () => {
        const user = userEvent.setup()
        const onOpenChange = vi.fn()
        render(<ApiKeyDialog open onOpenChange={onOpenChange} configured={false} />)

        expect(await screen.findByRole('dialog')).toBeInTheDocument()

        await user.click(screen.getByRole('button', { name: 'Đóng' }))

        expect(onOpenChange).toHaveBeenCalledWith(false)
    })

    it('nút X không gửi form (không gọi API Key save)', async () => {
        const user = userEvent.setup()
        const onOpenChange = vi.fn()
        const api = installMockApi()
        render(<ApiKeyDialog open onOpenChange={onOpenChange} configured />)

        await user.click(await screen.findByRole('button', { name: 'Đóng' }))

        expect(api.set).not.toHaveBeenCalled()
        expect(onOpenChange).toHaveBeenCalledTimes(1)
        expect(onOpenChange).toHaveBeenCalledWith(false)
    })
})
