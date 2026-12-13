import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
    createLogger,
    logger,
    resetLoggerSinkForTests,
    setLoggerSink
} from '@main/services/logger/logger.service'
import { createRotatingFileSink, getLogsDirectory } from '@main/app/log-file.sink'
import { createErrorId, errorKindOf, sanitizeLogText } from '@main/app/redaction'

const directories: string[] = []

/** Thư mục tạm cho test log. */
function tempDirectory(): string {
    const directory = mkdtempSync(join(tmpdir(), 'mintcode-f8-log-'))
    directories.push(directory)
    return directory
}

afterEach(() => {
    while (directories.length > 0) {
        const directory = directories.pop()
        if (directory) rmSync(directory, { recursive: true, force: true })
    }
    resetLoggerSinkForTests()
    vi.restoreAllMocks()
})

describe('redaction (F8, A3)', () => {
    it('chỉ trả loại lỗi, không trả message', () => {
        expect(errorKindOf(new Error('API KEY nvapi-sentinel'))).toBe('Error')
        expect(errorKindOf('chuỗi bí mật')).toBe('string')
        expect(errorKindOf(null)).toBe('object')
    })

    it('sanitize bỏ ký tự điều khiển, gộp khoảng trắng và giới hạn độ dài', () => {
        expect(sanitizeLogText('a\nb\tc\u0000d')).toBe('a b c d')
        expect(sanitizeLogText('x'.repeat(500))).toHaveLength(120)
    })

    it('error id có định dạng ổn định', () => {
        expect(createErrorId()).toMatch(/^err_[0-9a-f]{8}$/)
        expect(createErrorId(() => Buffer.from([0xde, 0xad, 0xbe, 0xef]))).toBe('err_deadbeef')
        expect(
            createErrorId(() => {
                throw new Error('no random')
            })
        ).toMatch(/^err_[0-9a-f]{1,8}$/)
    })

    it('logger ghi field nhưng làm sạch ký tự điều khiển', () => {
        const sink = vi.fn()
        const testLogger = createLogger({ sink, now: () => new Date(0) })

        testLogger.error('app', 'uncaught_exception', { kind: 'E\nvil', errorId: 'err_1' })

        expect(sink).toHaveBeenCalledTimes(1)
        const line = sink.mock.calls[0][1] as string
        expect(line).toContain('kind=E vil')
        expect(line).not.toContain('\nE')
    })
})

describe('rotating file sink (F8, A3)', () => {
    it('ghi file và xoay vòng khi vượt dung lượng, giữ số file tối đa', () => {
        const directory = tempDirectory()
        const sink = createRotatingFileSink({
            directory,
            maxFileBytes: 120,
            maxFiles: 2
        })

        for (let index = 0; index < 30; index += 1) {
            sink('info', `[2026-01-01T00:00:00.000Z] INFO [test] line ${index}`)
        }

        const files = readdirSync(directory).sort()
        expect(files.length).toBeLessThanOrEqual(2)
        expect(files).toContain('main.log')

        const newest = readFileSync(join(directory, 'main.log'), 'utf8')
        expect(newest).toContain('line 29')
    })

    it('lỗi ghi file không bao giờ ném ra ngoài', () => {
        const notADirectory = join(tempDirectory(), 'file.txt')
        writeFileSync(notADirectory, 'x')
        const sink = createRotatingFileSink({ directory: join(notADirectory, 'logs') })

        expect(() => sink('error', 'line')).not.toThrow()
    })

    it('getLogsDirectory nằm dưới userData', () => {
        expect(getLogsDirectory('/tmp/userData')).toBe(join('/tmp/userData', 'logs'))
    })
})

describe('logger sink toàn cục', () => {
    it('setLoggerSink đổi nơi nhận log của `logger` dùng chung', () => {
        const lines: string[] = []
        setLoggerSink((_level, line) => lines.push(line))

        logger.info('storage', 'initialized', { sessions: 1 })

        expect(lines).toHaveLength(1)
        expect(lines[0]).toContain('sessions=1')
        expect(existsSync(join(tmpdir(), 'không-tồn-tại'))).toBe(false)
    })
})
