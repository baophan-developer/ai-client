import { _electron as electron, expect, test } from '@playwright/test'

test('launches Electron app and renders main window', async () => {
    const electronApp = await electron.launch({
        args: ['.']
    })

    try {
        const window = await electronApp.firstWindow()
        await expect(window.getByText('Wellcome!')).toBeVisible()
    } finally {
        await electronApp.close()
    }
})
