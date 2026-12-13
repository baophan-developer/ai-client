import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'

/**
 * Tạo thư mục tạm riêng cho một test (không bao giờ dùng `userData` thật).
 *
 * @param prefix Tiền tố tên thư mục để dễ nhận ra khi debug.
 * @returns Đường dẫn tuyệt đối của thư mục tạm.
 */
export async function createTempDir(prefix = 'dsh-f4-'): Promise<string> {
    return mkdtemp(path.join(tmpdir(), prefix))
}

/**
 * Xóa thư mục tạm và toàn bộ nội dung.
 *
 * @param dirPath Đường dẫn thư mục tạm.
 */
export async function removeTempDir(dirPath: string): Promise<void> {
    await rm(dirPath, { recursive: true, force: true })
}
