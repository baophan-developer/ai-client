/**
 * Chỉ mục (barrel) của các primitive MintCode trong `components/ui`.
 *
 * Nhập mọi primitive từ một chỗ để đường dẫn import ngắn và ổn định, ví dụ:
 *
 * @example
 * ```tsx
 * import { Button, Card, CardHeader, CardTitle, Dialog, Input, TextLabel } from '@/components/ui'
 * ```
 *
 * Quy ước:
 * - Chỉ re-export, không định nghĩa component hay class ở đây.
 * - Export tường minh từng tên (không dùng `export *`) để lộ sớm xung đột tên khi thêm primitive.
 * - Khi thêm primitive mới trong `components/ui`, thêm cả vào file này.
 * - `Label` là thẻ `<label>` của form; `TextLabel` là kiểu chữ label-lg/label-sm của typography.
 */

// ─────────────────────────── Alert dialog ───────────────────────────

export {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
    AlertDialogTrigger
} from './alert-dialog'

// ─────────────────────────── Button ───────────────────────────

export { Button } from './button'
export type { ButtonProps } from './button'

// ─────────────────────────── Card ───────────────────────────

export { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from './card'
export type { CardProps, CardTitleProps } from './card'

// ─────────────────────────── Dialog ───────────────────────────

export {
    Dialog,
    DialogClose,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
    DialogTrigger
} from './dialog'

// ─────────────────────────── Input ───────────────────────────

export { Input } from './input'
export type { InputProps } from './input'

// ─────────────────────────── Label (form) ───────────────────────────

export { Label } from './label'
export type { LabelProps } from './label'

// ─────────────────────────── Sheet ───────────────────────────

export {
    Sheet,
    SheetClose,
    SheetContent,
    SheetDescription,
    SheetHeader,
    SheetTitle,
    SheetTrigger
} from './sheet'
export type { SheetContentProps } from './sheet'

// ─────────────────────────── Typography ───────────────────────────

export { Body, Display, Headline, Mono, TextLabel, Title } from './typography'
