/**
 * Toàn bộ câu chữ của feature Settings, giữ ở một chỗ để nhất quán và dễ dịch.
 * Theo `design-system/SKILL.md` §9: copy tiếng Việt, nhãn hành động là cụm động từ cụ thể.
 *
 * Riêng nhãn ngắn của `CredentialStatusBadge` nằm trong chính component dùng chung đó
 * (`components/common/CredentialStatusBadge.tsx`) vì nó là UI dùng lại ngoài feature Settings.
 */
export const SETTINGS_MESSAGES = {
    /** Tiêu đề trang Cài đặt. */
    pageTitle: 'Cài đặt hệ thống & Quản lý API Key',
    /** Mô tả ngắn dưới tiêu đề trang. */
    pageDescription: 'Quản lý khóa kết nối NVIDIA API và tùy chỉnh giao diện làm việc.',

    // ─────────────────────────── Khu vực API Key ───────────────────────────
    /** Tiêu đề section quản lý API Key. */
    apiKeysSectionTitle: 'Quản lý API Keys',
    /** Nhãn nút mở hộp thoại thêm key. */
    addKeyAction: 'Thêm Key mới',
    /** Nhãn nút mở hộp thoại thay key đã lưu. */
    replaceKeyAction: 'Thay Key',
    /** Nhãn nút xóa key. */
    clearAction: 'Xóa Key',
    /** Tên provider hiển thị trên thẻ key (chỉ một provider theo plan). */
    providerName: 'NVIDIA',
    /** Tên model hiển thị cạnh provider trên thẻ key. */
    providerModel: 'Nemotron 3 Ultra',
    /** Mặt nạ CHUNG cho mọi key; không suy ra từ key, độ dài hay ký tự đầu/cuối. */
    keyMask: '••••••••••••••••••••',
    /** Nhãn thời điểm cập nhật key. */
    updatedAtLabel: 'Cập nhật',
    /** Dòng mô tả khi đã cấu hình. */
    describedConfigured: 'API Key đang được lưu dạng mã hóa trên máy này.',
    /** Dòng mô tả khi chưa cấu hình. */
    describedNotConfigured: 'Chưa có API Key. Thêm key để bắt đầu trò chuyện với NVIDIA API.',
    /** Dòng mô tả khi thiếu kho mã hóa an toàn. */
    describedSecureStorageUnavailable:
        'Hệ điều hành không cung cấp kho lưu trữ mã hóa an toàn nên ứng dụng từ chối lưu key thay vì ghi văn bản thuần.',
    /** Dòng mô tả khi chưa đọc xong trạng thái. */
    describedLoading: 'Đang kiểm tra trạng thái API Key đã lưu…',
    /** Thông báo khi trạng thái key đang tải mà chưa có dữ liệu. */
    updatedAtUnavailable: 'Chưa có thông tin cập nhật',

    // ─────────────────────────── Kiểm tra kết nối ───────────────────────────
    /** Nhãn nút kiểm tra key + kết nối + model. */
    checkConnectionAction: 'Kiểm tra',
    /** Nhãn nút trong lúc đang kiểm tra (không dùng spinner để đúng quy ước chuyển động). */
    checkConnectionRunning: 'Đang kiểm tra…',
    /** Gợi ý về chi phí của lần kiểm tra, hiển thị cạnh nút. */
    checkConnectionHint:
        'Gửi một yêu cầu tối giản (tắt suy luận, vài token) để xác nhận key, kết nối và model đều dùng được.',
    /** Toast khi kiểm tra thành công; `latency` là chuỗi thời gian đã định dạng. */
    checkConnectionSuccess: (latency: string) => `Kết nối NVIDIA API thành công (${latency}).`,
    /** Dòng kết quả thành công hiển thị ngay trong thẻ key. */
    checkConnectionSuccessInline: (latency: string) => `Đã kết nối · ${latency}`,
    /** Thông báo dự phòng khi lời gọi kiểm tra ném lỗi ngoài dự kiến. */
    checkConnectionFailed: 'Không kiểm tra được kết nối. Vui lòng thử lại.',

    // ─────────────────────────── Generation settings ───────────────────────────
    /** Tiêu đề section thiết lập sinh nội dung. */
    generationSectionTitle: 'Cấu hình Generation',
    /** Tiêu đề card thiết lập sinh nội dung. */
    generationCardTitle: 'Tham số sinh câu trả lời',
    /** Mô tả card thiết lập sinh nội dung. */
    generationCardDescription:
        'Áp dụng cho mọi yêu cầu chat. Main luôn kiểm tra lại các giá trị này trước khi gọi NVIDIA API.',
    /** Nhãn nhóm chọn mức suy luận. */
    thinkingModeLabel: 'Chế độ suy luận',
    /** Mô tả nhóm chọn mức suy luận. */
    thinkingModeDescription:
        'Mức suy luận càng cao, model càng "nghĩ" nhiều và tốn nhiều token hơn.',
    /** Nhãn lựa chọn tắt suy luận. */
    thinkingOffLabel: 'Tắt',
    /** Mô tả lựa chọn tắt suy luận. */
    thinkingOffDescription: 'Trả lời ngay, không kèm phần suy luận.',
    /** Nhãn lựa chọn suy luận vừa. */
    thinkingMediumLabel: 'Vừa',
    /** Mô tả lựa chọn suy luận vừa. */
    thinkingMediumDescription: 'Suy luận tiết kiệm token hơn mức đầy đủ.',
    /** Nhãn lựa chọn suy luận đầy đủ. */
    thinkingOnLabel: 'Bật',
    /** Mô tả lựa chọn suy luận đầy đủ. */
    thinkingOnDescription: 'Suy luận đầy đủ, tốn nhiều token nhất.',
    /** Nhãn ô temperature. */
    temperatureLabel: 'Temperature',
    /** Gợi ý ô temperature. */
    temperatureHelp: 'Càng cao càng sáng tạo, càng thấp càng ổn định.',
    /** Nhãn ô top_p. */
    topPLabel: 'Top P',
    /** Gợi ý ô top_p. */
    topPHelp: 'Giới hạn tập token được lấy mẫu theo xác suất tích lũy.',
    /** Nhãn ô max tokens. */
    maxTokensLabel: 'Max tokens',
    /** Gợi ý ô max tokens. */
    maxTokensHelp: 'Số token tối đa của câu trả lời. Phần suy luận cũng tính vào giới hạn này.',
    /** Nhãn nút khôi phục thiết lập mặc định. */
    resetGenerationAction: 'Khôi phục mặc định',
    /** Nhãn nút lưu thiết lập sinh nội dung. */
    saveGenerationAction: 'Lưu thiết lập',
    /** Toast khi lưu thiết lập thành công. */
    generationSaved: 'Đã lưu thiết lập sinh nội dung.',
    /** Toast khi không ghi được preferences xuống đĩa (giá trị trong bộ nhớ vẫn được giữ). */
    preferencesSaveFailed:
        'Không lưu được cài đặt xuống đĩa. Thay đổi vẫn được giữ trong phiên làm việc này.',
    /** Chữ trên màn hình chờ khi đang nạp cài đặt đã lưu trước khi hiển thị ứng dụng. */
    preferencesLoading: 'Đang nạp cài đặt…',

    // ─────────────────────────── Form key ───────────────────────────
    /** Nhãn mặc định của ô nhập key. */
    apiKeyLabel: 'NVIDIA API Key',
    /** Nhãn ô nhập key trong hộp thoại (design ghi rõ provider). */
    apiKeyDialogLabel: 'API Key (NVIDIA)',
    /** Mô tả dưới ô nhập key. */
    apiKeyHelp: 'Khóa được lưu an toàn trong hệ thống của bạn, không gửi cho bên thứ ba.',
    /** Nhãn nút lưu key. */
    saveAction: 'Lưu API Key',
    /** Toast khi lưu thành công. */
    saved: 'Đã lưu API Key.',
    /** Toast khi thu hồi thành công. */
    cleared: 'Đã thu hồi API Key.',

    // ─────────────────────────── Hộp thoại thêm/thay key ───────────────────────────
    /** Tiêu đề hộp thoại khi chưa có key. */
    addDialogTitle: 'Thêm API Key',
    /** Tiêu đề hộp thoại khi đã có key. */
    replaceDialogTitle: 'Thay API Key',
    /** Mô tả hộp thoại thêm/thay key. */
    keyDialogDescription:
        'Key được mã hóa bằng kho bảo mật của hệ điều hành và chỉ tồn tại trong Main process.',
    /** Nhãn nút hủy trong hộp thoại. */
    cancelAction: 'Hủy',

    // ─────────────────────────── Hộp thoại chào mừng lần đầu ───────────────────────────
    /** Nhãn nhỏ phía trên tiêu đề hộp thoại lần đầu. */
    firstRunBadge: 'Thiết lập lần đầu',
    /** Tiêu đề hộp thoại lần đầu. */
    firstRunTitle: 'Chào mừng đến với MintCode AI',
    /** Mô tả hộp thoại lần đầu. */
    firstRunDescription:
        'Cung cấp API Key để kết nối AI Agent đọc mã nguồn, đề xuất sửa lỗi và chạy lệnh trong workspace của bạn.',
    /** Nhãn nhóm chọn nhà cung cấp AI (design có nhiều provider; app chỉ có NVIDIA). */
    providerLabel: 'Nhà cung cấp AI',
    /** Ghi chú trong hộp thoại lần đầu. */
    firstRunInfo: 'Bạn có thể thay hoặc thu hồi API Key bất kỳ lúc nào trong màn hình Cài đặt.',
    /** Nhãn nút bỏ qua hộp thoại lần đầu. */
    skipAction: 'Bỏ qua lần này',
    /** Nhãn nút lưu key và bắt đầu. */
    saveAndStartAction: 'Lưu Key & bắt đầu',

    // ─────────────────────────── Hộp thoại xác nhận xóa ───────────────────────────
    /** Tiêu đề hộp thoại xác nhận thu hồi. */
    clearDialogTitle: 'Thu hồi API Key?',
    /** Mô tả hộp thoại xác nhận thu hồi. */
    clearDialogDescription:
        'API Key đã lưu sẽ bị xóa khỏi máy này. Bạn sẽ cần nhập lại key để trò chuyện tiếp.',
    /** Nhãn nút xác nhận thu hồi trong hộp thoại. */
    clearDialogConfirm: 'Thu hồi',
    /** Nhãn nút hủy trong hộp thoại. */
    clearDialogCancel: 'Giữ lại',

    // ─────────────────────────── Giao diện ───────────────────────────
    /** Tiêu đề section cấu hình giao diện. */
    appearanceSectionTitle: 'Cấu hình giao diện cơ bản',
    /** Tiêu đề card chọn theme. */
    themeCardTitle: 'Chế độ hiển thị & Tông màu',
    /** Mô tả card chọn theme. */
    themeCardDescription: 'Bộ màu mặc định kết hợp Xanh Bạc Hà, Xanh Navy và nền sáng dịu.',
    /** Nhãn nhóm radio chọn theme (cho screen reader). */
    themeGroupLabel: 'Chọn chế độ hiển thị',
    /** Nhãn theme sáng. */
    themeLightLabel: 'Nền sáng (Mặc định)',
    /** Nhãn theme Navy tối. */
    themeNavyLabel: 'Navy Tối'
} as const
