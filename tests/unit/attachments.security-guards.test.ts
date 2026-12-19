import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const ATTACHMENT_MAIN_DIR = join(process.cwd(), 'src', 'main', 'services', 'attachments')
const ATTACHMENT_IPC_FILE = join(process.cwd(), 'src', 'main', 'ipc', 'attachments.ipc.ts')

/** Đọc một file trong thư mục attachments. */
function readAttachmentSource(file: string): string {
    return readFileSync(join(ATTACHMENT_MAIN_DIR, file), 'utf8')
}

/** Liệt kê toàn bộ file .ts trong thư mục attachments. */
function listAttachmentFiles(): string[] {
    const files: string[] = []
    for (const entry of readdirSync(ATTACHMENT_MAIN_DIR)) {
        const full = join(ATTACHMENT_MAIN_DIR, entry)
        if (statSync(full).isDirectory()) continue
        if (full.endsWith('.ts')) files.push(full)
    }
    return files
}

describe('security guards của F10', () => {
    it('module policy/service không ghi/xóa/chmod file, không child_process, không network/Electron', () => {
        const pureModules = [
            'sensitive-path.policy.ts',
            'secret.scanner.ts',
            'attachment.budget.ts',
            'attachment.serializer.ts',
            'attachment.service.ts'
        ]
        const source = pureModules.map(readAttachmentSource).join('\n')

        for (const forbidden of [
            'writeFile',
            'appendFile',
            'createWriteStream',
            'rename(',
            'unlink(',
            'chmod(',
            'chown(',
            'mkdir(',
            'child_process',
            'execSync',
            'spawn(',
            "from 'electron'",
            "from 'node:fs'",
            'axios',
            'fetch('
        ]) {
            expect(source, forbidden).not.toContain(forbidden)
        }
    })

    it('module policy/scanner/serializer/budget thuần: không import node:crypto hay storage', () => {
        const pureModules = [
            'sensitive-path.policy.ts',
            'secret.scanner.ts',
            'attachment.budget.ts',
            'attachment.serializer.ts'
        ]
        const source = pureModules.map(readAttachmentSource).join('\n')
        expect(source).not.toContain("from 'node:")
        expect(source).not.toContain("from '../storage")
    })

    it('attachment service không import Electron, không tự đọc fs (chỉ dùng cổng workspace F9)', () => {
        const source = readAttachmentSource('attachment.service.ts')
        expect(source).not.toContain("from 'electron'")
        expect(source).not.toContain("from 'node:fs")
        expect(source).not.toContain('readWorkspaceFile(')
        expect(source).toContain('workspace.readFile')
    })

    it('IPC attachments chỉ validate + gọi service, không đọc/ghi file trực tiếp', () => {
        const source = readFileSync(ATTACHMENT_IPC_FILE, 'utf8')
        for (const forbidden of [
            'node:fs',
            'readFile',
            'writeFile',
            'child_process',
            'workspace.readFile',
            'dialog',
            'showMessageBox'
        ]) {
            expect(source, forbidden).not.toContain(forbidden)
        }
        // Không có thao tác nào cho Renderer tự cấp consent.
        expect(source).not.toMatch(/\bgrantConsent\b|consent\.grant\(/i)
        expect(source).not.toMatch(/\bsetConsent\s*[:(]/i)
    })

    it('không có API nào trong attachments main ghi nội dung tệp xuống đĩa', () => {
        // Chỉ consent.service được dùng store (F4) để ghi metadata đồng ý; file này không nhận nội dung.
        const files = listAttachmentFiles()
        for (const file of files) {
            // provider.ts là lớp lắp ráp Electron (dialog native/userData) — được phép import electron.
            if (file.endsWith('attachment.provider.ts')) continue
            const source = readFileSync(file, 'utf8')
            expect(source, file).not.toContain('dangerouslySetInnerHTML')
            expect(source, file).not.toContain("from 'electron'")
        }
    })

    it('UI mới của attachments không dùng HTML thô', () => {
        const rendererFiles = [
            join(
                process.cwd(),
                'src',
                'renderer',
                'src',
                'features',
                'chat',
                'components',
                'AttachmentArea.tsx'
            ),
            join(
                process.cwd(),
                'src',
                'renderer',
                'src',
                'features',
                'chat',
                'components',
                'AttachmentPreviewDialog.tsx'
            ),
            join(
                process.cwd(),
                'src',
                'renderer',
                'src',
                'features',
                'settings',
                'components',
                'PrivacySection.tsx'
            )
        ]
        for (const file of rendererFiles) {
            const source = readFileSync(file, 'utf8')
            expect(source, file).not.toMatch(/dangerouslySetInnerHTML\s*[:=]/)
            expect(source, file).not.toMatch(/\.innerHTML\s*=/)
            expect(source, file).not.toContain('rehype-raw')
        }
    })
})
