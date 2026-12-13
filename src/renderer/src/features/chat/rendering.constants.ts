/**
 * Giới hạn và câu chữ cho pipeline render nội dung tin nhắn (F7).
 *
 * Mọi giới hạn ở đây CHỈ ảnh hưởng tới cách hiển thị; không bao giờ cắt hay sửa dữ liệu đã lưu.
 * Nội dung gốc luôn là chuỗi Markdown thô trong session, và vượt giới hạn chỉ đổi sang chế độ
 * hiển thị an toàn hơn (văn bản thuần, mã không highlight, công thức dạng nguồn).
 */

/** Giới hạn render dùng chung cho một lần render. */
export interface RenderingLimits {
    /** Trần ký tự để render bằng pipeline Markdown; vượt trần thì hiện văn bản thuần. */
    readonly maxFullRenderChars: number
    /** Trần số block khi render nội dung đang stream; vượt trần thì parse một lần toàn bộ. */
    readonly maxStreamingBlocks: number
    /** Trần ký tự của một khối mã còn được syntax highlight (vượt: mã thuần). */
    readonly maxCodeCharsForHighlight: number
    /** Trần ký tự của một dòng mã còn được syntax highlight (vượt: mã thuần). */
    readonly maxCodeLineChars: number
    /** Trần số ô của một bảng; vượt trần thì bảng được hiện dạng văn bản thuần. */
    readonly maxTableCells: number
    /** Trần độ sâu lồng nhau của cây Markdown; vượt trần thì nhánh con bị làm phẳng. */
    readonly maxNestingDepth: number
    /** Trần số công thức được render (KaTeX) trong một lần render. */
    readonly maxMathNodes: number
    /** Trần ký tự nguồn của một công thức; vượt trần thì hiện nguồn dạng mã. */
    readonly maxMathSourceChars: number
    /** Trần ký tự của một URL được mở ra ngoài. */
    readonly maxUrlChars: number
}

/** Biến thể hiển thị của nội dung tin nhắn (D9). */
export type MessageVariant = 'answer' | 'reasoning'

/** Giới hạn cho câu trả lời của AI. */
export const ANSWER_RENDERING_LIMITS: RenderingLimits = {
    maxFullRenderChars: 100_000,
    maxStreamingBlocks: 300,
    maxCodeCharsForHighlight: 20_000,
    maxCodeLineChars: 2_000,
    maxTableCells: 600,
    maxNestingDepth: 12,
    maxMathNodes: 40,
    maxMathSourceChars: 2_000,
    maxUrlChars: 2_048
}

/**
 * Giới hạn cho phần suy luận (Thinking).
 *
 * Nội dung suy luận thường dài và lặp lại, lại nằm trong vùng cuộn nhỏ, nên dùng trần thấp hơn
 * và không bao giờ syntax highlight (D9).
 */
export const REASONING_RENDERING_LIMITS: RenderingLimits = {
    maxFullRenderChars: 40_000,
    maxStreamingBlocks: 120,
    maxCodeCharsForHighlight: 0,
    maxCodeLineChars: 400,
    maxTableCells: 200,
    maxNestingDepth: 8,
    maxMathNodes: 10,
    maxMathSourceChars: 500,
    maxUrlChars: 2_048
}

/** Thời gian giữ phản hồi "Đã sao chép" (ms); nguồn thật nằm ở shared để F8 dùng lại. */
export { COPY_FEEDBACK_MS } from '@/shared/constants/copy.constants'

/**
 * Node mất bao nhiêu mili-giây được coi là "vượt ngân sách" trong bài test hiệu năng.
 *
 * Chỉ dùng trong test, không ảnh hưởng runtime.
 */
export const RENDER_TIME_BUDGET_MS = 2_000

/** Câu chữ tiếng Việt của vùng render tin nhắn. */
export const RENDERING_MESSAGES = {
    /** Nhãn cho placeholder ảnh (D3: ảnh không bao giờ được tải). */
    imageNotLoaded: 'Hình ảnh không được tải',
    /** Mô tả thay thế khi model có alt text. */
    imageAlt: (alt: string): string => `Mô tả: ${alt}`,
    /** Nhãn khối mã khi chưa xác định ngôn ngữ. */
    plainCode: 'mã',
    /** Nhãn ngôn ngữ + aria-label của khối mã. */
    codeAriaLabel: (language: string): string => `Mã nguồn ${language}`,
    /** Nút sao chép mã. */
    copyCode: 'Sao chép mã',
    /** Nút sao chép mã kèm ngôn ngữ (aria-label). */
    copyCodeAria: (language: string): string => `Sao chép mã ${language}`,
    /** Phản hồi sau khi sao chép thành công. */
    copied: 'Đã sao chép',
    /** Phản hồi khi sao chép thất bại. */
    copyFailed: 'Không sao chép được',
    /** Ghi chú khi công thức vượt giới hạn. */
    mathFallback: 'Công thức quá dài hoặc quá nhiều nên chỉ hiển thị dạng văn bản.',
    /** Nhãn bảng dữ liệu (vùng cuộn được focus bằng bàn phím). */
    tableLabel: 'Bảng dữ liệu',
    /** Nhãn khu vực chú thích (footnote). */
    footnotesLabel: 'Chú thích',
    /** Ghi chú khi tin nhắn quá dài nên bị hiển thị dạng văn bản thuần. */
    plainFallbackNote: (length: number): string =>
        `Tin nhắn dài ${length.toLocaleString('vi-VN')} ký tự nên chỉ hiển thị dạng văn bản thuần để giữ hiệu năng.`,
    /** Ghi chú khi error boundary cục bộ phải dùng văn bản thuần. */
    renderError: 'Không hiển thị được nội dung đã định dạng, đang hiện văn bản gốc.',
    /** Tiêu đề hộp thoại xác nhận mở liên kết. */
    linkDialogTitle: 'Mở liên kết ngoài?',
    /** Mô tả hộp thoại xác nhận. */
    linkDialogDescription:
        'Liên kết sẽ mở bằng trình duyệt mặc định của máy, không mở trong ứng dụng.',
    /** Nhãn văn bản hiển thị của liên kết. */
    linkTextLabel: 'Văn bản liên kết',
    /** Nhãn URL đầy đủ. */
    linkUrlLabel: 'Địa chỉ đầy đủ',
    /** Nhãn tên miền. */
    linkHostLabel: 'Tên miền',
    /** Nút mở liên kết. */
    linkOpen: 'Mở trong trình duyệt',
    /** Nút sao chép liên kết. */
    linkCopy: 'Sao chép liên kết',
    /** Phản hồi khi sao chép liên kết. */
    linkCopied: 'Đã sao chép liên kết',
    /** Nút hủy. */
    linkCancel: 'Hủy',
    /** Cảnh báo liên kết chứa ký tự ẩn. */
    linkHiddenCharacters: 'Liên kết chứa ký tự ẩn có thể đánh lừa cách hiển thị.',
    /** Thông báo khi Main từ chối hoặc không mở được liên kết. */
    linkOpenFailed: 'Không mở được liên kết. Kiểm tra lại địa chỉ rồi thử lại.',
    /** Nhãn cho liên kết nội bộ trong tài liệu (chú thích, mục lục). */
    internalLink: 'Liên kết trong nội dung'
} as const
