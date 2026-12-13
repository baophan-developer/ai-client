# UI Design Mapping — App Shell, Settings, First-run API Key Popup

> Trạng thái: áp dụng cho bước "layout + settings + popup enter key".
> Nguồn thiết kế: `.agent/design/workspace.png`, `setting.png`, `popup-enter-key.png`.
> Nguồn tính năng: `AGENT.md`, `.agent/plans/plan.md`, `.agent/plans/implement-f1.md`.

## 1. Phạm vi bước này

Chỉ refactor giao diện, KHÔNG thêm/bớt tính năng nghiệp vụ. Đã làm:

- App shell: header navy dùng chung, workspace 2 cột (sidebar + panel chat), chuyển route.
- Settings: bố cục cột căn giữa, section API Key, section giao diện; giữ nguyên F1 (validate, IPC, store, xóa có xác nhận).
- Popup first-run nhập API Key, tự mở khi chưa có key; Enter trong ô nhập gửi form.
- Theme sáng / Navy tối (radio group) — xem mục 5 về token đề xuất.

Không thuộc bước này: F2 generation settings, F3/F5/F6/F7 chat/session/streaming, F4 persistence, file tree, code inspector, đa provider.

## 2. Feature-to-UI map (như đã triển khai)

| Feature | Vị trí UI | Component / slot | File |
| --- | --- | --- | --- |
| F0 | Shell, route, token | `AppLayout`, `AppHeader`, `WorkspaceLayout`; router `/` và `/settings` | `src/renderer/src/components/layout/`, `src/renderer/src/app/router.tsx` |
| F1 | Trạng thái key trên header; thẻ key + dialog thêm/thay/xóa trong Settings; hộp thoại first-run; CTA "Mở Cài đặt" ở Workspace | `HeaderStatusPill`, `ApiKeysSection`, `CredentialStatusCard`, `ApiKeyForm`, `ApiKeyDialog`, `FirstRunApiKeyDialog` | `src/renderer/src/features/settings/`, `src/renderer/src/components/layout/` |
| F2 | Chỗ dành sẵn giữa section API Key và section giao diện | Comment `Slot F2` trong `SettingsPage`; **không** render control | `features/settings/components/SettingsPage.tsx` |
| F3 | Vùng composer và khu vực action bên phải | `ChatPanelFrame` → `ComposerRegion` / `ComposerPlaceholder` (chỉ giữ chỗ, không nút Gửi/Dừng) | `components/layout/ChatPanelFrame.tsx` |
| F4 | Banner ngay dưới header | `RecoveryNoticeSlot` (`#recovery-notice-slot`, hiện rỗng/ẩn) | `components/layout/AppLayout.tsx` |
| F5 | Sidebar session: header + vùng list cuộn + empty state | `SessionSidebar` (slot `Slot F5` cho nút tạo session và danh sách) | `components/layout/SessionSidebar.tsx` |
| F6 | Panel chat: title bar / message region / composer region + empty states | `ChatPanelFrame`, `WorkspacePage` | `components/layout/ChatPanelFrame.tsx`, `app/WorkspacePage.tsx` |
| F7 | Vùng message đã có `min-h-0`, `overflow-y-auto`, `min-w-0` ở cột main để code block sau này tự cuộn ngang | `WorkspaceLayout` + `MessageRegion` | `components/layout/WorkspaceLayout.tsx`, `ChatPanelFrame.tsx` |
| F8 | Theme sáng/Navy; chỗ cho error boundary/menu để sau | `theme.store.ts`, `useApplyTheme`, `AppearanceSection` | `features/settings/store/theme.store.ts`, `hooks/useApplyTheme.ts` |

### Điểm nối cho feature sau (không cần dựng lại shell)

- F2: chèn `<GenerationSettingsSection />` vào `SettingsPage` ngay sau `ApiKeysSection`.
- F3/F6: thay `MessageRegion` bằng danh sách tin nhắn; thay `ComposerPlaceholder` bằng composer thật.
- F5: thay `EmptyState` trong `SessionSidebar` bằng danh sách session; thêm nút "Session mới" vào `Header`.
- F4: chèn banner vào `AppLayout` ngay trên `<Content>`.
- F7: render Markdown/code trong `MessageRegion`; không cần đổi chiều rộng cột.

## 3. Design → implementation

### 3.1 Header

| Design | Trạng thái | Ghi chú |
| --- | --- | --- |
| Logo + brand + slug workspace | Đã làm | Logo `SquareTerminal` mint/navy; brand `APP_DISPLAY_NAME = 'MintCode Agent'`; slug `mintcode-agent-app` |
| Pill trạng thái | Đã làm (khác nội dung) | `Nemotron 3 Ultra · Đã lưu khóa / Chưa kết nối khóa / Thiếu kho mã hóa`; là nhãn, không phải selector |
| Nút "Cài đặt" | Đã làm | `NavLink` mang hình thức nút; route `/settings` |
| "Quay lại Workspace" ở Settings | Đã làm | Thay cho pill + nút Cài đặt khi ở route Settings |

### 3.2 Workspace

| Design | Trạng thái | Ghi chú |
| --- | --- | --- |
| Sidebar "Sessions Chat" | Đã làm khung | Empty state; chưa có danh sách/session mới (F5) |
| Nút "+ Session mới" | Không render | Tránh nút giả; đã chừa slot F5 |
| File tree / Folders | Không build | Không có trong plan; chừa chỗ bằng comment |
| Panel chat + title bar + messages | Đã làm khung | Empty state theo trạng thái key |
| Composer + gợi ý Enter/Shift+Enter | Đã làm khung giữ chỗ | Không render input/nút "Gửi" giả |
| Right code inspector, bottom status bar | Không build | Không có trong plan (F7 chỉ render trong message) |

