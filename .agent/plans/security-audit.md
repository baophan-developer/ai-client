# Security Audit — MintCode Agent (F8)

> Phạm vi: toàn bộ code F0–F7 sau khi F8 hoàn tất. Nguồn: đọc trực tiếp source tại thời điểm audit
> (không dựa vào plan). Electron `44.7.2`, `electron-vite 6`, `npm audit` chạy trong repo.

## 1. IPC inventory

Mọi kênh nằm ở `src/main/ipc/channels.ts` (một nguồn duy nhất, dùng bởi Main + Preload). Mọi handler
`ipcMain.handle` đều gọi `assertTrustedSender` (kiểm tra `senderFrame.url` bắt đầu `file://` hoặc
`http://localhost:`) và validate payload bằng Zod, trừ hai trường hợp ghi rõ bên dưới.

| Kênh                      | Chiều      | Handler              | Schema payload                                                 | Sender check                      | Trả về                  | Mã lỗi                                                                      |
| ------------------------- | ---------- | -------------------- | -------------------------------------------------------------- | --------------------------------- | ----------------------- | --------------------------------------------------------------------------- |
| `credentials:set`         | R→M invoke | `credential.ipc.ts`  | `credentialsSetRequestSchema`                                  | có                                | `CredentialStatus`      | `INVALID_INPUT`, `SECURE_STORAGE_UNAVAILABLE`, `STORAGE_FAILURE`, `UNKNOWN` |
| `credentials:status`      | R→M invoke | `credential.ipc.ts`  | không payload                                                  | có                                | `CredentialStatus`      | `INVALID_INPUT`, `UNKNOWN`                                                  |
| `credentials:clear`       | R→M invoke | `credential.ipc.ts`  | không payload                                                  | có                                | `CredentialStatus`      | `INVALID_INPUT`, `UNKNOWN`                                                  |
| `chat:send`               | R→M invoke | `ai.ipc.ts`          | `chatSendRequestSchema`                                        | có                                | `ChatSendResult`        | lỗi NVIDIA chuẩn hóa                                                        |
| `connection:check`        | R→M invoke | `ai.ipc.ts`          | không payload                                                  | có                                | `ConnectionCheckReport` | lỗi NVIDIA chuẩn hóa                                                        |
| `preferences:get`         | R→M invoke | `settings.ipc.ts`    | không payload                                                  | có                                | `PreferencesData`       | `STORAGE_*`                                                                 |
| `preferences:set`         | R→M invoke | `settings.ipc.ts`    | `preferencesPatchSchema`                                       | có                                | `PreferencesData`       | `INVALID_INPUT`, `STORAGE_*`                                                |
| `storage:status`          | R→M invoke | `storage.ipc.ts`     | không payload                                                  | có                                | `StorageStatus`         | `UNKNOWN`                                                                   |
| `storage:dismissNotice`   | R→M invoke | `storage.ipc.ts`     | `storageDismissRequestSchema`                                  | có                                | `void`                  | `INVALID_INPUT`                                                             |
| `sessions:list`           | R→M invoke | `session.ipc.ts`     | không payload                                                  | có                                | `SessionsListData`      | `UNKNOWN`                                                                   |
| `sessions:create`         | R→M invoke | `session.ipc.ts`     | không payload                                                  | có                                | `SessionMutationData`   | `SESSION_LIMIT_REACHED`, `STORAGE_*`                                        |
| `sessions:rename`         | R→M invoke | `session.ipc.ts`     | `sessionRenameRequestSchema`                                   | có                                | `SessionMutationData`   | `INVALID_INPUT`, `INVALID_TITLE`, `SESSION_NOT_FOUND`                       |
| `sessions:delete`         | R→M invoke | `session.ipc.ts`     | `sessionIdRequestSchema`                                       | có                                | `SessionDeleteData`     | `INVALID_INPUT`, `STORAGE_*`                                                |
| `sessions:get`            | R→M invoke | `session.ipc.ts`     | `sessionIdRequestSchema`                                       | có                                | `SessionGetData`        | `INVALID_INPUT`, `SESSION_NOT_FOUND`                                        |
| `chat:submit`             | R→M invoke | `chat.ipc.ts`        | `chatSubmitRequestSchema`                                      | có                                | `ChatSubmitData`        | `SESSION_BUSY`, `STORAGE_*`, `NOT_CONFIGURED`                               |
| `chat:abort`              | R→M invoke | `chat.ipc.ts`        | `chatSessionRequestSchema`                                     | có                                | `ChatAbortData`         | `INVALID_INPUT`                                                             |
| `chat:retry`              | R→M invoke | `chat.ipc.ts`        | `chatSessionRequestSchema`                                     | có                                | `ChatRetryData`         | `NOTHING_TO_RETRY`, `SESSION_BUSY`                                          |
| `chat:get-active`         | R→M invoke | `chat.ipc.ts`        | không payload                                                  | có                                | `ChatGetActiveData`     | `UNKNOWN`                                                                   |
| `external:open`           | R→M invoke | `external.ipc.ts`    | `externalOpenRequestSchema` (strict)                           | có                                | `{ opened }`            | `INVALID_URL`, `URL_SCHEME_NOT_ALLOWED`, `EXTERNAL_OPEN_FAILED`             |
| `diagnostics:report`      | R→M invoke | `diagnostics.ipc.ts` | `diagnosticsReportSchema` (strict)                             | có                                | `{ accepted }`          | `INVALID_INPUT`                                                             |
| `sessions:changed`        | M→R event  | `session.ipc.ts`     | `sessionsChangedEventSchema` (validate trước khi phát)         | broadcast tới mọi cửa sổ còn sống | metadata index          | —                                                                           |
| `chat:stream:event`       | M→R event  | `chat.ipc.ts`        | `ChatStreamEvent` (guard ở Preload)                            | chỉ webContents đã mở stream      | stream event            | —                                                                           |
| `app:command`             | M→R event  | `app/commands.ts`    | `{ id }` trong allowlist; Preload lọc lại và chỉ giao `{ id }` | chỉ cửa sổ đang focus             | lệnh menu               | —                                                                           |
| `workspace:getCurrent`    | R→M invoke | `workspace.ipc.ts`   | không payload                                                  | có                                | `WorkspaceCurrentData`  | `UNKNOWN`                                                                   |
| `workspace:select`        | R→M invoke | `workspace.ipc.ts`   | không payload (dialog native ở Main)                           | có                                | `WorkspaceSelectData`   | `WORKSPACE_INVALID`, `UNKNOWN`                                              |
| `workspace:openRecent`    | R→M invoke | `workspace.ipc.ts`   | `workspaceIdRequestSchema` (strict)                            | có                                | `WorkspaceOpenedData`   | `INVALID_INPUT`, `WORKSPACE_UNAVAILABLE`, `WORKSPACE_INVALID`               |
| `workspace:close`         | R→M invoke | `workspace.ipc.ts`   | không payload                                                  | có                                | `{}`                    | `UNKNOWN`                                                                   |
| `workspace:listRecent`    | R→M invoke | `workspace.ipc.ts`   | không payload                                                  | có                                | `WorkspaceRecentData`   | `UNKNOWN`                                                                   |
| `workspace:removeRecent`  | R→M invoke | `workspace.ipc.ts`   | `workspaceIdRequestSchema` (strict)                            | có                                | `{}`                    | `INVALID_INPUT`                                                             |
| `workspace:listDirectory` | R→M invoke | `workspace.ipc.ts`   | `listDirectoryRequestSchema` (strict)                          | có                                | `ListDirectoryData`     | `PATH_*`, `NOT_A_DIRECTORY`, `PERMISSION_DENIED`, `WORKSPACE_*`             |
| `workspace:readFile`      | R→M invoke | `workspace.ipc.ts`   | `readFileRequestSchema` (strict)                               | có                                | `FileContent`           | `PATH_*`, `NOT_A_FILE`, `READ_FAILED`, `PERMISSION_DENIED`, `WORKSPACE_*`   |
| `workspace:checkFiles`    | R→M invoke | `workspace.ipc.ts`   | `checkFilesRequestSchema` (strict, tối đa 50 file)             | có                                | `CheckFilesData`        | `INVALID_INPUT`, `PATH_*`, `WORKSPACE_*`                                    |
| `workspace:getStatus`     | R→M invoke | `workspace.ipc.ts`   | `getStatusRequestSchema` (strict)                              | có                                | `WorkspaceStatus`       | `PATH_*`, `WORKSPACE_*`                                                     |
| `workspace:changed`       | M→R event  | `workspace.ipc.ts`   | `workspaceChangedEventSchema` (validate trước khi phát)        | broadcast tới mọi cửa sổ còn sống | `WorkspaceInfo \| null` | —                                                                           |

