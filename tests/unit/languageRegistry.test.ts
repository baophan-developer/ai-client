import { describe, expect, it } from 'vitest'
import {
    languageLabel,
    normalizeLanguage,
    SUPPORTED_LANGUAGES
} from '@/features/chat/utils/languageRegistry'

describe('normalizeLanguage', () => {
    it('chuẩn hóa alias thường gặp', () => {
        expect(normalizeLanguage('ts')).toBe('typescript')
        expect(normalizeLanguage('JS')).toBe('javascript')
        expect(normalizeLanguage('bash')).toBe('shellscript')
        expect(normalizeLanguage('yml')).toBe('yaml')
        expect(normalizeLanguage('c++')).toBe('cpp')
        expect(normalizeLanguage('c#')).toBe('csharp')
        expect(normalizeLanguage('Pwsh')).toBe('powershell')
    })

    it('bỏ phần info string phía sau ngôn ngữ', () => {
        expect(normalizeLanguage('ts title="app.ts"')).toBe('typescript')
    })

    it('trả null cho info string không an toàn hoặc không hỗ trợ', () => {
        expect(normalizeLanguage('js"><script>')).toBeNull()
        expect(normalizeLanguage('a'.repeat(40))).toBeNull()
        expect(normalizeLanguage('brainfuck')).toBeNull()
        expect(normalizeLanguage(null)).toBeNull()
        expect(normalizeLanguage('   ')).toBeNull()
    })

    it('mọi ngôn ngữ được hỗ trợ đều có nhãn hiển thị', () => {
        for (const language of Object.keys(SUPPORTED_LANGUAGES)) {
            expect(
                languageLabel(language as keyof typeof SUPPORTED_LANGUAGES).length
            ).toBeGreaterThan(0)
        }
    })
})
