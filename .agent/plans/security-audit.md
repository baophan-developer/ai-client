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
