/**
 * Câu chữ và giới hạn hiển thị của workspace/explorer (F9).
 *
 * Mọi copy tiếng Việt của feature nằm ở đây để dễ rà soát/dịch; lỗi theo mã dùng
 * `workspaceErrorMessage` ở shared constants.
 */
export const WORKSPACE_MESSAGES = {
    noWorkspaceTitle: 'Chưa có thư mục làm việc',
    noWorkspaceDescription: 'Chọn một thư mục để xem cấu trúc tệp và mở tệp ở chế độ chỉ đọc.',
    selectFolder: 'Chọn thư mục làm việc',
    openAnother: 'Mở thư mục khác…',
    recentTitle: 'Thư mục gần đây',
    recentEmpty: 'Chưa có thư mục gần đây.',
    recentUnavailable: 'Không còn khả dụng',
    removeRecent: (name: string): string => `Xóa ${name} khỏi danh sách gần đây`,
    refresh: 'Làm mới',
    closeWorkspace: 'Đóng thư mục làm việc',
    showHidden: 'Hiện tệp ẩn và bị bỏ qua',
    workspaceMenu: 'Tùy chọn thư mục làm việc',
    explorerTitle: 'Cấu trúc thư mục',
    treeAriaLabel: 'Cây tệp',
    loading: 'Đang tải…',
    emptyDirectory: 'Thư mục trống',
    truncated: 'Danh sách bị cắt bớt',
    loadErrorTitle: 'Không tải được thư mục.',
    retry: 'Thử lại',
    inaccessibleLink: 'Liên kết ra ngoài thư mục làm việc',
    inaccessibleEntry: 'Không thể truy cập mục này',
    ignoredEntry: 'Đã bị bỏ qua',
    expandFolder: (name: string): string => `Mở rộng ${name}`,
    collapseFolder: (name: string): string => `Thu gọn ${name}`,
    fileLoadErrorTitle: 'Không tải được tệp.',
    loadingFile: 'Đang tải tệp…',
    binaryTitle: 'Tệp nhị phân',
    binaryDescription: 'Nội dung tệp nhị phân không được hiển thị.',
    unsupportedEncodingTitle: 'Không hỗ trợ mã hóa',
    unsupportedEncodingDescription:
        'Tệp không phải UTF-8 hoặc UTF-16 có BOM hợp lệ nên không được giải mã.',
    partialBanner: 'Tệp lớn — đang hiển thị một phần',
    changedBanner: 'Tệp đã thay đổi trên đĩa',
    deletedBanner: 'Tệp đã bị xóa',
    reload: 'Tải lại',
    copyContent: 'Sao chép nội dung',
    copied: 'Đã sao chép',
    copyFailed: 'Không sao chép được',
    longLine: 'dòng quá dài',
    lineCount: (count: number): string => `${count} dòng`,
    lineCountPartial: (count: number): string => `${count} dòng (một phần)`,
    binaryStatus: 'Nhị phân',
    unsupportedStatus: 'Không hỗ trợ',
    plainTextLanguage: 'Plain text',
    fileCount: (count: number, complete: boolean): string =>
        complete ? `${count} tệp` : `${count}+ tệp`,
    branchLabel: (name: string, detached: boolean): string =>
        detached ? `Tách nhánh ${name}` : `Nhánh ${name}`,
    noFileOpen: 'Chưa mở tệp nào',
    tabsAriaLabel: 'Các tệp đang mở',
    closeTab: (name: string): string => `Đóng ${name}`,
    codePanelTitle: 'Nội dung tệp',
    hideCodePanel: 'Ẩn panel mã',
    showCodePanel: 'Hiện panel mã',
    collapseLeft: 'Ẩn thanh bên',
    showLeft: 'Hiện thanh bên',
    resizeLeft: 'Điều chỉnh độ rộng thanh bên',
    resizeExplorer: 'Điều chỉnh độ rộng cây thư mục',
    resizeRight: 'Điều chỉnh độ rộng panel mã',
    viewerAriaLabel: 'Nội dung tệp, chỉ đọc',
    statusAriaLabel: 'Thanh trạng thái thư mục làm việc',
    closeMenu: 'Đóng menu',
    workspaceNameFallback: 'Workspace'
} as const

/** Giới hạn hiển thị cây/tệp (không phải giới hạn bảo mật — Main vẫn kiểm tra độc lập). */
export const WORKSPACE_VIEW = {
    treeRowHeight: 28,
    treeVirtualizeAfterRows: 200,
    treeOverscanRows: 8,
    viewerRowHeight: 20,
    viewerOverscanRows: 8,
    maxHighlightChars: 200_000,
    maxHighlightLineChars: 500,
    maxHighlightLines: 5_000,
    maxDisplayedLineChars: 2_000,
    focusRefreshDebounceMs: 400
} as const
