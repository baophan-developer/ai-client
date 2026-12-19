/**
 * Phân loại và giải mã nội dung file (F9, D8).
 *
 * Quy tắc:
 * - Có BOM: UTF-8 BOM / UTF-16LE / UTF-16BE; giải mã bằng `TextDecoder` chế độ fatal.
 * - Không BOM: NUL trong 8 KiB đầu hoặc tỷ lệ ký tự điều khiển cao → binary; còn lại phải là
 *   UTF-8 hợp lệ, nếu không → unsupported-encoding (không đoán encoding legacy).
 * - Preview bị cắt giữa ký tự nhiều byte sẽ được lùi về ranh giới hợp lệ; không bao giờ trả chuỗi
 *   đã giải mã sai rồi che lỗi.
 * - Ngôn ngữ lấy từ bảng tương thích alias của F7; file lạ là `plaintext`.
 */
import type { FileContent, FileVersion } from '../../../renderer/src/shared/types/workspace'

/** Kiểu encoding text được hỗ trợ. */
export type WorkspaceTextEncoding = 'utf-8' | 'utf-8-bom' | 'utf-16le' | 'utf-16be'

/** Kiểu xuống dòng được phát hiện. */
export type WorkspaceLineEnding = 'lf' | 'crlf' | 'cr' | 'mixed' | 'none'

/** Tỷ lệ ký tự điều khiển tối đa được coi là văn bản. */
const MAX_CONTROL_CHARACTER_RATIO = 0.1

/** Bảng extension → ngôn ngữ F7 hỗ trợ. */
const LANGUAGE_BY_EXTENSION: Readonly<Record<string, string>> = {
    js: 'javascript',
    mjs: 'javascript',
    cjs: 'javascript',
    jsx: 'jsx',
    ts: 'typescript',
    mts: 'typescript',
    cts: 'typescript',
    tsx: 'tsx',
    json: 'json',
    jsonc: 'json',
    json5: 'json',
    yaml: 'yaml',
    yml: 'yaml',
    html: 'html',
    htm: 'html',
    xml: 'html',
    svg: 'html',
    css: 'css',
    sh: 'shellscript',
    bash: 'shellscript',
    zsh: 'shellscript',
    py: 'python',
    sql: 'sql',
    md: 'markdown',
    mdx: 'markdown',
    diff: 'diff',
    patch: 'diff',
    c: 'c',
    h: 'c',
    cpp: 'cpp',
    cc: 'cpp',
    cxx: 'cpp',
    hpp: 'cpp',
    hh: 'cpp',
    cs: 'csharp',
    go: 'go',
    rs: 'rust',
    java: 'java',
    kt: 'kotlin',
    kts: 'kotlin',
    php: 'php',
    rb: 'ruby',
    ps1: 'powershell',
    psm1: 'powershell',
    psd1: 'powershell',
    dockerfile: 'dockerfile'
}

/**
 * detectFileLanguage
 *
 * Chức năng chính: suy ra language id từ tên file, dùng đúng id mà highlighter F7 hiểu.
 *
 * @param fileName Tên file hiển thị (không phải đường dẫn).
 * @returns Language id hoặc `plaintext`.
 */
export function detectFileLanguage(fileName: string): string {
    const lower = fileName.toLowerCase()
    if (lower === 'dockerfile' || lower.startsWith('dockerfile.')) return 'dockerfile'
    const dot = lower.lastIndexOf('.')
    if (dot <= 0 || dot === lower.length - 1) return 'plaintext'
    return LANGUAGE_BY_EXTENSION[lower.slice(dot + 1)] ?? 'plaintext'
}

/** Có ký tự NUL trong đoạn đầu hay không. */
function hasNullByte(bytes: Uint8Array): boolean {
    const limit = Math.min(bytes.length, 8 * 1024)
    for (let index = 0; index < limit; index += 1) {
        if (bytes[index] === 0) return true
    }
    return false
}

/** Tỷ lệ ký tự điều khiển (trừ tab/xuống dòng/xuống trang/lùi) có vượt ngưỡng không. */
function looksBinaryByControlRatio(bytes: Uint8Array): boolean {
    const limit = Math.min(bytes.length, 8 * 1024)
    if (limit === 0) return false

    let control = 0
    for (let index = 0; index < limit; index += 1) {
        const value = bytes[index] ?? 0
        const isControl =
            (value >= 0x01 && value <= 0x08) ||
            value === 0x0b ||
            value === 0x0c ||
            (value >= 0x0e && value <= 0x1f) ||
            value === 0x7f
        if (isControl) control += 1
    }
    return control / limit > MAX_CONTROL_CHARACTER_RATIO
}

/** Giải mã UTF-8 fatal, có lùi ranh giới khi preview bị cắt giữa ký tự. */
function decodeUtf8(
    bytes: Uint8Array,
    truncated: boolean
): { ok: true; text: string } | { ok: false } {
    const decoder = new TextDecoder('utf-8', { fatal: true })
    const maxTrim = truncated ? 3 : 0

    for (let trim = 0; trim <= maxTrim && trim <= bytes.length; trim += 1) {
        try {
            return { ok: true, text: decoder.decode(bytes.subarray(0, bytes.length - trim)) }
        } catch {
            // Thử lùi thêm tối đa 3 byte để bỏ ký tự nhiều byte bị cắt ở cuối preview.
        }
    }
    return { ok: false }
}

