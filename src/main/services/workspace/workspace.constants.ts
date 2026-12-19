/**
 * Hằng số riêng của Main cho workspace/explorer (F9).
 *
 * Không chứa đường dẫn tuyệt đối hay dữ liệu người dùng; giới hạn kích thước dùng chung nằm ở
 * `shared/constants/workspace.constants.ts`.
 */
import { WORKSPACE_LIMITS } from '../../../renderer/src/shared/constants/workspace.constants'

/** Giới hạn dùng chung (re-export cho tiện trong Main). */
export { WORKSPACE_LIMITS }

/** Tên file/thư mục mặc định bị bỏ qua (so khớp không phân biệt hoa thường). */
export const WORKSPACE_IGNORED_NAMES: readonly string[] = [
    'node_modules',
    'dist',
    'build',
    'out',
    'coverage',
    '.next',
    '.nuxt',
    '__pycache__',
    '.venv',
    'venv',
    'target',
    '.gradle',
    '.idea',
    '.vscode',
    '.ds_store',
    'thumbs.db'
]

/** Tên `.git` bị cấm tuyệt đối (không bao giờ liệt kê hoặc đọc nội dung). */
export const GIT_DIRECTORY_NAME = '.git'

/** Trần byte của `.git/HEAD` được đọc. */
export const MAX_HEAD_BYTES = 256

/** Trần độ dài tên branch hiển thị. */
export const MAX_BRANCH_NAME_LENGTH = 120

/** Trần ký tự của một tên hiển thị. */
export const MAX_DISPLAY_NAME_LENGTH = 200

/** Trần ký tự của displayPath. */
export const MAX_DISPLAY_PATH_LENGTH = 140

/** Trần số lần đọc file đồng thời trong Main. */
export const MAX_CONCURRENT_FILE_READS = 4

/** Trần kích thước file `workspaces.json` được đọc. */
export const MAX_WORKSPACES_FILE_BYTES = 128 * 1024

/** Phiên bản schema của file `workspaces.json`. */
export const WORKSPACES_SCHEMA_VERSION = 1

/** Khóa tương đối của file workspace gần đây trong thư mục dữ liệu. */
export const WORKSPACES_FILE_KEY = 'workspaces.json'

/** Thư mục cách ly file hỏng của workspace gần đây. */
export const WORKSPACES_QUARANTINE_DIR_KEY = 'quarantine'

/** Tiêu đề hộp thoại chọn thư mục native. */
export const WORKSPACE_DIALOG_TITLE = 'Chọn thư mục làm việc'
