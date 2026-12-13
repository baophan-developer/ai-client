import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'

/**
 * cn
 *
 * Chức năng chính: ghép các class Tailwind lại và loại bỏ xung đột giữa chúng.
 *
 * - `clsx` xử lý điều kiện / object / mảng.
 * - `tailwind-merge` giữ class cuối cùng khi hai class cùng nhóm (ví dụ `bg-primary` và
 *   `bg-surface-container-low`): nhờ vậy `className` do nơi gọi truyền vào luôn thắng,
 *   nên trong mọi styled part phải đặt `className` ở vị trí cuối cùng.
 *
 * @param inputs Danh sách class (chuỗi, object điều kiện, mảng, `undefined`).
 * @returns Chuỗi class đã được hợp nhất.
 *
 * @example
 * ```ts
 * cn('px-3 py-2', isActive && 'bg-accent', className)
 * ```
 */
export function cn(...inputs: ClassValue[]): string {
    return twMerge(clsx(inputs))
}
