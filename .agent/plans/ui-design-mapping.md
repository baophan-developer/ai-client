# UI Design Mapping — Feature Map as Implemented

> **Status:** This file was referenced by the UI-shell and F5 plans but did not exist before F5.
> It is created here with the authoritative F5 mapping. Rows for earlier/later features will be
> added by their own feature tasks; do not treat any missing row as a removed feature.

Source of truth for _what_ exists: `AGENT.md`, `.agent/rules/*`, `.agent/plans/plan.md`.
Source of truth for _how it looks_: `.agent/skills/design-system/SKILL.md`.
This file records which component/slot implements each planned UI element.

## Shell (built before F5)

| Region                                            | Component                             | File                                                      |
| ------------------------------------------------- | ------------------------------------- | --------------------------------------------------------- |
| Global header (brand, status pill, Settings/back) | `AppHeader`, `HeaderStatusPill`       | `src/renderer/src/components/layout/AppHeader.tsx`        |
| App shell + reserved recovery notice slot         | `AppLayout` (`#recovery-notice-slot`) | `src/renderer/src/components/layout/AppLayout.tsx`        |
| Workspace columns (sidebar + main)                | `WorkspaceLayout`                     | `src/renderer/src/components/layout/WorkspaceLayout.tsx`  |
| Chat panel (title bar, message list, composer)    | `ChatPanel` (F6)                      | `src/renderer/src/features/chat/components/ChatPanel.tsx` |

## F5 — Session management (implemented)

Sidebar frame: `src/renderer/src/components/layout/SessionSidebar.tsx` (`<aside>`, header, scroll region).

| UI element                                              | Implementation                                                                      | Notes                                                                          |
| ------------------------------------------------------- | ----------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| "Sessions Chat" header title                            | `SessionSidebar` → `Title`                                                          | `SIDEBAR_MESSAGES.title`                                                       |
| "Session mới" button                                    | `features/sessions/components/NewSessionButton.tsx`                                 | D3 reuse-if-empty; disabled + tooltip on read-only / write-failing (D9)        |
| Session list                                            | `features/sessions/components/SessionList.tsx`                                      | `<ul aria-label="Danh sách session">`, one shared 60 s relative-time tick      |
| Session row (title, relative time, active highlight)    | `features/sessions/components/SessionListItem.tsx`                                  | `aria-current="true"` on active; `title` = full title + absolute updated time  |
| Row actions menu                                        | `features/sessions/components/SessionActionsDialog.tsx`                             | Dialog-based menu (no dropdown primitive installed; no new dependency allowed) |
| Inline rename                                           | `features/sessions/components/SessionRenameInput.tsx`                               | Enter saves, Escape cancels, blur **cancels**, IME-safe; inline error          |
| Delete confirmation                                     | `features/sessions/components/DeleteSessionDialog.tsx`                              | `AlertDialog`, destructive confirm, title rendered as plain text               |
| Loading / empty / error / retry states                  | `features/sessions/components/SessionListStatus.tsx`                                | Static skeleton (no looping animation)                                         |
| Read-only / write-failing notice                        | `SessionList` → `Notice` + F4 `RecoveryNoticeBanner`                                | Global message stays with F4; row actions and New Session disabled             |
| Main region: active session title + neutral empty state | F6 `ChatPanel` uses `useActiveSession()`                                            | F6 owns title bar, message list and composer                                   |
| Composer focus extension point                          | `#chat-composer-slot` on `ChatComposer`; `features/sessions/utils/focusComposer.ts` | F6 provides `[data-composer-input]`; focus request is now effective            |

### Keyboard contract (only while a session row has focus)

| Key                     | Action                                   |
| ----------------------- | ---------------------------------------- |
| `Enter` / `Space`       | Select session (native button behaviour) |
| `ArrowDown` / `ArrowUp` | Move focus to next/previous row          |
| `F2`                    | Start inline rename                      |
| `Delete`                | Open delete confirmation                 |
| `Escape` (in rename)    | Cancel rename                            |

### Deliberately not built in F5