Đã **bỏ** (A7): `ai:stream:start`, `ai:stream:abort`, `ai:stream:event` cùng Preload `stream.*`, store
/service/hook Renderer của F3. Không còn nơi nào trong Renderer gọi `window.api.stream`.

### Ghi chú

- `chat:get-active` và `credentials:status` không có payload nên không cần schema; sender check vẫn có.
- `app:command` là kênh DUY NHẤT Main → Renderer ngoài hai kênh sự kiện đã có; không có invoke ngược.

## 2. Preload inventory

`src/preload/index.ts` expose đúng một object `window.api` qua `contextBridge`; không expose
`ipcRenderer`, không có `invoke(channel, …)`, không rò `IpcRendererEvent`.

| Namespace     | Method                                                                                                                                           | Kênh                                               |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------- |
| `commands`    | `onCommand(cb) → unsubscribe`                                                                                                                    | `app:command` (guard allowlist, chỉ giao `{ id }`) |
| `diagnostics` | `report({ kind, errorId })`                                                                                                                      | `diagnostics:report`                               |
| `external`    | `open({ url })`                                                                                                                                  | `external:open`                                    |
| `credentials` | `set(apiKey)`, `getStatus()`, `clear()`                                                                                                          | `credentials:*`                                    |
| `chat`        | `send`, `submit`, `abort`, `retry`, `getActive`, `onEvent`                                                                                       | `chat:*`, `chat:stream:event`                      |
| `connection`  | `check()`                                                                                                                                        | `connection:check`                                 |
| `preferences` | `get()`, `set(patch)`                                                                                                                            | `preferences:*`                                    |
| `storage`     | `getStatus()`, `dismissNotice(ids)`                                                                                                              | `storage:*`                                        |
| `sessions`    | `list`, `create`, `rename`, `delete`, `get`, `onChanged`                                                                                         | `sessions:*`                                       |
| `workspace`   | `getCurrent`, `select`, `openRecent`, `close`, `listRecent`, `removeRecent`, `listDirectory`, `readFile`, `checkFiles`, `getStatus`, `onChanged` | `workspace:*`                                      |

