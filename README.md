# Dog Agent

Ứng dụng desktop chat AI cho NVIDIA API (Electron + React + TypeScript): nhiều session, stream câu
trả lời kèm phần suy luận, render Markdown/GFM, công thức KaTeX và khối mã có syntax highlight.

> **Danh tính sản phẩm (F8):** `productName` = `Dog Agent`, `appId` = `com.mintcode.agent`,
> executable = `dog-agent`. Không đổi các giá trị này sau khi phát hành: thư mục dữ liệu
> (`userData`) và file API Key đã mã hóa nằm trong đó sẽ bị mồ côi.
>
> **Icon hiện tại là placeholder của scaffold Electron** (`build/icon.ico`, `build/icon.icns`,
> `build/icon.png`). Thay bằng bộ iconDog chính thức trước khi phát hành.

## Yêu cầu

- Node.js 20+ và npm (project pin `electron@44.7.2`, `electron-vite@6`, `vite@8`).
- Hệ điều hành desktop có đồ họa (Windows, macOS, Linux).
- NVIDIA API Key do người dùng tự cung cấp — xem [Privacy](#privacy).

## Cài đặt

```bash
npm install
```

## Chạy trong lúc phát triển

```bash
npm run dev
```

Bản dev dùng **thư mục dữ liệu riêng** có hậu tố `-dev` (xem [Vị trí dữ liệu](#vị-trí-dữ-liệu)),
nên không bao giờ đọc/ghi dữ liệu thật hay API Key thật.

## Kiểm tra chất lượng

```bash
npm run typecheck   # tsc --noEmit cho main/preload/renderer/tests
npm run lint        # ESLint
npm test            # Vitest (unit + integration)
```

## Build và đóng gói

```bash
npm run build          # typecheck + electron-vite build → out/
npm run package        # đóng gói bản unpacked cho HỆ ĐIỀU HÀNH hiện tại (electron-builder --dir)

npm run build:win      # installer NSIS x64 (chạy trên Windows)
npm run build:mac      # dmg + zip (phải chạy trên macOS)
npm run build:linux    # AppImage + deb (chạy trên Linux)
```

- Artifact nằm trong `dist/`; bản unpacked nằm trong `dist/win-unpacked` (hoặc tương ứng nền tảng).
- Build trên nền tảng nào chỉ đáng tin trên nền tảng đó; xem [RELEASING.md](RELEASING.md).
- Không có auto-update và không có bước publish: repo không chứa `publish` config.

## Bộ nhớ tắt / phím tắt

| Lệnh                       | Phím tắt (Windows/Linux)    | macOS         |
| -------------------------- | --------------------------- | ------------- |
| Session mới                | `Ctrl+N`                    | `⌘N`          |
| Cài đặt                    | `Ctrl+,`                    | `⌘,`          |
| Chuyển tới ô soạn tin nhắn | `Ctrl+L`                    | `⌘L`          |
| Dừng tạo câu trả lời       | `Escape` (khi đang stream)  | `Escape`      |
| Session trước / tiếp theo  | `Ctrl+Alt+↑` / `Ctrl+Alt+↓` | `⌘⌥↑` / `⌘⌥↓` |
| Mở thư mục làm việc        | `Ctrl+O`                    | `⌘O`          |

`Escape` chỉ dừng khi session đang mở thực sự có câu trả lời đang stream, không có hộp thoại mở và
không đang gõ IME. Các phím tắt còn lại cũng bị bỏ qua khi đang gõ IME hoặc có dialog.

## Vị trí dữ liệu

`userData` theo nền tảng (Electron `app.getPath('userData')`):

| Nền tảng | Thư mục                                             |
| -------- | --------------------------------------------------- |
| Windows  | `%APPDATA%\Dog Agent`                               |
| macOS    | `~/Library/Application Support/Dog Agent`           |
| Linux    | `~/.config/Dog Agent` (hoặc `$XDG_CONFIG_HOME/...`) |

Bản dev thêm hậu tố `-dev` vào tên thư mục.

Trong `userData`:

| Đường dẫn                    | Nội dung                                                              |
| ---------------------------- | --------------------------------------------------------------------- |
| `data/sessions/*.json`       | Session + tin nhắn (**JSON thuần, KHÔNG mã hóa**)                     |
| `data/sessions/index.json`   | Metadata danh sách session                                            |
| `data/preferences.json`      | Theme + thiết lập sinh nội dung                                       |
| `data/quarantine/`           | File hỏng được cách ly (không bao giờ xóa dữ liệu người dùng âm thầm) |
| `data/workspaces.json`       | Workspace gần đây (schema riêng; đường dẫn tuyệt đối chỉ ở Main)      |
| `credentials.bin`            | **API Key đã mã hóa** bằng Electron `safeStorage` (Main quản lý)      |
| `window-state.json`          | Bounds + maximize của cửa sổ (không chứa dữ liệu nào khác)            |
| `logs/main.log` (+ `.1.log`) | Nhật ký, chỉ mã/loại/số lượng; xoay vòng 1 MB × 3 file                |

## Privacy

- API Key chỉ tồn tại tạm trong bộ nhớ Main và trong `credentials.bin` đã mã hóa; Renderer không bao
  giờ đọc lại được key.
- **Chat được lưu dạng JSON thuần trên đĩa** (không mã hóa) — chỉ API Key được mã hóa. Bất kỳ ai đọc
  được thư mục `userData` của bạn đều đọc được nội dung chat.
- Ứng dụng không có telemetry, analytics, crash reporting hay auto-update. Mọi request mạng chỉ đi
  tới NVIDIA API khi bạn gửi tin nhắn.
- Log không chứa nội dung tin nhắn, suy luận, tiêu đề session, URL trong câu trả lời, API Key hay
  đường dẫn file. Menu **Trợ giúp → Mở thư mục nhật ký** mở đúng thư mục log.

## Workspace & Explorer (chỉ đọc)

- Chọn một thư mục làm việc qua **Tệp → Mở thư mục làm việc…** (`Ctrl/⌘+O`) hoặc nút trong sidebar.
  Thư mục phải là thư mục thường, không phải ổ đĩa/filesystem root, home, UNC, `userData`, thư mục
  hệ thống hay `.git`.
- Bốn vùng: Sessions | Chat | Explorer | Code panel; Explorer nằm ngay cạnh code panel. Cửa sổ hẹp
  (< 1.224px) mở code panel dạng overlay đè lên vùng chat. Session, Explorer và code panel kéo đổi
  bề rộng được bằng chuột hoặc bàn phím; panel Session và code panel ẩn/hiện được.
- Click một tệp trong Explorer sẽ mở tệp đó và tự mở lại code panel nếu panel đang bị ẩn.
- Explorer lazy-load từng thư mục; mặc định ẩn dotfile và các thư mục như `node_modules`, `dist`,
  `build`, `out`, `coverage`, `.next`, `.nuxt`, `__pycache__`, `.venv`, `venv`, `target`, `.gradle`,
  `.idea`, `.vscode`, `.DS_Store`, `Thumbs.db`. `.git` luôn bị ẩn và không thể đọc, kể cả khi bật
  "Hiện tệp ẩn và bị bỏ qua". Không có `.gitignore` parser hay watcher; refresh thủ công hoặc khi
  cửa sổ được focus lại sẽ liệt kê lại và kiểm tra tab đang mở.
- Giới hạn: tối đa 1.000 entry/thư mục; file ≤ 1 MiB hiển thị đầy đủ, lớn hơn chỉ đọc 256 KiB đầu
  (banner "đang hiển thị một phần"); tối đa 8 tab (đóng tab ít dùng nhất), cache 12 nội dung; dòng
  dài hơn 2.000 ký tự bị cắt hiển thị kèm marker "dòng quá dài"; file > 1.500 dòng dùng cửa sổ dòng
  (tìm/select của trình duyệt chỉ áp dụng cho dòng đang render).
- Viewer chỉ đọc: không wrap, highlight lười dùng chung highlighter với chat và đổi theme theo nền
  (nền sáng dùng token tối, Navy dùng token sáng), không bao giờ render HTML của file. Nút **Sao
  chép nội dung** chép đúng text đang có trong bộ nhớ (với file bị cắt preview, chỉ phần preview).
  Gutter số dòng giờ là nút chọn dòng cho tính năng đính kèm (click chọn, Shift+click mở rộng,
  click lại dòng đang chọn để bỏ); việc chọn/copy văn bản trong nội dung mã vẫn như trước.
- Trạng thái dưới cùng: branch đọc từ `.git/HEAD` (không chạy `git`; worktree `.git` file không có
  branch), số tệp, ngôn ngữ/encoding/line ending/số dòng của tab đang mở. Không có git status/diff
  badge.
- Mọi thao tác file chạy ở Main, dùng đường dẫn tương đối + token workspace; Renderer không nhận
  đường dẫn tuyệt đối. Link/junction chỉ mở được khi đích thật nằm trong workspace; link ra ngoài bị
  khóa. Không hỗ trợ UNC, legacy encoding, Markdown/ảnh/PDF preview, ghi/sửa file hay chạy lệnh
  (thuộc các feature sau).

## Tệp đính kèm trong chat (F10)

- Có thể đính kèm một tệp văn bản trong workspace bằng nút **Đính kèm tệp** ở thanh panel mã, nút
  mũi kẹp khi rê chuột/focus vào tệp trong Explorer, hoặc chọn dòng ở gutter rồi bấm **Đính kèm
  dòng đã chọn**. Nút **Chọn dải dòng** cho phép nhập dải dòng bằng bàn phím.
- **Tệp nhạy cảm bị chặn** (không có tùy chọn bỏ qua): `.env`/`.env.*` (trừ `.env.example`,
  `.env.sample`, `.env.template`, `.env.dist`), khóa riêng/chứng chỉ riêng tư (`*.pem`, `*.key`,
  `*.p12`, `*.pfx`, `*.jks`, `*.keystore`, `id_rsa*`, `id_dsa*`, `id_ecdsa*`, `id_ed25519*`), kho
  thông tin đăng nhập (`.npmrc`, `.pypirc`, `.netrc`, `.git-credentials`, `.pgpass`, `.my.cnf`,
  `.docker/config.json`, `.kube/config`, `.aws/credentials`, `.aws/config`, `.ssh/*`, `.gnupg/*`,
  `*.kdbx`, `*.ovpn`, `terraform.tfstate*`, `*.tfvars`, tệp dữ liệu `secrets.*`/`credentials.*`),
  `.git` và `userData`. Tệp nhị phân, mã hóa không hỗ trợ và tệp quá lớn cũng bị từ chối kèm gợi ý
  chọn dải dòng nhỏ hơn.
- **Che secret là best-effort**: Main quét heuristic (khóa PEM, AWS, GitHub, Slack, Google, Stripe,
  JWT, header Authorization, credential trong URL, khóa kiểu `nvapi-`, gán giá trị cho tên như
  `password`/`token`/`api_key`...) và thay giá trị bằng `[REDACTED:<LOẠI>]`; còn kiểm tra chuỗi API
  key đang lưu như lớp phòng thủ cuối. Có thể **bỏ sót secret hoặc che nhầm** nội dung bình thường;
  không thay thế được việc bạn tự kiểm tra. Khối khóa riêng PEM bị chặn cả tệp.
- Nút **Xem nội dung sẽ gửi** hiển thị đúng văn bản đã che mà Main sẽ gửi (tối đa 64 KiB đầu; kích
  thước đầy đủ vẫn được ghi rõ) và chỉ nằm trong hộp thoại xem trước.
- Khi gửi tin nhắn có tệp lần đầu (hoặc sau khi đặt lại), Main mở **hộp thoại native** giải thích
  rằng nội dung tệp đã che sẽ được gửi tới NVIDIA API; mặc định là **Hủy**. Renderer không có cách
  nào tự cấp đồng ý. Trạng thái được lưu trong `data/attachment-consent.json` (chỉ
  `schemaVersion`, `textVersion`, `consentedAt`); **Cài đặt → Quyền riêng tư và tệp đính kèm** cho
  phép đặt lại. Cách NVIDIA xử lý dữ liệu do điều khoản/chính sách của NVIDIA quy định — hãy đọc
  các điều khoản đó trước khi gửi nội dung nhạy cảm.
- **Chỉ metadata tệp đính kèm được lưu** trong file chat (tên, đường dẫn tương đối, dải dòng, kích
  thước, số lần che, loại secret — không nội dung, không id, không hash). Nội dung đã che chỉ nằm
  trong RAM Main (pending khi đang soạn và snapshot đã gửi để **Thử lại**). Lịch sử các lượt sau chỉ
  gửi ghi chú "đã đính kèm trước đó, không gửi lại". Sau khi khởi động lại ứng dụng, **Thử lại** cần
  **Đính kèm lại / gửi lại** (đọc lại tệp hiện tại và chạy lại mọi kiểm tra).
- Giới hạn mặc định: tối đa 8 tệp/tin nhắn; 128 KiB/tệp sau khi chọn dải dòng và che; tổng 256 KiB
  mỗi tin nhắn; dải dòng tối đa 2.000 dòng; tệp nguồn đọc tối đa 4 MiB; tối đa 32 mục chờ / 2 MiB
  và 32 snapshot / 4 MiB. Token chỉ là **ước tính** (~4 ký tự/token), không phải tokenizer thật.
- Trình tự dẫn xuất (fragment của prompt) trong nội dung gửi API chỉ là biện pháp giảm thiểu prompt
  injection, **không phải ranh giới bảo mật**; F11-F13 không được dựa vào nó để cấp quyền.

## Bảo mật (tóm tắt)

- `contextIsolation: true`, `sandbox: true`, `nodeIntegration: false`, `webviewTag: false`.
- Mọi điều hướng và `window.open` bị chặn; permission session mặc định bị từ chối, chỉ cho phép
  `clipboard-sanitized-write` cho nút sao chép mã.
- CSP giữ nguyên: `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:`.
- Báo cáo kiểm tra bảo mật đầy đủ: [.agent/plans/security-audit.md](.agent/plans/security-audit.md).

## Troubleshooting

| Hiện tượng                                             | Cách xử lý                                                                                                                       |
| ------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------- |
| Không lưu được API Key, báo "thiếu kho mã hóa an toàn" | Linux thiếu secret service. Cài `gnome-keyring`/`kwallet` hoặc chạy trong phiên desktop có keyring. Không có fallback plaintext. |
| Cửa sổ mở ngoài màn hình sau khi đổi cấu hình màn hình | Đóng app, xóa `window-state.json` trong `userData`; lần mở sau cửa sổ về giữa màn hình chính.                                    |
| Giao diện trắng hoặc "Giao diện gặp sự cố"             | App tự hỏi tải lại; nếu lặp lại, mở **Trợ giúp → Mở thư mục nhật ký** và gửi mã lỗi (dạng `err_…`).                              |
| Dữ liệu dev không thấy dữ liệu thật                    | Đúng thiết kế: bản dev dùng thư mục `Dog Agent-dev`.                                                                             |
| Không mở được liên kết trong câu trả lời               | Chỉ `http`/`https`/`mailto` được mở, qua hộp thoại xác nhận và trình duyệt mặc định.                                             |

<img width="2559" height="1408" alt="image" src="https://github.com/user-attachments/assets/30aa4a8b-07a3-4c65-bc14-a3ebefc323de" />