| Design/plan element                                                                                    | Reason                                                            | Proposal                                                                                                                                                                                                                                                                                |
| ------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Message preview line in each row                                                                       | F4 index has no preview field; F5 must not change F4 schema       | Add `preview?: string` + `previewUpdatedAt` to `sessions/index.json` **v2** with a migration: on `appendMessage` (F6) update preview from the last message (truncate ~80 graphemes, plain text). Renderer shows one muted line under the title. Requires F4 schema bump + F5/F6 wiring. |
| Search/filter, pinning, folders/tags, date groups, drag/drop, export/import, multi-select, undo delete | Explicitly out of F5 scope                                        | Candidate later features.                                                                                                                                                                                                                                                               |
| Session preview/loading messages in sidebar                                                            | F6 owns message loading (`sessions:get`); sidebar must stay cheap | F6 hook loads active session messages; sidebar never calls `sessions:get`.                                                                                                                                                                                                              |

### F5 decisions visible in the UI

- **D1** ordering: newest `updatedAt` first; renaming bumps `updatedAt` (F4 rule) so the row moves to top.
- **D2** first run: exactly one session is created and opened automatically.
- **D3**: "Session mới" reuses the open session when it has no messages.
- **D4**: rows whose title equals `Cuộc trò chuyện mới` render muted.
- **D6**: deleting the active session opens the next row below (above if last; a new session if none).
- **D10**: relative labels in `vi-VN`, refreshed by one interval per list; absolute time in tooltip.
- **D11**: selection lives in Zustand only, not in the route.

## F6 — Chat UI (implemented)

Feature root: `src/renderer/src/features/chat/`. Main orchestration: `src/main/services/chat/`.

| UI element / slot                                | Implementation                                                           | Notes                                                                                                                   |
| ------------------------------------------------ | ------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------- |
| Chat panel + title bar + status pill             | `features/chat/components/ChatPanel.tsx`                                 | Session title from F5 store; live status while streaming                                                                |
| Loading / empty / no-key / secure / error states | `features/chat/components/ChatPanelState.tsx`                            | CTA to `/settings`; retry for load errors                                                                               |
| Message list (scroll, auto-pin, jump-to-latest)  | `features/chat/components/MessageList.tsx`                               | `role="log"`, `aria-busy`, hidden start/done announcements                                                              |
| User / assistant row, error, interrupted, notes  | `features/chat/components/ChatMessage.tsx`                               | Memoized; timestamps `vi-VN` with absolute tooltip                                                                      |
| Answer + thinking                                | `MessageContent.tsx`, `MarkdownRenderer.tsx`, `ThinkingSection.tsx`      | F7: AI answers và reasoning dùng pipeline Markdown an toàn; tin nhắn người dùng vẫn là plain text                       |
| Composer                                         | `ChatComposer.tsx` + `hooks/useComposer.ts`                              | Enter/Shift+Enter, IME-safe, 8-row grow, Send↔Stop, per-session draft                                                   |
| Composer focus slot                              | `#chat-composer-slot` + `[data-composer-input]`                          | F5 `focusComposer()` now focuses the real textarea                                                                      |
| Sidebar generating indicator                     | `SessionListItem` + `shared/stores/sessionActivity.store.ts`             | Dot + screen-reader text from chat activity; no cross-feature import                                                    |
| Chat store + subscription                        | `features/chat/store/chat.store.ts`, `services/chat.subscription.ts`     | Per-session cache (5), live buffers, seq filtering, 16 ms coalescing; subscription held by `AppLayout` for app lifetime |
| Main orchestrator + IPC + preload                | `main/services/chat/*`, `main/ipc/chat.ipc.ts`, `preload/chat.bridge.ts` | Five new methods: submit/abort/retry/getActive/onEvent                                                                  |
| Delete hook                                      | `main/services/storage/session-deletion.hooks.ts`                        | F5 delete runs abort + persists `interrupted` before removing                                                           |

### F6 decisions visible in the UI

- **D8**: only user + complete assistant content is sent; truncated history shows a dismissible note.
- **D9**: retry reuses the same assistant id/position; only the last `error`/`interrupted` answer.
- **D10**: first-message auto-title runs **before** persisting the user message (F5 requires 0
  messages); failures never block sending. This is the documented deviation from the step order in
  `implement-f6.md`.
- **D12/D13**: empty answers show a dismissible hint; composer never silently truncates text.
- **D14**: draft and scroll position live per session; switching does not lose prepared text.
- **D6**: events for non-visible sessions still update live buffers; switching back shows the same
  stream without a reload gap.