Unsubscribe dùng `createIpcEventSubscription` (một wrapper/callback, gỡ đúng listener, chống đăng ký
trùng). `tests/unit/app.preload.test.ts` giữ allowlist chính xác của bề mặt này.

## 3. Electron configuration audit

`src/main/app/window.ts`:

- `contextIsolation: true`, `sandbox: true`, `nodeIntegration: false`,
  `nodeIntegrationInWorker: false`, `nodeIntegrationInSubFrames: false`, `webSecurity: true`,
  `allowRunningInsecureContent: false`, `webviewTag: false`, `experimentalFeatures: false`.
- `setWindowOpenHandler(() => ({ action: 'deny' }))` — **không còn mở link https tự động** như F0
  (F8 siết lại; mọi liên kết từ nội dung AI đã đi qua `external:open` của F7).
- `will-navigate`, `will-redirect`, `will-attach-webview` đều `preventDefault`.
- `session.setPermissionRequestHandler` / `setPermissionCheckHandler`: chỉ cho
  `clipboard-sanitized-write` (nút sao chép mã F7); mọi quyền khác bị từ chối.
  `setDevicePermissionHandler(() => false)`.
- CSP giữ nguyên trong `src/renderer/index.html`:
  `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:`.
  Không có `unsafe-eval`, không wildcard, không nguồn remote. Guard: `tests/unit/csp.test.ts`.
- Production nạp `file://…/renderer/index.html`; dev nạp `ELECTRON_RENDERER_URL` (localhost).
  Không có custom protocol, không có webview.

## 4. Secrets audit

- API Key: chỉ Renderer gửi MỘT lần qua `credentials:set`; Main mã hóa bằng `safeStorage` và ghi
  `credentials.bin`. Không handler nào trả key (kể cả dạng che/độ dài).
- Không có key trong log (`logger` chỉ nhận kind/code/id/số lượng; `errorKindOf` chỉ trả tên lỗi),
  trong session JSON, preferences, `window-state.json`, menu, dialog About hay diagnostics.
