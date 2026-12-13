import { _electron as electron, expect, test } from '@playwright/test'

test('launches the app, renders the workspace and navigates to Settings', async () => {
    const electronApp = await electron.launch({ args: ['.'] })

    try {
        const window = await electronApp.firstWindow()

        // Hộp thoại first-run chỉ xuất hiện khi chưa có key (máy dev có thể đã cấu hình).
        const skipButton = window.getByRole('button', { name: 'Bỏ qua lần này' })
        const brandLink = window.getByRole('link', { name: 'MintCode Agent' })
        // Chờ một trong hai trạng thái: hộp thoại first-run hoặc header đã hiện.
        await Promise.race([
            skipButton.waitFor({ state: 'visible' }),
            brandLink.waitFor({ state: 'visible' })
        ])

        if (await skipButton.isVisible()) {
            await expect(
                window.getByRole('heading', { name: 'Chào mừng đến với MintCode AI' })
            ).toBeVisible()
            await skipButton.click()
        }

        // Header + trạng thái model chứng minh Renderer khởi động và IPC credential chạy.
        await expect(brandLink).toBeVisible()
        await expect(window.getByRole('link', { name: 'Cài đặt', exact: true })).toBeVisible()
        // Dữ liệu dev có thể đã có session/tiêu đề thật; không phụ thuộc tiêu đề mặc định.
        await expect(window.getByRole('heading', { name: 'Sessions Chat' })).toBeVisible()
        await expect(window.getByRole('status')).toContainText(
            /Nemotron 3 Ultra · (Đã lưu khóa|Chưa kết nối khóa|Thiếu kho mã hóa)/
        )

        await window.getByRole('link', { name: 'Cài đặt', exact: true }).click()

        await expect(
            window.getByRole('heading', { name: 'Cài đặt hệ thống & Quản lý API Key' })
        ).toBeVisible()
        await expect(window.getByRole('link', { name: 'Quay lại Workspace' })).toBeVisible()

        // Mở hộp thoại thêm/thay key để xác nhận form F1 vẫn còn nguyên chức năng.
        await window.getByRole('button', { name: 'Thêm Key mới' }).click()
        await expect(window.getByRole('dialog')).toBeVisible()
        await expect(window.getByLabel('API Key (NVIDIA)')).toBeVisible()
        await window.getByRole('button', { name: 'Hủy' }).click()

        await window.getByRole('link', { name: 'Quay lại Workspace' }).click()
        await expect(window.getByRole('heading', { name: 'Sessions Chat' })).toBeVisible()
    } finally {
        await electronApp.close()
    }
})