### F7 contract

`MessageContent` renders sanitized GFM Markdown for assistant answers (`markdown` prop) and plain
text otherwise. F7 replaced its internals with the full pipeline (GFM + math + syntax highlighting)
and added `variant`, `isStreaming`, `messageId`; the F6 props remain valid (additive only).
Assistant/user content stays untrusted: raw HTML is shown as literal text, images are never loaded,
and links only open through the confirmation dialog + `external:open`.

## F7 — Message rendering (implemented)

Feature root: `src/renderer/src/features/chat/` (`components/`, `utils/`, `services/`, `hooks/`).
IPC mới: `src/main/ipc/external.ipc.ts`, `src/preload/index.ts` (`external.open`).

| UI element / slot                                     | Implementation                                                                                                                       | Notes                                                                                                                          |
| ----------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------ |
| Vùng nội dung tin nhắn (answer/reasoning/plain)       | `components/MessageContent.tsx`                                                                                                      | Chọn pipeline theo `markdown`/`variant`; bọc error boundary cục bộ; fallback văn bản thuần khi quá dài                         |
| Pipeline render (sanitize + KaTeX + block streaming)  | `components/MarkdownRenderer.tsx`                                                                                                    | remark-gfm + remark-math + remark-literal-html → guard → rehype-sanitize → scope id → rehype-katex; memo block khi stream      |
| Ánh xạ phần tử Markdown →Dog                          | `components/MarkdownComponents.tsx`                                                                                                  | Hạ cấp tiêu đề h1→h3 … h4..h6→h6; bảng cuộn focus được; footnote có nhãn; task list disabled                                   |
| Khối mã (nhãn ngôn ngữ, copy, highlight)              | `components/CodeBlock.tsx` + `services/highlighter.service.ts`                                                                       | Shiki token → React (không `innerHTML`), engine JS (không WASM), tải lười; mã thường khi lỗi/quá lớn/đang stream               |
| Mã inline                                             | `components/InlineCode.tsx`                                                                                                          | `font-mono`, nền `surface-container`, bo `rounded-control`                                                                     |
| Liên kết + xác nhận mở                                | `components/MarkdownLink.tsx`, `components/LinkConfirmDialog.tsx`                                                                    | Không bao giờ điều hướng; hộp thoại hiện URL đầy đủ + tên miền punycode; ba nút Mở/Sao chép/Hủy                                |
| Ảnh (không tải)                                       | `components/ImagePlaceholder.tsx`                                                                                                    | Không có `<img>`/`src`; chỉ nhãn + alt + URL dạng văn bản trơ                                                                  |
| Công thức không render được                           | `components/MathFallback.tsx`                                                                                                        | Nguồn TeX dạng mã + ghi chú tiếng Việt; dùng khi vượt trần số lượng/độ dài                                                     |
| Lỗi render của một tin nhắn                           | `components/MessageErrorBoundary.tsx` + `components/PlainTextFallback.tsx`                                                           | Fallback văn bản gốc, chỉ log loại lỗi                                                                                         |
| Sanitize schema / guard / id namespace / HTML literal | `utils/markdownSanitizeSchema.ts`, `rehypeContentGuard.ts`, `rehypeImagePlaceholder.ts`, `rehypeScopeIds.ts`, `remarkLiteralHtml.ts` | Allowlist tường minh; id tiền tố `mc-<messageId>-`; HTML thô → text                                                            |
| Tách block / delimiter toán / URL / ngôn ngữ          | `utils/splitMarkdownBlocks.ts`, `mathDelimiters.ts`, `linkUrl.ts`, `languageRegistry.ts`                                             | Hàm thuần, có test riêng                                                                                                       |
| Giới hạn + câu chữ                                    | `rendering.constants.ts`                                                                                                             | Trần ký tự/block/mã/bảng/công thức cho `answer` và `reasoning`; mọi chuỗi UI tiếng Việt tại đây                                |
| Mở liên kết qua Main                                  | `main/ipc/external.ipc.ts`, `preload/index.ts`, `infrastructure/external/external.client.ts`                                         | Một kênh `external:open`, Zod + sender validation, chỉ http/https/mailto, không credentials, `shell.openExternal` sau validate |