### 3.3 Settings

| Design | Trạng thái | Ghi chú |
| --- | --- | --- |
| Tiêu đề + mô tả + cột căn giữa | Đã làm | `max-w-3xl`, `py-8` |
| Section "Quản lý API Keys" + icon + nút thêm | Đã làm | `SettingsSection`, `ApiKeysSection` |
| Card provider + badge + key line + actions | Đã làm (một provider) | Mask cố định + ngày cập nhật; "Thay Key"/"Xóa Key"; không có "Kiểm tra" |
| "Đang hoạt động" | Đổi ngữ nghĩa | Dùng "API Key đã cấu hình" vì chưa kiểm tra được key (F2) |
| Section "Cấu hình giao diện cơ bản" | Đã làm | Card theme chiếm toàn bộ chiều rộng (D7) |
| Hai tile theme | Đã làm | Radio group thật, bàn phím dùng được |
| "Bảng màu chủ đạo" (3 chấm) | Không build | Design-system chưa định nghĩa accent palette chọn được (D6) |
| Card "Font chữ & Ngôn ngữ" | Không build | Không có trong plan; gồm cỡ chữ code, ngôn ngữ, toggle terminal |
| Nhiều provider/key, "Đặt mặc định", "Dự phòng" | Không build | Plan chỉ một provider, một key |

### 3.4 First-run popup

| Design | Trạng thái | Ghi chú |
| --- | --- | --- |
| Logo + badge "Thiết lập lần đầu" + tiêu đề + mô tả | Đã làm | |
| Chọn nhà cung cấp (3 nút) | Thay bằng thông tin tĩnh | Chỉ NVIDIA; tile không bấm được, không phải control giả |
| Ô API Key dạng password + nút mắt | Đã làm | Nút mắt chỉ hiện nội dung đang gõ, không đọc key đã lưu |
| Helper text + hộp ghi chú + footer | Đã làm | Copy Việt hóa |
| "Bỏ qua lần này" / "Lưu Key & bắt đầu" | Đã làm | Enter trong ô nhập submit form |

## 4. Quyết định D1–D7

- **D1**: Một provider NVIDIA, một key; model cố định trong `shared/constants/model.constants.ts` (`MODEL_ID`, `MODEL_DISPLAY_NAME`). Không có model selector.
- **D2**: Không hiển thị bất kỳ ký tự/độ dài nào của key. Dùng mask cố định `••••••••••••••••••••` (`SETTINGS_MESSAGES.keyMask`) cho mọi key + "Cập nhật dd/mm/yyyy" từ `updatedAt`.
- **D3**: "Đã lưu" không đồng nghĩa "hợp lệ". Badge dùng "API Key đã cấu hình"; không dùng "Đang hoạt động".
- **D4**: Header pill = `MODEL_DISPLAY_NAME` + trạng thái key; là nhãn trạng thái.
- **D5**: Copy tiếng Việt tập trung ở `settings.constants.ts` (Settings) và `components/layout/layout.constants.ts` (shell). Không có i18n library.
- **D6**: Bỏ "Bảng màu chủ đạo" vì design-system chưa có token accent palette chọn được.
- **D7**: Chỉ còn card theme; đã cho chiếm toàn bộ chiều rộng section, không có card rỗng.

## 5. Design-system gaps / token đề xuất

- **Navy Dark**: `design-system/SKILL.md` hiện chỉ định nghĩa theme sáng. Đã thêm block `html[data-theme='navy']` trong `app/globals.css`, chỉ ghi đè các biến role/surface hiện có (không thêm tên token mới cho component). Đây là **đề xuất cần duyệt**.
- Không hardcode hex trong component; mọi màu lấy từ token. Riêng tile preview theme dùng token brand (`mint-tint`, `navy-blue`) để luôn hiển thị đúng palette của theme đó.
- Không thêm dependency/font mới; Manrope + Geist Mono đã được bundle sẵn.

## 6. Open questions

1. Xác nhận tên hiển thị "MintCode Agent" (theo design) thay cho "NVIDIA AI Agent" trong plan. Package/app id/window title chưa đổi.
2. Duyệt bảng màu Navy Dark ở trên, hoặc cấp token chính thức.
3. Cơ chế lưu theme: hiện chỉ trong Zustand (mất khi khởi động lại). Chưa thêm IPC/localStorage theo đúng plan; cần chốt ở F4/F8.
4. "Bỏ qua lần này" của popup chỉ có hiệu lực trong phiên; cần chốt xem có lưu trạng thái đã bỏ qua qua lần chạy sau không.
5. "Kiểm tra" key (design) thuộc F2; cần xác nhận có triển khai endpoint kiểm tra an toàn không.

## 7. Kiểm chứng giao diện

Ảnh chụp từ app Electron thật (Playwright, cửa sổ 1360×900):

- `01-first-run-popup.png`
- `02-workspace-light.png`
- `03-settings-light.png`
- `04-settings-add-key.png`
- `05-settings-navy.png`
- `06-workspace-navy.png`
- `07-settings-configured-light.png`
- `08-workspace-configured-light.png`
- `09-settings-configured-navy.png`

Tất cả nằm trong `.agent/design/implementation/`.
