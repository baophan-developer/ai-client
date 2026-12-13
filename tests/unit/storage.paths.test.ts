import path from 'node:path'
import { describe, expect, it } from 'vitest'
import {
    assertSessionId,
    isSessionFileName,
    isTempFileName,
    isValidSessionId,
    resolveStoragePath,
    resolveStorageRoot,
    sessionFileKey,
    sessionIdFromFileName
} from '@main/services/storage/storage.paths'

const ROOT = path.resolve('fake-user-data')
const VALID_ID = '3fa85f64-5717-4562-b3fc-2c963f66afa6'

describe('storage paths', () => {
    it('đặt thư mục dữ liệu trong userData', () => {
        expect(resolveStorageRoot(ROOT)).toBe(path.join(ROOT, 'data'))
    })

    it('tạo khóa file session từ id hợp lệ', () => {
        expect(sessionFileKey(VALID_ID)).toBe(`sessions/${VALID_ID}.json`)
    })

    it('từ chối id không phải UUID', () => {
        const invalidIds: unknown[] = [
            '',
            'abc',
            '../escape',
            '..\\escape',
            'sessions/../../x',
            'C:\\Windows\\system32',
            '/etc/passwd',
            `${VALID_ID}/../x`,
            `${VALID_ID}.json`,
            `${VALID_ID}\0`,
            'CON',
            'NUL',
            'COM1',
            'a'.repeat(65),
            null,
            undefined,
            42,
            {}
        ]

        for (const invalid of invalidIds) {
            expect(isValidSessionId(invalid)).toBe(false)
            expect(() => sessionFileKey(invalid as string)).toThrow()
        }
    })

    it('chấp nhận UUID và trả lại chính id đó', () => {
        expect(isValidSessionId(VALID_ID)).toBe(true)
        expect(assertSessionId(VALID_ID)).toBe(VALID_ID)
    })

    it('giữ mọi đường dẫn trong thư mục dữ liệu', () => {
        expect(resolveStoragePath(ROOT, 'preferences.json')).toBe(
            path.join(ROOT, 'preferences.json')
        )
        expect(resolveStoragePath(ROOT, 'sessions/index.json')).toBe(
            path.join(ROOT, 'sessions', 'index.json')
        )
    })

    it('từ chối khóa thoát khỏi thư mục dữ liệu', () => {
        const escapingKeys = [
            '../outside.json',
            'sessions/../../outside.json',
            '..\\outside.json',
            '/etc/passwd',
            '',
            'bad\0key'
        ]

        if (process.platform === 'win32') escapingKeys.push('C:\\outside.json')

        for (const key of escapingKeys) {
            expect(() => resolveStoragePath(ROOT, key)).toThrow()
        }
    })

    it('nhận diện tên file session và lấy lại id', () => {
        expect(isSessionFileName(`${VALID_ID}.json`)).toBe(true)
        expect(sessionIdFromFileName(`${VALID_ID}.json`)).toBe(VALID_ID)
        expect(isSessionFileName('index.json')).toBe(false)
        expect(isSessionFileName(`${VALID_ID}.json.tmp-abc`)).toBe(false)
        expect(sessionIdFromFileName('index.json')).toBeNull()
    })

    it('chỉ coi đúng mẫu file tạm của app là file tạm', () => {
        expect(isTempFileName('preferences.json.tmp-3fa85f64-5717-4562-b3fc-2c963f66afa6')).toBe(
            true
        )
        expect(isTempFileName('preferences.json')).toBe(false)
        expect(isTempFileName('preferences.json.bak')).toBe(false)
    })
})