- Sentinel tests: `tests/unit/error-handling.test.ts`, `tests/unit/logging.test.ts`,
  `tests/unit/diagnostics.ipc.test.ts` (không có message/secret trong output).
- Renderer không có Node/Electron API; `contextBridge` chỉ expose các method ở mục 2.

## 5. Data at rest

| File (dưới `userData`)      | Nội dung                                           | Mã hóa                                              | Quyền                        |
| --------------------------- | -------------------------------------------------- | --------------------------------------------------- | ---------------------------- |
| `credentials.bin`           | API Key                                            | **có** (`safeStorage`, OS keychain/DPAPI/libsecret) | `0600` (best effort)         |
| `data/sessions/<uuid>.json` | Session + tin nhắn + reasoning                     | không                                               | thư mục `0700` (best effort) |
| `data/sessions/index.json`  | Metadata session                                   | không                                               | như trên                     |
| `data/preferences.json`     | theme + generation settings                        | không                                               | như trên                     |
| `data/quarantine/`          | file hỏng (không chứa key)                         | không                                               | như trên                     |
| `data/workspaces.json`      | workspace gần đây (đường dẫn tuyệt đối chỉ ở Main) | không                                               | như trên                     |
| `window-state.json`         | bounds + maximize                                  | không                                               | mặc định OS                  |
| `logs/main*.log`            | kind/code/id/số lượng                              | không (không có nội dung người dùng)                | `0600` (best effort)         |

**Rủi ro còn lại:** chat là JSON thuần trên đĩa; ai đọc được `userData` sẽ đọc được nội dung chat.
Đây là quyết định của F4 (không thêm mã hóa at-rest trong F8).

## 6. Dependency audit

`npm audit` (tại thời điểm F8):

- **Runtime:**
    - `electron@44.7.2` — high: “Mitigation for compromised eMudhra intermediate certificates”
      (GHSA-jr5w-w6x2-84p9). Ảnh hưởng cả `@electron-toolkit/preload` và `@electron-toolkit/utils`
      vì phụ thuộc electron. Cần cập nhật Electron khi có bản vá; không tự nâng trong F8.
    - `katex@0.16.47` (transitive, dùng bởi `rehype-katex`/`remark-math`) — low: “Existing prototype
      pollution can bypass trust restrictions” (GHSA-238p-pmpm-9mq7). **Không có fix**. F7 đã đặt
      `trust: false`, `maxExpand/maxSize`; CSP chặn thực thi mã. Vẫn ghi nhận là rủi ro tồn tại.
- **Dev-only:** chuỗi `electron-builder`/`app-builder-lib`/`tar`/`glob`/`minimatch`/`node-gyp` có
  advisory (tar cao). Chỉ dùng khi build/package, không nằm trong app runtime.
- Không có `npm audit fix` tự động: advisory của Electron/KaTeX cần nâng version có chủ đích.

## 7. Guard tests (chống thay đổi bề mặt ngoài ý muốn)

| Guard                                                                                                            | File                                                                                                                  |
| ---------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| Danh sách kênh IPC chính xác, không còn `ai:stream:*`, tên kênh hợp lệ/không trùng                               | `tests/unit/ipc.allowlist.test.ts`                                                                                    |
| Bề mặt Preload chính xác theo namespace/method, không có `stream`, command chỉ giao `{ id }`                     | `tests/unit/app.preload.test.ts`                                                                                      |
| `webPreferences` hardening + chặn navigation/window + permission allowlist tối thiểu                             | `tests/unit/window.security.test.ts`                                                                                  |
| CSP đúng chuỗi đã duyệt, không `unsafe-eval`/wildcard/remote                                                     | `tests/unit/csp.test.ts`                                                                                              |
| Menu: item/role/accelerator, Reload/DevTools chỉ dev, command id allowlist                                       | `tests/unit/menu.test.ts`, `tests/unit/app.commands.test.ts`                                                          |
| Log/diagnostics không chứa sentinel, rotation/retention                                                          | `tests/unit/logging.test.ts`, `tests/unit/diagnostics.ipc.test.ts`                                                    |
| Không `dangerouslySetInnerHTML`/`innerHTML`/`rehype-raw` (F7)                                                    | `tests/unit/renderer.security-guards.test.ts`                                                                         |
| Workspace filesystem modules không gọi API ghi/xóa/chmod/child_process; Renderer workspace không render HTML thô | `tests/unit/workspace.security-guards.test.ts`                                                                        |
| Workspace IPC/preload allowlist, sender + payload validation, event broadcast                                    | `tests/unit/ipc.allowlist.test.ts`, `tests/integration/workspace.ipc.test.ts`, `tests/unit/workspace.preload.test.ts` |

