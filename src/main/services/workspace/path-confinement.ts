/**
 * Khoanh vùng đường dẫn của workspace (F9) — module độc lập, không import Electron.
 *
 * BẤT BIẾN:
 * - Mọi đường dẫn Renderer gửi là đường dẫn TƯƠNG ĐỐI dùng `/`; không bao giờ nhận đường dẫn tuyệt
 *   đối, ổ đĩa, UNC, `..`, `.`, NUL/ký tự điều khiển, ADS hay tên dành riêng của Windows.
 * - Sau khi giải quyết symlink/junction, đường dẫn thật phải nằm trong root thật; `.git` và
 *   `userData` bị cấm kể cả khi đi qua liên kết.
 * - Kiểm tra giống nhau trên mọi nền tảng để file không mở được trên Windows cũng không thể được
 *   địa chỉ hóa qua đường dẫn dùng chung.
 * - TOCTOU được giảm thiểu ở tầng đọc file (mở → fstat → kiểm tra lại) nhưng không thể loại bỏ
 *   hoàn toàn; ghi rõ giới hạn này trong báo cáo.
 */
import path from 'node:path'
import {
    WORKSPACE_LIMITS,
    GIT_DIRECTORY_NAME,
    MAX_DISPLAY_NAME_LENGTH,
    MAX_DISPLAY_PATH_LENGTH,
    MAX_BRANCH_NAME_LENGTH
} from './workspace.constants'
import type { AppErrorCode, Result } from '../../../renderer/src/shared/types/result'
import { fail, ok } from '../../../renderer/src/shared/utils/result'
import { WORKSPACE_ERROR_MESSAGES } from '../../../renderer/src/shared/constants/workspace.constants'
import type { WorkspaceFs } from './workspace.fs'

