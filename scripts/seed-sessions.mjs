#!/usr/bin/env node
/* eslint-disable @typescript-eslint/explicit-function-return-type -- script Node thuần cho dev, không nằm trong app source và không qua tsc */
/**
 * Seed session mẫu để kiểm thử sidebar F5 khi F6 (chat) chưa có.
 *
 * Vì F5 chưa có chức năng gửi tin nhắn, mọi session tạo từ UI đều có messageCount = 0 và quy tắc D3
 * sẽ tái sử dụng session rỗng đang mở thay vì tạo session mới. Script này ghi thẳng các file session
 * hợp lệ (có sẵn tin nhắn) vào thư mục dữ liệu của app; lần khởi động sau, F4 sẽ quét, nhận (adopt)
 * các file này và dựng lại index.
 *
 * Cách dùng (DỪNG APP TRƯỚC):
 *   node scripts/seed-sessions.mjs
 *   node scripts/seed-sessions.mjs --data "C:\\Users\\...\\AppData\\Roaming\\ai-client\\data"
 *   node scripts/seed-sessions.mjs --count 3
 *
 * Script chỉ ghi file session, KHÔNG xoá dữ liệu cũ và không sửa file nào khác.
 */

import { randomUUID } from 'node:crypto'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'

/**
 * Đọc tham số dòng lệnh đơn giản (không cần thư viện).
 *
 * @param {string[]} argv Tham số sau `node script`.
 * @returns {{ data: string | null, count: number }} Cấu hình đã đọc.
 */
function readArgs(argv) {
    const args = { data: null, count: 6 }

    for (let index = 0; index < argv.length; index += 1) {
        const arg = argv[index]
        if (arg === '--data') args.data = argv[index + 1]
        if (arg === '--count') args.count = Number(argv[index + 1])
    }

    return args
}

/**
 * Ứng dụng có thể dùng tên `ai-client` (dev) hoặc `my-app` (packaged).
 *
 * @returns {string[]} Các đường dẫn `data/` ứng viên.
 */
function defaultDataCandidates() {
    const appData =
        process.platform === 'win32'
            ? process.env.APPDATA
            : process.platform === 'darwin'
              ? path.join(os.homedir(), 'Library', 'Application Support')
              : process.env.XDG_CONFIG_HOME || path.join(os.homedir(), '.config')

    if (!appData) return []
    return ['ai-client', 'my-app'].map((name) => path.join(appData, name, 'data'))
}

/**
 * Xác định thư mục `data/` cần seed.
 *
 * @param {string | null} explicit Đường dẫn người dùng truyền qua `--data`.
 * @returns {string} Đường dẫn tuyệt đối.
 */
function resolveDataDir(explicit) {
    if (explicit) return path.resolve(explicit)

    const candidates = defaultDataCandidates()
    const existing = candidates.find((candidate) => existsSync(candidate))
    if (existing) return existing

    if (candidates.length === 0) {
        throw new Error('Không xác định được thư mục dữ liệu; hãy truyền --data "<path>".')
    }

    return candidates[0]
}

/**
 * ISO timestamp cách hiện tại một số phút.
 *
 * @param {number} minutes Số phút trước.
 * @returns {string} Thời gian ISO 8601.
 */
function minutesAgo(minutes) {
    return new Date(Date.now() - minutes * 60_000).toISOString()
}

/**
 * Các session mẫu: có ít nhất một tin nhắn (trừ session cuối) để `messageCount > 0`,
 * cho phép bấm "Session mới" tạo session mới theo D3.
 *
 * @returns {Array<{ title: string, minutes: number, messages: Array<[string, string]> }>} Dữ liệu mẫu.
 */
function buildSamples() {
    const samples = [
        {
            title: 'Giải thích async/await trong JavaScript',
            minutes: 5,
            messages: [
                ['user', 'Giải thích async/await trong JavaScript giúp mình với.'],
                ['assistant', 'async/await là cú pháp đường (syntactic sugar) của Promise…']
            ]
        },
        {
            title: '你好，世界 — ví dụ CJK',
            minutes: 120,
            messages: [
                ['user', '你好，世界'],
                ['assistant', '你好！有什么可以帮你？']
            ]
        },
        {
            title: '🚀 Kế hoạch ra mắt sản phẩm',
            minutes: 60 * 26,
            messages: [['user', 'Lên kế hoạch ra mắt sản phẩm trong 4 tuần.']]
        },
        {
            title: '<img src=x onerror=alert(1)>',
            minutes: 60 * 24 * 10,
            messages: [['user', 'Tiêu đề này phải hiển thị dưới dạng văn bản thuần.']]
        },
        {
            title: 'x'.repeat(180),
            minutes: 60 * 24 * 20,
            messages: [['user', 'Tiêu đề rất dài, không có khoảng trắng, để kiểm tra truncate.']]
        },
        {
            title: 'Cuộc trò chuyện mới',
            minutes: 60 * 24 * 30,
            messages: []
        }
    ]

    return samples
}

/**
 * Ghi các file session mẫu và in hướng dẫn.
 *
 * @returns {void}
 */
function main() {
    const args = readArgs(process.argv.slice(2))
    const dataDir = resolveDataDir(args.data)
    const sessionsDir = path.join(dataDir, 'sessions')
    const count = Number.isFinite(args.count) ? Math.max(1, Math.trunc(args.count)) : 6
    const samples = buildSamples().slice(0, Math.min(count, 6))

    mkdirSync(sessionsDir, { recursive: true })

    const created = []
    for (const sample of samples) {
        const sessionId = randomUUID()
        const createdAt = minutesAgo(sample.minutes + 1)
        const updatedAt = minutesAgo(sample.minutes)
        const messages = sample.messages.map(([role, content]) => ({
            id: randomUUID(),
            role,
            content,
            status: 'complete',
            createdAt
        }))

        const session = {
            schemaVersion: 1,
            id: sessionId,
            title: sample.title,
            createdAt,
            updatedAt,
            messages
        }

        const filePath = path.join(sessionsDir, `${sessionId}.json`)
        writeFileSync(filePath, JSON.stringify(session, null, 2), 'utf8')
        created.push({ id: sessionId, title: sample.title, messageCount: messages.length })
    }

    console.log(`Đã ghi ${created.length} session vào: ${sessionsDir}`)
    for (const entry of created) {
        console.log(`  - ${entry.messageCount} tin nhắn | ${entry.id} | ${entry.title}`)
    }

    console.log('')
    console.log('Bước tiếp theo:')
    console.log('  1. Khởi động lại app (index sẽ được dựng lại và nhận các file này).')
    console.log('  2. Chọn một session CÓ tin nhắn rồi bấm "Session mới" để tạo session mới (D3).')
    console.log(
        '  3. Session vừa tạo đang rỗng nên bấm "Session mới" lần nữa sẽ tái sử dụng nó (D3).'
    )
    console.log(
        '  4. Session "Cuộc trò chuyện mới" (0 tin nhắn) minh hoạ trường hợp D3 tái sử dụng.'
    )
}

try {
    main()
} catch (error) {
    console.error(
        `Không seed được session: ${error instanceof Error ? error.message : String(error)}`
    )
    process.exitCode = 1
}