### F7 decisions visible in the UI

- **D1/D2**: pipeline sanitize trước KaTeX; `rehype-raw` không tồn tại. HTML thô (kể cả `<script>`)
  hiện đúng ký tự, không tạo phần tử.
- **D3**: ảnh trong Markdown hiện placeholder "Hình ảnh không được tải" + alt + URL; không có
  `<img>`/`src`, không phát sinh request mạng.
- **D4**: liên kết là nút (không phải `<a href>`); mọi click `preventDefault`; mở thật qua hộp thoại
  xác nhận và `external:open`. Anchor nội bộ (`#id`) chỉ cuộn trong trang.
- **D5**: khối mã nền navy, một theme highlight cố định (không re-highlight khi đổi theme app), nhãn
  ngôn ngữ + nút sao chép; ngôn ngữ lạ/quá lớn → mã thuần.
- **D6**: `$...$`, `$$...$$`, `\(...\)`, `\[...\]`; KaTeX `trust:false`, có trần macro/kích thước;
  giá tiền kiểu `100$` được escape để không thành công thức.
- **D7**: khi stream, tin nhắn render theo block và chỉ block cuối parse lại; khi xong, parse lại
  toàn bộ một lần để kết quả khớp full-parse.
- **D8**: vượt trần hiển thị → hạ cấp (văn bản thuần, mã thuần, nguồn công thức, bảng dạng text);
  không bao giờ cắt dữ liệu đã lưu.
- **D9**: phần Thinking dùng `variant="reasoning"`: chữ nhỏ/mờ hơn, không highlight, trần thấp hơn.
- **D10**: tiêu đề hạ cấp; bảng có `th scope`, zebra theo token, vùng cuộn focus được; task list
  checkbox disabled.
- **D11**: nút sao chép chép nguyên văn mã (bỏ một `\n` cuối do Markdown thêm), phản hồi
  "Đã sao chép" ~2s với `aria-live="polite"`.
- **D12**: id chú thích/tiêu đề được thêm tiền tố theo tin nhắn; hai tin nhắn cùng nhãn không đụng
  nhau; `aria-describedby` và `href="#..."` được sửa theo cùng tiền tố.
- **D13**: bật GFM: bảng, task list, gạch ngang, autolink, footnote. Autolink đi qua cùng link
  handler.

### Deviations / known limits (F7)

| Mục                         | Thực tế                                                                                                         |
| --------------------------- | --------------------------------------------------------------------------------------------------------------- |
| Theme highlight             | Một theme tối duy nhất (`github-dark`) trên nền navy của design-system; đổi theme app không highlight lại.      |
| Giá tiền dạng `$5` (prefix) | Chỉ escape được `$` đứng SAU chữ số (`100$`); hai giá prefix trên cùng dòng vẫn có thể bị ghép thành công thức. |
| Mở rộng khi quá dài         | Nội dung vượt trần chỉ hiện ghi chú + văn bản thuần, không có nút "hiển thị đầy đủ" (tránh treo UI).            |
| Nút "copy whole message"    | Không có (ngoài phạm vi F7).                                                                                    |

## F8 — Polish, hardening và packaging (implemented)

Feature root: `src/main/app/` (lifecycle/error/window/menu/commands/logging), `src/renderer/src/app/`
(`hooks/`, `errorReporting.context.ts`), `src/renderer/src/components/common/` (error fallback).