/** Ba ký tự/chuỗi cấm tuyệt đối trong đường dẫn tương đối (cả trên POSIX để đồng nhất). */
// eslint-disable-next-line no-control-regex -- ký tự điều khiển là thứ phải chặn trong tên
const FORBIDDEN_SEGMENT_CHARACTERS = /[\\/:*?"<>|\u0000-\u001f\u007f-\u009f]/

/** Ký tự bidi/zero-width bị loại khỏi tên hiển thị (không bị decode hay dùng để mở file). */
const DISPLAY_INVISIBLE_CHARACTERS = /[\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff]/g

/** Tên thiết bị dành riêng của Windows (kể cả khi có phần mở rộng). */
const WINDOWS_RESERVED_NAME = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i

/** Lỗi hệ thống được chuẩn hóa thành mã ổn định. */
export function workspaceCodeFromFsError(error: unknown): AppErrorCode {
    const code = (error as { code?: unknown } | null)?.code
    if (code === 'ENOENT' || code === 'ENOTDIR') return 'PATH_NOT_FOUND'
    if (code === 'EACCES' || code === 'EPERM') return 'PERMISSION_DENIED'
    if (code === 'ELOOP' || code === 'ENAMETOOLONG') return 'PATH_INVALID'
    return 'PATH_NOT_FOUND'
}

/** Tạo `Result` lỗi với câu chữ an toàn theo mã (không bao giờ ghép đường dẫn/lỗi thô). */
export function workspaceFailure<T>(code: AppErrorCode): Result<T> {
    return fail<T>(
        code,
        WORKSPACE_ERROR_MESSAGES[code as keyof typeof WORKSPACE_ERROR_MESSAGES] ??
            WORKSPACE_ERROR_MESSAGES.UNKNOWN
    )
}

/**
 * isPathEqualOrInside
 *
 * Chức năng chính: so sánh containment có tính đến dấu phân cách và (trên Windows/macOS) hoa
 * thường. `parent === child` được coi là bên trong.
 *
 * @param parent Thư mục cha (đã resolve).
 * @param child Đường dẫn cần kiểm tra.
 * @param platform Nền tảng để quyết định so sánh hoa thường.
 */
export function isPathEqualOrInside(
    parent: string,
    child: string,
    platform: NodeJS.Platform = process.platform
): boolean {
    const caseInsensitive = platform !== 'linux'
    const normalize = (value: string): string => {
        const normalized = path.normalize(value).replace(/[\\/]+$/, '')
        const trimmed = normalized.length === 0 ? path.parse(value).root : normalized
        return caseInsensitive ? trimmed.toLowerCase() : trimmed
    }

    const normalizedParent = normalize(parent)
    const normalizedChild = normalize(child)
    if (normalizedParent === normalizedChild) return true

    const relative = path.relative(normalizedParent, normalizedChild)
    return (
        relative.length > 0 &&
        relative !== '..' &&
        !relative.startsWith(`..${path.sep}`) &&
        !path.isAbsolute(relative)
    )
}

/** Chuẩn hóa chuỗi để so sánh theo nền tảng. */
function comparablePath(value: string, platform: NodeJS.Platform): string {
    const normalized = path.normalize(value).replace(/[\\/]+$/, '')
    return platform === 'linux' ? normalized : normalized.toLowerCase()
}

/**
 * Tên có phải tên thiết bị dành riêng của Windows không.
 *
 * @param segment Một đoạn tên (không chứa dấu phân cách).
 */
export function isWindowsReservedSegment(segment: string): boolean {
    const base = segment.split('.')[0]?.trimEnd() ?? ''
    return WINDOWS_RESERVED_NAME.test(base)
}

/**
 * Kiểm tra một tên entry có thể gửi ngược lại làm đường dẫn hay không.
 *
 * Tên không được chứa dấu phân cách/ký tự Windows cấm, tên dành riêng, dấu chấm/khoảng trắng
 * cuối, hoặc ký tự điều khiển. Nếu không, Renderer vẫn thấy tên đã làm sạch nhưng entry bị đánh
 * dấu `accessible: false`.
 */
export function isAddressableEntryName(name: string): boolean {
    if (typeof name !== 'string') return false
    if (name.length === 0 || name.length > WORKSPACE_LIMITS.maxSegmentLength) return false
    if (name === '.' || name === '..') return false
    if (FORBIDDEN_SEGMENT_CHARACTERS.test(name)) return false
    if (/[. ]$/.test(name)) return false
    if (isWindowsReservedSegment(name)) return false
    return true
}

/**
 * validateRelativePath
 *
 * Chức năng chính: kiểm tra đường dẫn tương đối trước khi chạm đĩa.
 *
 * Không decode phần trăm; `%2e%2e` là tên thật (và sẽ không tồn tại nếu không có file tên đó).
 *
 * @param relativePath Đường dẫn tương đối dùng `/`; chuỗi rỗng là gốc workspace.
 * @returns Các đoạn tên nếu hợp lệ, hoặc lỗi `PATH_INVALID`.
 */
export function validateRelativePath(relativePath: unknown): Result<{ segments: string[] }> {
    if (typeof relativePath !== 'string') return workspaceFailure('PATH_INVALID')
    if (relativePath.length > WORKSPACE_LIMITS.maxPathLength) {
        return workspaceFailure('PATH_INVALID')
    }
    if (relativePath === '') return ok({ segments: [] })
    if (relativePath.includes('\\') || relativePath.startsWith('/')) {
        return workspaceFailure('PATH_INVALID')
    }
    if (relativePath.endsWith('/')) return workspaceFailure('PATH_INVALID')

    const segments = relativePath.split('/')
    if (segments.length > WORKSPACE_LIMITS.maxPathDepth) return workspaceFailure('PATH_INVALID')

    for (const segment of segments) {
        if (segment.length === 0 || segment === '.' || segment === '..') {
            return workspaceFailure('PATH_INVALID')
        }
        if (segment.length > WORKSPACE_LIMITS.maxSegmentLength) {
            return workspaceFailure('PATH_INVALID')
        }
        if (FORBIDDEN_SEGMENT_CHARACTERS.test(segment)) return workspaceFailure('PATH_INVALID')
        if (/[. ]$/.test(segment)) return workspaceFailure('PATH_INVALID')
        if (isWindowsReservedSegment(segment)) return workspaceFailure('PATH_INVALID')
        // `C:` ở đầu đoạn đã bị chặn bởi dấu `:`; kiểm tra thêm cho chắc chắn.
        if (segment.length >= 2 && /^[a-zA-Z]:/.test(segment)) {
            return workspaceFailure('PATH_INVALID')
        }
    }

    return ok({ segments })
}

/** Có đoạn nào là `.git` (không phân biệt hoa thường) không. */
export function hasGitSegment(segments: readonly string[]): boolean {
    return segments.some((segment) => segment.toLowerCase() === GIT_DIRECTORY_NAME)
}

/** Kết quả resolve đường dẫn tương đối. */
export interface ResolvedWorkspacePath {
    /** Đường dẫn ghép trong root (có thể còn symlink ở thành phần cuối). */
    absolutePath: string
    /** Đường dẫn thật sau realpath (đã được xác nhận nằm trong root). */
    realPath: string
    /** Root thật/canonical dùng để so sánh containment. */
    rootReal: string
    /** Đường dẫn tương đối chuẩn hóa dùng `/` (rỗng là gốc). */
    relativePath: string
    /** Các đoạn tên của đường dẫn tương đối. */
    segments: string[]
}

/** Tùy chọn resolve trong workspace. */
export interface ResolveInWorkspaceOptions {
    /** Root thật (canonical) của workspace. */
    root: string
    /** Đường dẫn tương đối Renderer gửi. */
    relativePath: unknown
    /** Cổng fs (inject để test TOCTOU). */
    fs: WorkspaceFs
    /** Các cây đường dẫn bị cấm (userData...), đã canonical hóa. */
    deniedRoots?: readonly string[]
    /** Nền tảng để so sánh hoa thường. */
    platform?: NodeJS.Platform
}

/**
 * resolveInWorkspace
 *
 * Chức năng chính: kiểm tra đường dẫn tương đối, giải quyết liên kết và xác nhận đích thật vẫn
 * nằm trong workspace, không thuộc `.git`/userData.
 *
 * @returns Đường dẫn thật hoặc lỗi ổn định (`PATH_INVALID`, `PATH_DENIED`, `PATH_NOT_FOUND`,
 *   `PATH_OUTSIDE_WORKSPACE`, `PERMISSION_DENIED`).
 */
export async function resolveInWorkspace(
    options: ResolveInWorkspaceOptions
): Promise<Result<ResolvedWorkspacePath>> {
    const { root, relativePath, fs, deniedRoots = [], platform = process.platform } = options

    const validation = validateRelativePath(relativePath)
    if (!validation.ok) return validation
    const { segments } = validation.data
    const normalizedRelative = segments.join('/')

    if (hasGitSegment(segments)) return workspaceFailure('PATH_DENIED')

    let canonicalRoot: string
    try {
        canonicalRoot = await fs.realpath(root)
    } catch {
        return workspaceFailure('WORKSPACE_INVALID')
    }

    const target = segments.length === 0 ? canonicalRoot : path.join(canonicalRoot, ...segments)

    let realTarget: string
    try {
        realTarget = await fs.realpath(target)
    } catch (error: unknown) {
        return workspaceFailure(workspaceCodeFromFsError(error))
    }

    if (!isPathEqualOrInside(canonicalRoot, realTarget, platform)) {
        return workspaceFailure('PATH_OUTSIDE_WORKSPACE')
    }

    for (const deniedRoot of deniedRoots) {
        if (isPathEqualOrInside(deniedRoot, realTarget, platform)) {
            return workspaceFailure('PATH_DENIED')
        }
    }

    // Kiểm tra lại `.git` trên đường dẫn thật: liên kết có thể trỏ vào `.git` dù tên entry khác.
    const relativeReal = path.relative(canonicalRoot, realTarget)
    if (relativeReal.length > 0) {
        const realSegments = relativeReal.split(path.sep)
        if (hasGitSegment(realSegments)) return workspaceFailure('PATH_DENIED')
    }

    return ok({
        absolutePath: target,
        realPath: realTarget,
        rootReal: canonicalRoot,
        relativePath: normalizedRelative,
        segments
    })
}

/**
 * canonicalizeWithExistingAncestor
 *
 * Chức năng chính: lấy đường dẫn thật của phần tồn tại gần nhất rồi ghép lại phần chưa tồn tại.
 *
 * Dùng cho userData/home/systemDir có thể chưa tồn tại; tránh lệch short name 8.3 trên Windows.
 */
export async function canonicalizeWithExistingAncestor(
    fs: WorkspaceFs,
    candidate: string
): Promise<string> {
    const absolute = path.resolve(candidate)
    const suffix: string[] = []
    let current = absolute

    for (;;) {
        try {
            const real = await fs.realpath(current)
            return suffix.length > 0 ? path.join(real, ...suffix.reverse()) : real
        } catch {
            const parent = path.dirname(current)
            if (parent === current) return absolute
            suffix.push(path.basename(current))
            current = parent
        }
    }
}

/** Kết quả kiểm tra root workspace. */
export interface ValidatedWorkspaceRoot {
    /** Đường dẫn thật (canonical) của root. */
    canonicalRoot: string
}

/** Tùy chọn kiểm tra root theo D1. */
export interface ValidateWorkspaceRootOptions {
    candidatePath: unknown
    fs: WorkspaceFs
    platform?: NodeJS.Platform
    /** Thư mục home của người dùng (đã resolve). */
    homeDir: string
    /** Thư mục userData của app (đã resolve/canonical nếu có). */
    userDataDir: string
    /** Danh sách thư mục hệ thống bị từ chối (theo nền tảng). */
    systemDirs?: readonly string[]
}

/** Kiểm tra một chuỗi là đường dẫn UNC/network. */
export function isUncPath(candidate: string): boolean {
    return candidate.startsWith('\\\\') || candidate.startsWith('//')
}

/** Các đoạn của đường dẫn có chứa `.git` (không phân biệt hoa thường) không. */
function pathContainsGitSegment(candidate: string): boolean {
    return candidate
        .split(/[\\/]+/)
        .filter(Boolean)
        .some((segment) => segment.toLowerCase() === GIT_DIRECTORY_NAME)
}

/**
 * validateWorkspaceRoot
 *
 * Chức năng chính: áp dụng D1 cho thư mục được chọn/khôi phục: phải là thư mục thật, không phải
 * filesystem root, home, UNC, userData (hoặc tổ tiên/con của nó), thư mục hệ thống hay `.git`.
 *
 * @returns Root canonical hoặc `WORKSPACE_INVALID`.
 */
export async function validateWorkspaceRoot(
    options: ValidateWorkspaceRootOptions
): Promise<Result<ValidatedWorkspaceRoot>> {
    const {
        candidatePath,
        fs,
        platform = process.platform,
        homeDir,
        userDataDir,
        systemDirs = []
    } = options

    if (typeof candidatePath !== 'string') return workspaceFailure('WORKSPACE_INVALID')
    if (candidatePath.length === 0 || candidatePath.length > 4_096) {
        return workspaceFailure('WORKSPACE_INVALID')
    }
    // eslint-disable-next-line no-control-regex -- đường dẫn chứa ký tự điều khiển bị từ chối
    if (/[\u0000-\u001f\u007f]/.test(candidatePath)) return workspaceFailure('WORKSPACE_INVALID')
    if (isUncPath(candidatePath)) return workspaceFailure('WORKSPACE_INVALID')

    let canonicalRoot: string
    try {
        canonicalRoot = await fs.realpath(candidatePath)
    } catch {
        return workspaceFailure('WORKSPACE_INVALID')
    }

    let info
    try {
        info = await fs.stat(canonicalRoot)
    } catch {
        return workspaceFailure('WORKSPACE_INVALID')
    }
    if (!info.isDirectory) return workspaceFailure('WORKSPACE_INVALID')

    const canonicalHome = await canonicalizeWithExistingAncestor(fs, homeDir)
    const canonicalUserData = await canonicalizeWithExistingAncestor(fs, userDataDir)
    const canonicalSystemDirs = await Promise.all(
        systemDirs.map((dir) => canonicalizeWithExistingAncestor(fs, dir))
    )

    const filesystemRoot = path.parse(canonicalRoot).root
    if (comparablePath(filesystemRoot, platform) === comparablePath(canonicalRoot, platform)) {
        return workspaceFailure('WORKSPACE_INVALID')
    }

    if (comparablePath(canonicalRoot, platform) === comparablePath(canonicalHome, platform)) {
        return workspaceFailure('WORKSPACE_INVALID')
    }

    if (isPathEqualOrInside(canonicalUserData, canonicalRoot, platform)) {
        return workspaceFailure('WORKSPACE_INVALID')
    }
    if (isPathEqualOrInside(canonicalRoot, canonicalUserData, platform)) {
        return workspaceFailure('WORKSPACE_INVALID')
    }

    for (const systemDir of canonicalSystemDirs) {
        if (isPathEqualOrInside(systemDir, canonicalRoot, platform)) {
            return workspaceFailure('WORKSPACE_INVALID')
        }
    }

    if (pathContainsGitSegment(canonicalRoot)) return workspaceFailure('WORKSPACE_INVALID')

    return ok({ canonicalRoot })
}

/**
 * Làm sạch tên hiển thị (bỏ ký tự điều khiển/bidi/zero-width, cắt độ dài).
 *
 * Không dùng để tạo đường dẫn; nếu kết quả khác tên gốc thì entry phải bị đánh dấu không thể mở.
 */
export function sanitizeDisplayName(
    value: string,
    maxLength: number = MAX_DISPLAY_NAME_LENGTH
): string {
    const cleaned = value
        // eslint-disable-next-line no-control-regex -- ký tự điều khiển bị loại khỏi tên hiển thị
        .replace(/[\u0000-\u001f\u007f-\u009f]/g, '')
        .replace(DISPLAY_INVISIBLE_CHARACTERS, '')
        .trim()
    return cleaned.slice(0, maxLength)
}

/**
 * Tạo nhãn đường dẫn chỉ để hiển thị.
 *
 * - Home (và thư mục con) được rút gọn thành `~`.
 * - Ngoài home chỉ hiện hai đoạn cuối với tiền tố `…/` để không đưa đường dẫn tuyệt đối/ổ đĩa vào
 *   DOM; Main vẫn giữ đường dẫn thật.
 */
export function createDisplayPath(
    canonicalPath: string,
    homeDir: string,
    platform: NodeJS.Platform = process.platform
): string {
    const toSlashes = (value: string): string => value.replace(/\\/g, '/').replace(/\/+$/, '')
    const normalizedPath = toSlashes(canonicalPath)
    const normalizedHome = toSlashes(homeDir)

    let label: string
    if (comparablePath(canonicalPath, platform) === comparablePath(homeDir, platform)) {
        label = '~'
    } else if (isPathEqualOrInside(homeDir, canonicalPath, platform)) {
        const relative = path.relative(homeDir, canonicalPath).replace(/\\/g, '/')
        label = relative.length > 0 ? `~/${relative}` : '~'
    } else {
        const parts = normalizedPath.split('/').filter(Boolean)
        label = `…/${parts.slice(-2).join('/')}`
        void normalizedHome
    }

    return sanitizeDisplayName(label, MAX_DISPLAY_PATH_LENGTH) || '…'
}

/** Làm sạch tên branch trước khi trả Renderer: bỏ điều khiển/bidi/zero-width, cắt độ dài. */
export function sanitizeBranchName(value: string): string {
    return sanitizeDisplayName(value, MAX_BRANCH_NAME_LENGTH).trim()
}