/** Giải mã UTF-16 fatal, lùi 2 byte khi preview cắt giữa đơn vị mã/surrogate. */
function decodeUtf16(
    bytes: Uint8Array,
    encoding: 'utf-16le' | 'utf-16be',
    truncated: boolean
): { ok: true; text: string } | { ok: false } {
    const decoder = new TextDecoder(encoding, { fatal: true })
    const maxTrim = truncated ? 4 : 0

    for (let trim = 0; trim <= maxTrim && trim <= bytes.length; trim += 2) {
        const end = bytes.length - trim
        if (end % 2 !== 0) continue
        try {
            return { ok: true, text: decoder.decode(bytes.subarray(0, end)) }
        } catch {
            // Thử bỏ thêm một đơn vị mã (và có thể là nửa surrogate pair).
        }
    }
    return { ok: false }
}

/**
 * detectLineEnding
 *
 * Chức năng chính: phát hiện kiểu xuống dòng của đoạn text đã giải mã.
 */
export function detectLineEnding(text: string): WorkspaceLineEnding {
    let crlf = 0
    let lf = 0
    let cr = 0

    for (let index = 0; index < text.length; index += 1) {
        const character = text[index]
        if (character === '\r') {
            if (text[index + 1] === '\n') {
                crlf += 1
                index += 1
            } else {
                cr += 1
            }
        } else if (character === '\n') {
            lf += 1
        }
    }

    const kinds = [crlf > 0, lf > 0, cr > 0].filter(Boolean).length
    if (kinds === 0) return 'none'
    if (kinds > 1) return 'mixed'
    if (crlf > 0) return 'crlf'
    if (cr > 0) return 'cr'
    return 'lf'
}

/**
 * countTextLines
 *
 * Chức năng chính: đếm số dòng của đoạn text hiển thị.
 *
 * File rỗng trả 0; text kết thúc bằng newline vẫn tính dòng trống cuối (giống editor).
 */
export function countTextLines(text: string): number {
    if (text.length === 0) return 0
    let lines = 1
    for (let index = 0; index < text.length; index += 1) {
        if (text[index] === '\r') {
            lines += 1
            if (text[index + 1] === '\n') index += 1
        } else if (text[index] === '\n') {
            lines += 1
        }
    }
    return lines
}

/** Tạo kết quả text; nếu decode thất bại trả unsupported-encoding. */
function buildTextContent(
    text: string,
    encoding: WorkspaceTextEncoding,
    bytes: Uint8Array,
    sizeBytes: number,
    version: FileVersion,
    fileName: string
): FileContent {
    return {
        kind: 'text',
        text,
        language: detectFileLanguage(fileName),
        encoding,
        lineEnding: detectLineEnding(text),
        lineCount: countTextLines(text),
        sizeBytes,
        truncated: bytes.length < sizeBytes,
        version
    }
}

/**
 * classifyFileContent
 *
 * Chức năng chính: phân loại đoạn byte đã đọc (tối đa cap) thành text/binary/unsupported.
 *
 * @param bytes Byte đã đọc (có thể là preview).
 * @param sizeBytes Kích thước thật của file từ handle.
 * @param version Phiên bản file từ handle.
 * @param fileName Tên file để suy ra ngôn ngữ.
 */
export function classifyFileContent(
    bytes: Uint8Array,
    sizeBytes: number,
    version: FileVersion,
    fileName: string
): FileContent {
    const truncated = bytes.length < sizeBytes

    // BOM phải được kiểm tra trước heuristic binary vì UTF-16 có nhiều NUL byte hợp lệ.
    if (bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) {
        const payload = bytes.subarray(3)
        if (hasNullByte(payload) || looksBinaryByControlRatio(payload)) {
            return { kind: 'binary', sizeBytes, version }
        }
        const decoded = decodeUtf8(payload, truncated)
        if (!decoded.ok) return { kind: 'unsupported-encoding', sizeBytes, version }
        return buildTextContent(decoded.text, 'utf-8-bom', bytes, sizeBytes, version, fileName)
    }

    if (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xfe) {
        const payload = bytes.subarray(2)
        const decoded = decodeUtf16(payload, 'utf-16le', truncated)
        if (!decoded.ok) return { kind: 'unsupported-encoding', sizeBytes, version }
        return buildTextContent(decoded.text, 'utf-16le', bytes, sizeBytes, version, fileName)
    }

    if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
        const payload = bytes.subarray(2)
        const decoded = decodeUtf16(payload, 'utf-16be', truncated)
        if (!decoded.ok) return { kind: 'unsupported-encoding', sizeBytes, version }
        return buildTextContent(decoded.text, 'utf-16be', bytes, sizeBytes, version, fileName)
    }

    if (hasNullByte(bytes) || looksBinaryByControlRatio(bytes)) {
        return { kind: 'binary', sizeBytes, version }
    }

    const decoded = decodeUtf8(bytes, truncated)
    if (!decoded.ok) return { kind: 'unsupported-encoding', sizeBytes, version }
    return buildTextContent(decoded.text, 'utf-8', bytes, sizeBytes, version, fileName)
}