## 9. F9 — Workspace/Explorer (read-only) audit

- **Đường dẫn**: mọi truy cập file đi qua `path-confinement.ts` (không import Electron):
  validate đường dẫn tương đối trước khi chạm đĩa (chặn `..`, `/`, `\`, ổ đĩa, UNC, ADS, tên
  dành riêng Windows, điều khiển/NUL, độ dài/độ sâu), `realpath` rồi kiểm tra containment theo
  biên thư mục, chặn `.git` và cây `userData` kể cả qua liên kết.
- **TOCTOU**: mở file chỉ đọc → `fstat` → đối chiếu `dev/ino` (nếu có) và `realpath` lại; lệch thì
  fail closed. Đây là giảm thiểu best-effort, không loại bỏ hoàn toàn race trên hệ thống file.
- **Không ghi/không lệnh**: các module đọc workspace không dùng API ghi/xóa/chmod hay
  `child_process`; không có watcher; không chạy `git`; chỉ đọc đúng `.git/HEAD` tại root (tối đa
  256 byte, không theo symlink) để lấy branch.
- **Dữ liệu gửi Renderer**: chỉ `WorkspaceInfo` đã làm sạch (`name`, `displayPath` không phải đường
  dẫn tuyệt đối), entry cây, nội dung file qua `readFile` có cap (1 MiB full / 256 KiB preview), và
  trạng thái branch/số file. Lỗi chỉ là mã + câu tiếng Việt an toàn.
- **Log**: chỉ mã/số lượng/kích thước; test sentinel xác nhận không có đường dẫn, tên file hay nội
  dung file trong log (`tests/unit/workspace.service.test.ts`).
- **Electron/CSP**: không đổi `webPreferences`, permission handler hay CSP; không thêm dependency;
  không expose Node/Electron API cho Renderer.
- **Rủi ro còn lại**: Renderer bị xâm chiếm vẫn có thể đọc mọi file **trong workspace** mà nó mở
  được theo token hiện tại (đúng phạm vi F9) và hiển thị chúng; file quá lớn chỉ thấy preview;
  thư mục bị xóa/ngắt kết nối trả `WORKSPACE_UNAVAILABLE`; watcher không có nên cập nhật phụ thuộc
  focus/làm mới thủ công. Không hỗ trợ UNC, legacy encoding, `.gitignore`, worktree `.git` file hay
  git status.

## 8. Kết luận

Không phát hiện kênh IPC nào thiếu sender check hoặc schema (hai kênh không payload là hợp lệ). Bề mặt
Preload đã giảm (bỏ `stream.*`), thêm đúng một subscription lệnh và một báo lỗi tối thiểu. Các thay
đổi hardening so với F0: `setWindowOpenHandler` deny tuyệt đối (bỏ openExternal https), thêm chặn
`will-redirect`/`will-attach-webview` và permission handler. Rủi ro còn lại: chat không mã hóa,
advisory Electron/KaTeX chưa có fix, và build chưa ký (xem RELEASING.md).

## 9. Cập nhật F10 — File context in chat (attachments, redaction, consent)

### 9.1 IPC inventory thêm đúng 5 kênh

| Kênh                           | Chiều      | Handler              | Schema payload (strict)                                      | Sender check | Trả về                          | Mã lỗi                                                                                       |
| ------------------------------ | ---------- | -------------------- | ------------------------------------------------------------ | ------------ | ------------------------------- | -------------------------------------------------------------------------------------------- |
| `attachments:prepare`          | R→M invoke | `attachments.ipc.ts` | `attachmentPrepareRequestSchema` (`token`, `path`, `range?`) | có           | `{ attachment: AttachmentMeta }` | `INVALID_INPUT`, `ATTACHMENT_*`, `PATH_*`, `WORKSPACE_*`, `UNKNOWN`                          |
| `attachments:getPreview`       | R→M invoke | `attachments.ipc.ts` | `attachmentIdRequestSchema` (`id` UUID)                      | có           | `{ text, meta, truncated }`     | `INVALID_INPUT`, `ATTACHMENT_NOT_FOUND`, `WORKSPACE_CHANGED`, `UNKNOWN`                      |
| `attachments:discard`          | R→M invoke | `attachments.ipc.ts` | `attachmentIdRequestSchema` (`id` UUID)                      | có           | `{}`                            | `INVALID_INPUT`, `UNKNOWN`                                                                   |
| `attachments:getConsentStatus` | R→M invoke | `attachments.ipc.ts` | không payload                                                | có           | `AttachmentConsentStatus`       | `INVALID_INPUT`, `UNKNOWN`                                                                   |
| `attachments:resetConsent`     | R→M invoke | `attachments.ipc.ts` | không payload                                                | có           | `{}`                            | `INVALID_INPUT`, `STORAGE_READ_ONLY`, `STORAGE_WRITE_FAILED`, `UNKNOWN`                      |

`chat:submit` giữ nguyên kênh nhưng `chatSubmitRequestSchema` nhận thêm field tùy chọn
`attachmentIds: string[]` (tối đa 8 UUID, không trùng, strict). Không có kênh nào để Renderer cấp
consent hay gửi nội dung/đường dẫn tuyệt đối. `tests/unit/ipc.allowlist.test.ts` và
`tests/unit/app.preload.test.ts` đã cập nhật có chủ đích.

### 9.2 Preload inventory thêm đúng namespace `attachments` (5 method)

| Namespace     | Method thêm                                                                                      | Kênh                                                                    |
| ------------- | ------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------- |
| `attachments` | `prepare(request)`, `getPreview({id})`, `discard({id})`, `getConsentStatus()`, `resetConsent()` | `attachments:prepare/getPreview/discard/getConsentStatus/resetConsent` |

`chat.submit(request)` được truyền thêm `attachmentIds` nhưng không thêm method `chat` nào. Không thêm
subscription/event; Preload vẫn không import runtime `zod`/schema. Guard:
`tests/integration/attachments.ipc.test.ts`, `tests/unit/attachments.security-guards.test.ts`.

### 9.3 Bảo mật đã triển khai

- **Confinement**: mọi lần `attachments.prepare` đi qua token workspace F9 và `resolveInWorkspace`/
  `readWorkspaceFile` (mở handle đọc + fstat + realpath); service kiểm tra lại chính sách tệp nhạy
  cảm TRƯỚC khi đọc. Token/id gắn cửa sổ (`event.sender.id`) + workspace; id cửa sổ khác/không còn là
  `ATTACHMENT_NOT_FOUND`, workspace đổi là `WORKSPACE_CHANGED`. Workspace đổi/đóng, cửa sổ đóng, thoát
  app đều xóa pending + snapshot.
- **Chính sách tệp nhạy cảm** (`sensitive-path.policy.ts`, thuần, không override): BLOCK như README
  §Tệp đính kèm + SCAN-ALWAYS cho `.env.*` mẫu, CI/config/JSON/YAML/TOML/INI/docker-compose. Lỗi chỉ
  là `ATTACHMENT_BLOCKED_SENSITIVE` với câu category-only.
- **Quét/che secret** (`secret.scanner.ts`, thuần, heuristic): PEM private key (chặn cả tệp), AWS,
  GitHub, Slack, Google, Stripe live, JWT, Authorization header, URL credentials, `nvapi-` (UNVERIFIED),
  generic assignment + entropy trong ngữ cảnh tên giống secret. Giới hạn dòng 4096 ký tự + ngân sách
  250 ms + tối đa 5000 finding → hết ngân sách fail closed (`ATTACHMENT_TOO_LARGE`). Redaction chỉ thay
  VALUE bằng `[REDACTED:<TYPE>]`, giữ cấu trúc dòng, gộp chồng lấn xác định, idempotent. Canary thay
  đúng chuỗi API key đang lưu (Main-only `getKeyForMainUse`, không log/cache) bằng
  `[REDACTED:APP_API_KEY]`.
- **Ngân sách** (`ATTACHMENT_LIMITS`): 8 tệp/tin nhắn, 128 KiB/tệp sau che, 256 KiB tổng/tin nhắn,
  2000 dòng/dải, preview 64 KiB, nguồn đọc tối đa 4 MiB, raw selection 512 KiB, pending 32 mục/2 MiB,
  snapshot 32 mục/4 MiB. Không cắt ngầm: vượt là lỗi có gợi ý chọn dải dòng. Token `~ceil(chars/4)`
  là ước tính UNVERIFIED. F2 `MAX_CHAT_MESSAGE_LENGTH` nâng 32.000 → 300.000 và F4
  `maxMessageContentLength` 200.000 → 300.000 để khối tệp tối đa vừa giới hạn (có test cập nhật).
- **Consent**: hộp thoại native `dialog.showMessageBox` gắn cửa sổ gửi, mặc định Hủy; Renderer không
  có kênh cấp consent. Bản ghi `data/attachment-consent.json` (`schemaVersion`, `textVersion`,
  `consentedAt`) dùng F4 atomic/quarantine/migrate; record khác `textVersion` không tính là đồng ý.
  Không giữ khóa session trong lúc mở dialog; kiểm tra lại preconditions + pending + workspace +
  consent sau khi quay lại. Từ chối không lưu/không consume pending. Retry có tệp cũng cần consent hợp
  lệ. Reset xóa record.
- **Snapshot/thử lại**: nội dung đã che chỉ ở RAM Main — pending registry và sent-snapshot cache keyed
  `(sessionId, userMessageId)`, bounded; consume sau khi lưu metadata; xóa theo session, workspace,
  cửa sổ, quit. Không đọc lại file khi gửi/thử lại.
- **Persistence**: F4 `SESSION_SCHEMA_VERSION` 1 → 2 (migration thuần đánh dấu version; v1 fixture
  migrate nguyên dữ liệu; v3 newer read-only). `StoredMessage.attachments?` chỉ metadata
  (`workspaceId,path,name,language,range,totalLines,sentLines,sizeBytes,tokenEstimate,redactions`) —
  strict, tối đa 8, không id/content/contentSha256. Tin nhắn lưu `content` = văn bản người dùng gõ;
  auto-title dùng văn bản gõ. Lượt cũ chỉ gửi ghi chú đường dẫn + dải dòng; tệp hiện tại gửi đầy đủ
  trong một message đã dựng ở Main. Không có nội dung tệp trong chat/preferences/consent/log/cache
  trên đĩa (sentinel tests ở `attachments.service.test.ts`, `chat.service.test.ts`,
  `attachments.consent.test.ts`).
- **Log**: `attachments` log chỉ sự kiện + bytes/sentLines/redaction count/types/duration/category;
  không đường dẫn/tên/nội dung/vị trí finding (test sentinel).
- **Prompt injection**: preamble + delimiter nonce ngẫu nhiên 12 byte (`crypto.randomBytes`), sinh
  lại nếu trùng nội dung tệp/văn bản người dùng, văn bản người dùng LUÔN cuối; đường dẫn header được
  sanitize/escape và service từ chối path không an toàn. Đây chỉ là mitigation, không phải security
  boundary; F11-F13 không được dựa vào nó.
- **Electron/CSP/dependencies**: không đổi `webPreferences`, permission handler, CSP, fuses; không
  thêm dependency; không thêm mạng mới (canary/consent/attachments không gọi mạng). Renderer không
  dùng `dangerouslySetInnerHTML`/`innerHTML` trong UI mới.

### 9.4 Rủi ro còn lại (F10)

- Quét secret là heuristic: có thể bỏ sót secret lạ/định dạng mới và có thể che nhầm; dòng > 4096 ký
  tự không được quét (có đếm). Người dùng phải tự kiểm tra preview.
- Nội dung tệp có thể mang prompt injection; preamble/delimiter không ngăn được mô hình bị thao túng.
- Renderer bị xâm chiếm vẫn có thể gọi `prepare/getPreview` với tệp **không nhạy cảm trong workspace
  hiện tại** (đúng phạm vi người dùng mở) và hiển thị preview; không đọc được key, không tự cấp
  consent, nhưng có thể hiển thị hộp thoại native bất ngờ; người dùng phải đọc trước khi đồng ý.
- Metadata tệp đính kèm + văn bản người dùng vẫn là JSON thuần trong file chat (như chat hiện tại).
- Token là ước tính; giới hạn request body/độ trễ của NVIDIA API là UNVERIFIED; tệp lớn có thể làm
  tăng thời gian chờ (timeout F2/F3 không tự đổi).
- Thử lại sau restart/eviction cần đính kèm lại (đọc lại nội dung mới nhất từ đĩa).
