import { describe, expect, it } from 'vitest'
import {
    evaluateAttachmentPath,
    isScanAlwaysPath,
    isSensitivePathBlocked
} from '@main/services/attachments/sensitive-path.policy'

/**
 * F10 — chính sách đường dẫn nhạy cảm (BLOCK / SCAN-ALWAYS).
 * Mọi tên đều được thử cả chữ HOA (Windows case-insensitive).
 */
describe('sensitive-path policy — BLOCK', () => {
    const blocked: Array<[string, string]> = [
        ['.env', 'environment'],
        ['.ENV', 'environment'],
        ['.env.local', 'environment'],
        ['config/.env.production', 'environment'],
        ['server.pem', 'private-key'],
        ['tls.KEY', 'private-key'],
        ['secret.p12', 'private-key'],
        ['cert.PFX', 'private-key'],
        ['store.jks', 'private-key'],
        ['app.keystore', 'private-key'],
        ['id_rsa', 'private-key'],
        ['id_rsa.pub', 'private-key'],
        ['keys/id_ed25519.bak', 'private-key'],
        ['id_ecdsa', 'private-key'],
        ['.npmrc', 'credential-store'],
        ['home/.pypirc', 'credential-store'],
        ['.netrc', 'credential-store'],
        ['.git-credentials', 'credential-store'],
        ['.pgpass', 'credential-store'],
        ['.my.cnf', 'credential-store'],
        ['config/.docker/config.json', 'credential-store'],
        ['config/.kube/config', 'credential-store'],
        ['config/.aws/credentials', 'credential-store'],
        ['Config/.AWS/CONFIG', 'credential-store'],
        ['.ssh/known_hosts', 'credential-store'],
        ['.gnupg/trustdb.gpg', 'credential-store'],
        ['passwords.kdbx', 'credential-store'],
        ['office.ovpn', 'credential-store'],
        ['terraform.tfstate', 'terraform-state'],
        ['terraform.tfstate.backup', 'terraform-state'],
        ['prod.tfvars', 'terraform-state'],
        ['prod.tfvars.json', 'terraform-state'],
        ['secrets.json', 'secrets-data-file'],
        ['Config/secrets.yaml', 'secrets-data-file'],
        ['credentials.yml', 'secrets-data-file'],
        ['credentials.toml', 'secrets-data-file'],
        ['project/.git/config', 'vcs-or-app-data']
    ]

    for (const [path, category] of blocked) {
        it(`chặn ${path} (${category})`, () => {
            const result = evaluateAttachmentPath(path)
            expect(result.blocked).toBe(true)
            expect(result.category).toBe(category)
            expect(isSensitivePathBlocked(path)).toBe(true)
            expect(isScanAlwaysPath(path)).toBe(false)
        })
    }
})

describe('sensitive-path policy — cho phép', () => {
    const allowed = [
        '.env.example',
        '.env.sample',
        '.env.template',
        '.env.dist',
        'config/.ENV.EXAMPLE',
        'certificate.crt',
        'public.cer',
        'authorized.pub',
        'my.environment.ts',
        'keyboard.ts',
        'credentials.service.ts',
        'secrets.ts',
        'src/config/environment.json',
        '.envrc',
        'secrets.example.json',
        'credentials.sample.yaml',
        'src/main.ts',
        'README.md'
    ]

    for (const path of allowed) {
        it(`không chặn ${path}`, () => {
            expect(isSensitivePathBlocked(path)).toBe(false)
        })
    }
})

describe('sensitive-path policy — SCAN-ALWAYS', () => {
    const scanAlways = [
        '.env.example',
        '.env.sample',
        '.env.template',
        '.env.dist',
        'docker-compose.yml',
        'docker-compose.override.yaml',
        'app.config.ts',
        'config.json',
        'config.yaml',
        'config.toml',
        'settings.ini',
        '.github/workflows/ci.yml',
        '.gitlab-ci.yml',
        'secrets.example.json',
        'credentials.sample.yaml'
    ]

    for (const path of scanAlways) {
        it(`đánh dấu SCAN-ALWAYS: ${path}`, () => {
            const result = evaluateAttachmentPath(path)
            expect(result.blocked).toBe(false)
            expect(result.scanAlways).toBe(true)
        })
    }

    it('không đánh dấu SCAN-ALWAYS cho mã nguồn thường', () => {
        expect(isScanAlwaysPath('src/main.ts')).toBe(false)
        expect(isScanAlwaysPath('README.md')).toBe(false)
    })
})
