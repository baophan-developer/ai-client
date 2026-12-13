import { clsx, type ClassValue } from 'clsx'
import { extendTailwindMerge } from 'tailwind-merge'

/**
 * Thang chữ của MintCode, khớp đúng các token `--text-*` trong `app/globals.css`.
 * Giữ danh sách này đồng bộ khi thêm token typography mới.
 */
const MINTCODE_FONT_SIZES = [
    'display-lg',
    'display-lg-mobile',
    'headline-lg',
    'headline-md',
    'title-md',
    'body-lg',
    'body-md',
    'label-lg',
    'label-sm',
    'mono-md',
    'mono-sm'
]

/**
 * `tailwind-merge` mặc định chỉ biết thang chữ của Tailwind, nên với MintCode nó xếp nhầm
 * `text-label-lg` (một cỡ chữ) vào nhóm **màu chữ**. Khi một chuỗi class có cả cỡ chữ lẫn màu
 * chữ, nó coi hai class là xung đột và xóa class đứng trước — ví dụ nút `primary` mất
 * `text-on-primary`, chữ kế thừa `on-background` nên gần như trùng màu nền (#0b1c30 trên
 * #00152a) và gần như không đọc được.
 *
 * Khai báo thang chữ MintCode ở đây để cỡ chữ và màu chữ được merge độc lập. Sửa một lần ở
 * `cn()` áp dụng cho mọi component, thay vì vá riêng từng variant.
 */
const twMerge = extendTailwindMerge({
    extend: {
        classGroups: {
            'font-size': [{ text: MINTCODE_FONT_SIZES }]
        }
    }
})

/**
 * cn
 *
 * Chức năng chính: ghép các class Tailwind lại và loại bỏ xung đột giữa chúng.
 *
 * - `clsx` xử lý điều kiện / object / mảng.
 * - `tailwind-merge` giữ class cuối cùng khi hai class cùng nhóm (ví dụ `bg-primary` và
 *   `bg-surface-container-low`): nhờ vậy `className` do nơi gọi truyền vào luôn thắng,
 *   nên trong mọi styled part phải đặt `className` ở vị trí cuối cùng.
 * - Đã mở rộng `tailwind-merge` với thang chữ của MintCode, để `text-<cỡ chữ>` và
 *   `text-<màu chữ>` không bị coi là xung đột (xem `MINTCODE_FONT_SIZES` ở trên).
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
