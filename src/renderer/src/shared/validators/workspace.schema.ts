import { z } from 'zod'
import { WORKSPACE_LIMITS } from '../constants/workspace.constants'
import type { FileContent } from '../types/workspace'

/** Token workspace là UUID do Main sinh. */
export const workspaceTokenSchema = z.string().uuid()

/** Id workspace gần đây là UUID. */
export const workspaceIdSchema = z.string().uuid()

/** Thông tin workspace an toàn để gửi Renderer. */
export const workspaceInfoSchema = z.strictObject({
    id: workspaceIdSchema,
    token: workspaceTokenSchema,
    name: z.string().min(1).max(200),
    displayPath: z.string().max(500)
})

/** Một workspace gần đây. */
export const recentWorkspaceSchema = z.strictObject({
    id: workspaceIdSchema,
    name: z.string().min(1).max(200),
    displayPath: z.string().max(500),
    lastOpenedAt: z.string().max(64),
    available: z.boolean()
})

/** Một entry của thư mục. */
export const dirEntrySchema = z.strictObject({
    name: z.string().max(500),
    kind: z.enum(['file', 'directory', 'link-file', 'link-directory', 'other']),
    accessible: z.boolean(),
    ignored: z.boolean()
})

/** Phiên bản file. */
export const fileVersionSchema = z.strictObject({
    mtimeMs: z.number().nonnegative(),
    size: z.number().int().nonnegative()
})

/** Nội dung file đã phân loại. */
export const fileContentSchema = z.discriminatedUnion('kind', [
    z.strictObject({
        kind: z.literal('text'),
        text: z.string(),
        language: z.string().max(64),
        encoding: z.enum(['utf-8', 'utf-8-bom', 'utf-16le', 'utf-16be']),
        lineEnding: z.enum(['lf', 'crlf', 'cr', 'mixed', 'none']),
        lineCount: z.number().int().nonnegative(),
        sizeBytes: z.number().int().nonnegative(),
        truncated: z.boolean(),
        version: fileVersionSchema
    }),
    z.strictObject({
        kind: z.literal('binary'),
        sizeBytes: z.number().int().nonnegative(),
        version: fileVersionSchema
    }),
    z.strictObject({
        kind: z.literal('unsupported-encoding'),
        sizeBytes: z.number().int().nonnegative(),
        version: fileVersionSchema
    })
])

/** Payload cơ bản: token + đường dẫn tương đối. */
const workspacePathBase = {
    token: workspaceTokenSchema,
    path: z.string().max(WORKSPACE_LIMITS.maxPathLength)
}

/** Request liệt kê thư mục (strict). */
export const listDirectoryRequestSchema = z.strictObject({
    ...workspacePathBase,
    showHidden: z.boolean()
})

/** Request đọc file (strict). */
export const readFileRequestSchema = z.strictObject(workspacePathBase)

/** Request kiểm tra file đang mở (strict, bounded). */
export const checkFilesRequestSchema = z.strictObject({
    token: workspaceTokenSchema,
    files: z
        .array(
            z.strictObject({
                path: z.string().max(WORKSPACE_LIMITS.maxPathLength),
                version: fileVersionSchema
            })
        )
        .max(WORKSPACE_LIMITS.maxCheckFiles)
})

/** Request lấy trạng thái (strict). */
export const getStatusRequestSchema = z.strictObject({ token: workspaceTokenSchema })

/** Request theo id workspace (strict). */
export const workspaceIdRequestSchema = z.strictObject({ id: workspaceIdSchema })

/** Sự kiện thay đổi workspace Main → Renderer. */
export const workspaceChangedEventSchema = z.strictObject({
    workspace: workspaceInfoSchema.nullable()
})

/** Kiểu dữ liệu nội dung file dùng cho response đọc file. */
export type FileContentPayload = FileContent