| Hạng mục                            | Implementation                                                                                          | Notes                                                                                                             |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Lỗi nghiêm trọng khi khởi động/chạy | `main/app/error-handling.ts`, handler trong `main/index.ts`                                             | Abort stream → flush dữ liệu có trần thời gian → dialog kèm mã lỗi → thoát; unhandled rejection có ngưỡng và nhắc |
| Renderer crash/treo/tải lỗi         | `main/app/renderer-guard.ts`                                                                            | Reload tối đa 3 lần/10 phút; quá giới hạn hỏi Tải lại/Thoát; `unresponsive` hỏi Chờ/Tải lại                       |
| Fallback toàn app + từng vùng       | `components/common/AppErrorBoundary.tsx`, `PanelErrorBoundary.tsx`, `ErrorFallback.tsx`                 | Mã lỗi `err_…`, nút Tải lại/Thử lại, Sao chép mã lỗi; không stack/message                                         |
| Báo lỗi Renderer → Main             | `infrastructure/diagnostics/diagnostics.client.ts`, `main/ipc/diagnostics.ipc.ts`                       | Chỉ `kind` + `errorId`; Zod strict + sender check + rate limit                                                    |
| Log file + xoay vòng                | `main/app/logging.ts`, `log-file.sink.ts`, `logger.service.ts`                                          | `<userData>/logs/main*.log`, 1 MB × 3 file, console chỉ ở dev, khử ký tự điều khiển                               |
| Single instance                     | `main/index.ts`                                                                                         | `requestSingleInstanceLock` trước mọi thao tác dữ liệu; second-instance focus/restore                             |
| Trình tự thoát                      | `main/app/quit.ts` + `before-quit`                                                                      | Duy nhất, có trần 5 s; SIGINT/SIGTERM ở dev; macOS giữ app sống khi đóng cửa sổ                                   |
| Window state                        | `main/app/window-state.ts`, `window-state.json`                                                         | Bounds + maximize, validate màn hình hiện tại, debounce 400 ms, flush khi thoát                                   |
| Kích thước tối thiểu                | `window.ts` (960×600)                                                                                   | Sidebar + chat + Cài đặt vẫn dùng được                                                                            |
| Menu + About                        | `main/app/menu.ts`, `about.ts`                                                                          | Tệp/Sửa/Hiển thị/Cửa sổ/Trợ giúp; Reload/DevTools chỉ dev; About có phiên bản Electron/Chromium/Node              |
| Lệnh menu → Renderer                | `shared/constants/appCommand.constants.ts`, `preload/commands.bridge.ts`, `app/hooks/useAppCommands.ts` | Id allowlist, không tham số, chỉ cửa sổ focus, bỏ qua khi IME/modal                                               |
| Phím tắt                            | `APP_COMMAND_SHORTCUTS`                                                                                 | Ctrl/Cmd+N, Ctrl/Cmd+`, Ctrl/Cmd+L, Escape (chỉ khi stream), Ctrl/Cmd+Alt+↑/↓                                     |
| Tooltip phím tắt                    | `NewSessionButton`, `AppHeader` (Cài đặt), `ChatComposer` (Gửi/Dừng)                                    | `formatShortcut` đổi Cmd/Ctrl theo nền tảng                                                                       |
| Tách dữ liệu dev                    | `main/app/identity.ts`                                                                                  | `userData` + `-dev` trước `app.ready`; About ghi "Bản phát triển"                                                 |
| Danh tính sản phẩm                  | `package.json`, `electron-builder.yml`                                                                  | `Dog Agent`, `com.mintcode.agent`, executable `dog-agent`; icon hiện là placeholder                               |
| Dọn bề mặt F3                       | `main/ipc/stream.ipc.ts` đã xóa, `preload/stream.bridge.ts`, store/service/hook Renderer đã xóa         | Không còn `window.api.stream`; Main stream manager vẫn phục vụ orchestrator F6                                    |

### F8 decisions visible in the UI

- Dialog lỗi chỉ có câu chữ tiếng Việt + mã `err_…`; không lộ stack/message.
- Menu **Trợ giúp → Mở thư mục nhật ký** mở `<userData>/logs` (Main tự dựng đường dẫn).
- Nút "Thử lại" của panel chỉ reset boundary, không tải lại cả app; nút "Tải lại giao diện" của root
  boundary tải lại cửa sổ.
- Tooltip của nút Session mới/Cài đặt/Gửi/Dừng hiển thị phím tắt tương ứng.

## F9 — Workspace & Explorer (read-only, implemented)

Feature root: `src/renderer/src/features/workspace/`; layout: `src/renderer/src/components/layout/`;
Main: `src/main/services/workspace/`, `src/main/ipc/workspace.ipc.ts`.

| UI element / slot                               | Implementation                                                    | Notes                                                                                                                                                             |
| ----------------------------------------------- | ----------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 4 vùng: Sessions / Chat / Explorer / Code panel | `components/layout/WorkspaceLayout.tsx` + `useWorkspaceLayout.ts` | Explorer nằm ngay cạnh code panel; Session/Explorer/Code kéo được; Session và code panel ẩn/hiện được; cửa sổ hẹp code panel thành overlay                        |
| Divider Session/Explorer/Code                   | `PanelSplitter` (`orientation="vertical"`)                        | Chuột + bàn phím (trái/phải, Home/End), role separator; vạch code panel đảo chiều (`invert`) để panel bám con trỏ                                                 |
| Bề rộng panel                                   | `useWorkspaceLayout.ts`                                           | Session 240–420px, Explorer 200–360px, Code 340–680px, bước phím 16px                                                                                             |
| Explorer header + menu workspace                | `WorkspaceExplorer.tsx`, `useWorkspaceExplorer.ts`                | Mở thư mục khác, recents, refresh, toggle ẩn, đóng; empty state có nút chọn thư mục                                                                               |
| Recents (unavailable + removable)               | `RecentWorkspaceList.tsx`                                         | Mục không khả dụng bị disable, có nút xóa; chỉ hiển thị nhãn `displayPath`                                                                                        |
| File tree lazy + ARIA                           | `FileTree.tsx`, `useFileTree.ts`                                  | role tree/treeitem, aria-level/setsize/posinset/expanded/selected, roving tabindex; phím Up/Down/Left/Right/Home/End/Enter/Space                                  |
| Tree icons/states                               | `FileTree.tsx`, `workspace.constants.ts`                          | Icon theo loại/extension; ignored mờ; link ngoài có ổ khóa + tooltip; loading/error+retry/empty/truncated                                                         |
| Tab bar                                         | `FileTabs.tsx`, `useWorkspaceTabs.ts`                             | ARIA tabs, cuộn ngang, Left/Right/Home/End/Delete, đóng giữa chuột; tab trùng tên thêm thư mục cha                                                                |
| Code viewer                                     | `CodePanel.tsx`, `FileViewer.tsx`, `useFileViewer.ts`             | Chỉ đọc; gutter `aria-hidden` + không chọn; không wrap; `font-mono`; highlight theme theo nền (sáng/tối) dùng chung F7 (`shared/services/highlighter.service.ts`) |
| Banner                                          | `CodePanel.tsx`                                                   | Partial view, changed on disk + Tải lại, deleted; lỗi tải kèm Thử lại                                                                                             |
| Placeholder                                     | `CodePanel.tsx`                                                   | Binary, unsupported-encoding, loading, chưa mở tệp                                                                                                                |
| Copy button                                     | `FileViewer.tsx` + `shared/hooks/useCopyToClipboard`              | Nhãn "Sao chép nội dung" (design "Copy"); chép text đang có, không clipboard IPC                                                                                  |
| File > 1.500 dòng                               | `FileViewer.tsx`                                                  | Windowing dòng cố định, có nút copy toàn bộ text đang có; native find/selection chỉ trên dòng đã render                                                           |
| Status bar                                      | `WorkspaceStatusBar.tsx`, `useWorkspaceStatusBar.ts`              | Branch (`GitBranch`), số tệp, ngôn ngữ · encoding · line ending · số dòng; item không có dữ liệu bị bỏ                                                            |
| Menu File mở/đóng workspace                     | `main/app/menu.ts`, `main/index.ts`                               | "Mở thư mục làm việc…" `CmdOrCtrl+O` (không thêm command id F8), "Đóng thư mục làm việc"                                                                          |
| IPC/preload                                     | `main/ipc/workspace.ipc.ts`, `preload/workspace.bridge.ts`        | 10 invoke + 1 event `workspace:changed`; token bắt buộc trên request file                                                                                         |

### F9 decisions visible in the UI

- **D1**: root bị từ chối (filesystem/home/UNC/userData/system/`.git`) hiện lỗi chung tiếng Việt, không
  chọn gì.
- **D2/D3**: token đổi mỗi lần mở; Renderer chỉ thấy `name` + `displayPath` đã rút gọn/làm sạch
  (ngoài home hiện `…/hai-đoạn-cuối`, không đưa đường dẫn tuyệt đối vào DOM).
- **D4**: không watcher; refresh thủ công + kiểm tra khi focus cửa sổ (debounce 400ms); banner
  changed/deleted.
- **D5**: ẩn dotfile/ignored mặc định; toggle "Hiện tệp ẩn và bị bỏ qua"; `.git` luôn bị ẩn.
- **D6**: link ra ngoài bị khoá (icon ổ khóa + tooltip); junction Windows được xử lý như link.
- **D7**: giới hạn: 1.000 entry/thư mục, 1 MiB full / 256 KiB preview, tối đa 8 tab, cache 12 nội
  dung, dòng > 2.000 ký tự hiện marker "dòng quá dài".
- **D8**: text UTF-8/UTF-8 BOM/UTF-16LE/BE; binary/unsupported có placeholder; status bar hiện
  encoding/line ending/line count.
- **D9**: branch chỉ đọc `<root>/.git/HEAD` (không chạy git); branch rỗng/không hợp lệ bị bỏ.
- **D10**: số tệp hiển thị `N tệp` hoặc `N+ tệp`; walk có cap/thời gian, hủy khi đổi workspace.
- **D11**: khôi phục workspace cuối khi startup nếu còn hợp lệ; recents vẫn giữ mục unavailable.
- **D12**: bố cục Session | Chat | Explorer | Code panel (Explorer cạnh code panel); ngưỡng overlay =
  240 + 420 + 200 + 340 + 3×8 = 1.224px (cửa sổ tối thiểu F8 960px dùng overlay).
- **D12 (bổ sung)**: click một tệp trong Explorer luôn mở lại code panel nếu panel đang bị ẩn thủ
  công; trạng thái ẩn/hiện code panel nằm trong workspace store.
- **D13**: tab LRU khi vượt 8; đóng tab focus neighbor; tab trùng tên có thư mục cha.
- **D14**: viewer chỉ text token; file > 1.500 dòng windowed; copy chép text hiện có (với file bị
  cắt preview, chỉ phần preview — không đọc vượt cap).
- **D15**: status bar không có git modification badge (phần "M" của design nằm ngoài F9).
- **D16**: menu workspace đầy đủ; empty state có primary button + recents.
- **D17**: menu File dùng `buildMenuTemplate`, callback chạy hoàn toàn ở Main; `CmdOrCtrl+O` không
  trùng `APP_COMMAND_SHORTCUTS`.
- **D18**: mã lỗi mới trong `shared/types/result.ts`; câu chữ ở
  `shared/constants/workspace.constants.ts` + `features/workspace/workspace.constants.ts`.

### F9 deviations / known limits

| Mục                                    | Thực tế                                                                           |
| -------------------------------------- | --------------------------------------------------------------------------------- |
| `.gitignore` / git status/diff/M badge | Không hỗ trợ; chỉ branch từ `.git/HEAD`                                           |
| Watcher                                | Không có; refresh/focus                                                           |
| Copy với file preview                  | Chỉ chép phần đã đọc (cap 256 KiB), không đọc thêm file                           |
| Display path                           | Ngoài home chỉ hiện hai đoạn cuối với `…/` để tránh đường dẫn tuyệt đối trong DOM |
| Layout sizes/tabs persistence          | Không lưu; tab/cache chỉ trong bộ nhớ                                             |
| Worktree/submodule `.git` file         | Không có branch                                                                   |
| Legacy encodings                       | Không đoán; trả unsupported-encoding                                              |

## F10 — File context in chat (attachments) mapping

Design gốc (`workspace.png`, `setting.png`) **không có** UI cho tệp đính kèm/duyệt dòng/khu vực riêng
tư; các phần dưới đây được thiết kế mới theo ngôn ngữDog (token màu surface/outline/primary/
secondary/warning/error, `rounded-card`/`rounded-control`, typography `text-label-sm`/`text-body-md`/
`text-mono-sm`) → xem đây là **design gaps** cần người duyệt xác nhận.

| Khu vực (slot)                | Thực tế F10                                                                                                                                                                                                                                                                                                                                                                                              | File chính                                                                                  |
| ----------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| Composer — phía trên textarea | Danh sách chip (`role=list` có `aria-label`): icon tệp, tên (tooltip đường dẫn tương đối), dải dòng, "~N token (ước tính)", badge cảnh báo "đã che N giá trị", nút "Xem nội dung sẽ gửi", nút bỏ (X). Dòng tóm tắt "N tệp · ~X token (ước tính)" + cảnh báo gần giới hạn. Trạng thái chờ khi hộp thoại consent native đang mở.                                                                           | `features/chat/components/AttachmentArea.tsx`, `ChatComposer.tsx`                           |
| Preview dialog                | Dialog design-system: tiêu đề "Nội dung sẽ gửi", đường dẫn + tên, dải dòng/kích thước/~token, tóm tắt che theo loại, vùng `<pre>` monospace chỉ đọc focus được với marker `[REDACTED:TYPE]` được tô nổi bật, ghi chú best-effort + trỏ điều khoản NVIDIA, nút "Đóng". Văn bản bị cắt tối đa 64 KiB đầu và ghi rõ kích thước đầy đủ.                                                                      | `features/chat/components/AttachmentPreviewDialog.tsx`                                      |
| Code panel toolbar            | Hai nút "Đính kèm tệp" / "Đính kèm dòng đã chọn" ở header panel; bị khóa kèm `title` giải thích khi chưa chọn workspace/chưa có session/chưa mở tệp/tệp binary/không hỗ trợ/chạm giới hạn/chưa chọn dòng.                                                                                                                                                                                                | `features/workspace/components/CodePanel.tsx`                                               |
| Viewer gutter + range popover | Gutter số dòng là nút `aria-label="Dòng N"`, `aria-pressed`; click chọn dòng, Shift+click mở rộng, click lại dòng đơn để bỏ; dòng đã chọn tô `bg-accent`; vùng chọn/copy văn bản mã không bị ảnh hưởng. Toolbar viewer có "Chọn dải dòng" mở popover `role=dialog` với hai input số (Từ dòng/Đến dòng), validate theo tổng số dòng, lỗi `role=alert`, nút "Áp dụng"/"Hủy", Esc đóng, tự focus input đầu. | `features/workspace/components/FileViewer.tsx`, `store/workspace.store.ts`                  |
| Explorer tree item            | Nút mũi kẹp "Đính kèm <tên> vào chat" hiện khi hover/focus bàn phím (không hiện cho thư mục/entry không truy cập được); disabled kèm giải thích khi thiếu workspace/session/giới hạn.                                                                                                                                                                                                                    | `features/workspace/components/FileTree.tsx`, `features/chat/hooks/useAttachmentActions.ts` |
| Message chips (user)          | Dưới bubble người dùng: chip tệp (icon, tên plain text, dải dòng, badge đã che, kích thước). Bấm chip mở tệp trong panel mã nếu `workspaceId` trùng workspace hiện tại; workspace khác → span không tương tác kèm tooltip giải thích. Hành động "Đính kèm lại / gửi lại". Lỗi retry thiếu snapshot hiện banner lỗi + nút hành động tương ứng.                                                            | `features/chat/components/ChatMessage.tsx`, `MessageList.tsx`                               |
| Settings — Quyền riêng tư     | Section "Quyền riêng tư và tệp đính kèm" (icon ShieldCheck) đặt sau "Cấu hình giao diện cơ bản": trạng thái đồng ý + ngày giờ, nút "Đặt lại đồng ý" mở xác nhận hai bước, giải thích tĩnh về chặn/che best-effort và lời trỏ tới điều khoản NVIDIA (không có khẳng định chính sách dữ liệu).                                                                                                             | `features/settings/components/PrivacySection.tsx`, `SettingsPage.tsx`                       |

### F10 deviations / known limits

| Mục                                  | Thực tế                                                                                  |
| ------------------------------------ | ---------------------------------------------------------------------------------------- |
| Ảnh design cho attachments           | Không có; UI mới theo token, chưa so sánh ảnh chụp hai theme với design                  |
| Token                                | Chỉ là ước tính `~ceil(chars/4)`; không có tokenizer thật                                |
| Preview văn bản dài                  | Chỉ hiển thị tối đa 64 KiB đầu + tổng kích thước; văn bản gửi vẫn đầy đủ                 |
| Tóm tắt che theo từng loại           | Metadata chỉ lưu tổng `count` + danh sách `types` (không có count riêng từng loại)       |
| Gutter selection với file cửa sổ hoá | Chọn theo số dòng, không phụ thuộc DOM text selection; dòng ngoài vùng cuộn vẫn giữ chọn |
| Theme                                | Dùng token nên hỗ trợ cả sáng/Navy; chưa chụp đối chiếu thủ công                         |
