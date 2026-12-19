# Task: Implement F9 - Workspace and Explorer (Read-Only): Folder Selection, File Tree, Code Viewer with Tabs, Three-Column Layout, Status Bar

## Role

You are a senior full-stack engineer with a security focus on the "NVIDIA AI Agent" project (Electron, React.js, TypeScript). Your job is to IMPLEMENT feature F9 exactly as scoped below, following the project's rules and the approved plans. Do not implement anything outside F9.

F9 is the first feature that lets the Renderer see data from the user's file system. Every path, file name and file content is UNTRUSTED input. The confinement module you build here will be reused by F10-F13 (file context, agent tools, edits, commands), so design it as a standalone, well-tested, injectable module.

## Step 1: Read before writing any code (mandatory)

1. Read `AGENT.md` at the repository root completely.
2. Read in full:
    - `.agent/rules/architecture.md`
    - `.agent/rules/coding-conventions.md`
    - `.agent/rules/security.md`
    - `.agent/rules/testing.md`
    - `.agent/workflows/create-feature.md`
    - `.agent/skills/react-development/SKILL.md`
    - `.agent/skills/component-development/SKILL.md` and `.agent/workflows/create-component.md`
    - `.agent/skills/design-system/SKILL.md`
3. Read the approved plans and reports if they exist:
    - `.agent/plans/plan-1.md` (including "Amendment 1: F9-F14")
    - `.agent/plans/security-audit.md` (workspace confinement, sensitive data policy, IPC inventory proposed for F9)
    - `.agent/plans/plan.md`
    - `.agent/design/layout-design.md` (layout, slots, status bar, F9 rows)
    - `.agent/plans/security-audit.md` (current IPC/preload inventory and guard tests from F8)
    - `.agent/plans/implement-f9.md` (the detailed F9 plan)
    - The final reports of F7 (highlighter and code block contract) and F8 (guard tests, menu/commands, window minimum size, logging/redaction, dev/prod `userData` separation).
4. **Gate**: verify that the amendment has been approved and that its instruction changes are actually APPLIED: `AGENT.md` must no longer forbid Project Context Management for this scope, and `.agent/rules/security.md` must contain the filesystem rules from the security design. If the amendment or the detailed F9 plan is missing or the instruction files were not updated, STOP and tell me. Do not edit `AGENT.md`, `security.md` or `architecture.md` yourself.
5. If any other listed file does not exist, say so explicitly and continue. Do not invent its content.
6. Inspect the repository and verify the current state. Do not assume:
    - F0-F8 and the UI shell are done; run the baseline (`tsc --noEmit`, lint, full tests, build) and report it before changing anything.
    - F4: atomic write primitives, versioned schema/migration framework, quarantine behavior, logging/redaction rules.
    - F7: the syntax highlighter module (lazy shiki, language registry/alias map, size guards, token-to-React rendering, theme handling) and how to reuse it without `innerHTML`. If it is not reusable as is, you may extract a small shared module with a minimal refactor, provided F7 tests remain green and unweakened.
    - F8: exact IPC and preload allowlist guard tests, `buildMenuTemplate`, the minimum window size constant, the single quit sequence, the Electron hardening/CSP, dev/production `userData` separation.
    - The installed Electron/Node versions. Read the official documentation for THESE versions before relying on anything marked "verify" below.
      If a prerequisite is missing in a way that blocks F9, STOP and report exactly what is missing.

## Step 2: Feature scope

### Goal

The user can choose a workspace folder, browse it in a file tree, open files in a read-only code viewer with tabs, and see basic workspace/file information in a status bar, inside the three-column layout from the design (sessions + explorer | chat | code panel). Nothing is written to the workspace, nothing is executed, and no file content is sent anywhere (that is F10).

### In scope

1. **Main: path confinement module** (standalone, injectable `fs`, no Electron imports) with rules in Step 5.
2. **Main: workspace service**: select via native dialog, validate root, current workspace state, recent workspaces (own versioned file), restore the last workspace at startup, close workspace, workspace token.
3. **Main: directory listing and file reading services**: lazy per-directory listing with ignore rules, file reading with size caps, encoding and binary detection, line-ending detection, version tokens, change checks.
4. **Main: workspace status**: current branch from `.git/HEAD`, bounded file count, plus per-file info computed from file reads.
5. **IPC + preload** (contract in Step 4), Zod-validated, sender-validated.
6. **Menu**: two items via F8's `buildMenuTemplate` (open/close workspace), handled directly in Main.
7. **Renderer: workspace store** (workspace, tree state, tabs, cached file contents, status), stale-response protection, bounded memory.
8. **Renderer UI**: three-column layout with resizable/collapsible panels and narrow-window behavior, explorer header and file tree (accessible tree), code panel with tabs and viewer, status bar, empty/loading/error states.
9. **Docs and guards**: update the exact IPC/preload allowlist guard tests deliberately, `security-audit.md` inventories, `ui-design-mapping.md` (F9 rows), README (workspace behavior, limits).
10. Tests per `testing.md`, including a path-confinement abuse suite.

### Out of scope (DO NOT do)

- Any write, create, rename, delete, move or chmod on workspace files (F12). Opening files for write is forbidden in F9 code.
- Sending file content to the API, attachments, tool calling, agent loop (F10, F11), command execution (F13).
- File watchers (decision D4), `.gitignore` parsing, git status/diff badges, running any `git` command, reading anything inside `.git` except the single `HEAD` file as defined in D9.
- Search in files or fuzzy file finder, go-to-line, minimap, code folding, find/replace (the native browser find only), multi-root workspaces, per-workspace sessions.
- Markdown preview, image/PDF/SVG preview, rendering file content as HTML in any form.
- Editing features, drag-and-drop of files/folders into the app, "reveal in file manager" or "open in external editor" actions (they would need `shell` calls).
- New dependencies, loosening the CSP, changing F4 schemas (use a new separate file with its own `schemaVersion`), changes to F1-F8 contracts except the minimal, tested additions listed here.
- The first-run API key popup and other unrelated design elements.

## Step 3: Behavior decisions (apply; list each in the final report)

- **D1 Root validation**: the workspace root must be a directory, accessible, and its canonical real path must NOT be: a filesystem or drive root, the user's home directory itself, a UNC/network path (reject in v1; report), the app's own `userData` directory or any ancestor/descendant of it, or a system directory (maintain a small per-platform deny list in constants; verify the logic on each OS you can run). Rejections return a stable error with a Vietnamese message and select nothing.
- **D2 Identity and tokens**: each workspace entry has a UUID `id` (stable for a canonical path in the recent list); each time a workspace is opened, Main generates a fresh random `workspaceToken`. Every filesystem request carries the token. A request whose token does not match the current workspace is rejected with `WORKSPACE_CHANGED` and does nothing. The Renderer discards responses that arrive for a previous token.
- **D3 What the Renderer sees**: workspace `name` (folder name, sanitized) and a display-only `displayPath` (home directory abbreviated to `~`, length-limited, bidi/control characters neutralized). Absolute paths are never accepted as input from the Renderer and never appear in errors, logs or events. All requests use workspace-relative paths with `/` separators.
- **D4 No watchers**: no recursive or per-file watchers. The tree has a manual refresh action; on window focus (debounced) the Renderer re-lists expanded directories and re-checks open tabs through `checkFiles`; an open tab whose file changed on disk shows a banner "Tệp đã thay đổi trên đĩa" with a "Tải lại" action, and a deleted file shows "Tệp đã bị xóa" (content stays visible as stale).
- **D5 Ignore rules**: built-in constants list (for example `node_modules`, `dist`, `build`, `out`, `coverage`, `.next`, `.nuxt`, `__pycache__`, `.venv`, `venv`, `target`, `.gradle`, `.idea`, `.vscode`? (decide and report), `.DS_Store`, `Thumbs.db`) plus dotfiles/dot-directories are hidden by default and shown when the user turns on "Hiện tệp ẩn và bị bỏ qua". Entries are returned with an `ignored` flag so the Renderer can dim them when shown. `.git` is ALWAYS denied (never listed with children, never readable) even with the toggle on. The toggle is held in the Renderer store (in memory).
- **D6 Symlinks and junctions**: entries that are links are returned with a link kind. Opening or expanding a link is allowed only if its fully resolved target stays inside the workspace's canonical real root; otherwise `accessible: false` and the UI shows "Liên kết ra ngoài thư mục làm việc" without any attempt to follow it. Never follow links when counting files. Verify how the installed Node reports Windows junctions and treat them as links.
- **D7 Limits** (constants with comments): max entries returned per directory (above it: truncated flag), max path length and depth, max tabs, max cached file contents, file size caps: up to `MAX_FULL_VIEW_BYTES` (default 1 MiB) is shown fully; above it only the first `MAX_PREVIEW_BYTES` (default 256 KiB) is read and shown with a "đang hiển thị một phần" banner; the full file is never read beyond the cap. Lines longer than a cap are displayed with a "dòng quá dài" marker and not highlighted.
- **D8 Content classification** (Main decides, per read): `text` (UTF-8, UTF-8 with BOM, UTF-16LE/BE with BOM), `binary` (NUL bytes in the first 8 KiB or other binary heuristics; document the rule), `unsupported-encoding` (not valid UTF-8 and no BOM: do not guess legacy encodings), plus metadata. Decode with `TextDecoder` using fatal mode; handle a multi-byte character cut at the preview boundary correctly (trim to a valid boundary). Detect line endings (`lf | crlf | cr | mixed | none`) and count lines (for a truncated preview report the shown line count and mark it as partial). Language id comes from a constants map by extension and special file names (for example Dockerfile, Makefile) aligned with F7's alias map; unknown means plain text.
- **D9 Branch**: read ONLY `<workspaceRoot>/.git/HEAD` when `.git` is a directory located at the workspace root (symlink-checked, regular file, max 256 bytes). `ref: refs/heads/<name>` gives the branch name; a bare hash gives "detached" plus the first 7 characters; anything else gives no branch. Sanitize the name (length limit, control/bidi/zero-width characters stripped). A `.git` FILE (worktrees/submodules), a workspace that is a subfolder of a repository, and a missing `.git` show no branch. Report these limitations. Never run `git`.
- **D10 File count**: asynchronous, cancellable, bounded walk (entries cap, depth cap, time budget; yields to the event loop between batches), using the same ignore rules, never following links; the result is `{ count, complete }` and the UI shows "N tệp" or "N+ tệp". One walk at a time; a new workspace cancels the previous walk.
- **D11 Startup restore**: restore the last workspace at startup only if its path still passes D1 validation; otherwise show the empty state (the entry stays in the recent list marked unavailable). Restoring happens in Main before the Renderer asks.
- **D12 Layout**: three columns as in the design. Left: sessions (F5) on top, explorer below with a movable divider; center: chat; right: code panel. Panels have min/max widths from constants, are resizable by mouse AND keyboard (`role="separator"`, `aria-orientation`, `aria-valuenow/min/max`, arrow keys with a step, Home/End), and collapsible. The code panel is hidden until a file is open (a toggle shows/hides it). Below a width threshold (derive from the F8 minimum window size and the min panel widths) the code panel opens as an OVERLAY over the chat column instead of side-by-side. If the F8 minimum window size makes the layout unusable, propose a new minimum in the report; you may change that single constant only if tests and the F8 docs are updated.
- **D13 Tabs**: opening a file opens or focuses its tab; clicking an already open file focuses its tab; the tab strip scrolls horizontally; closing a tab focuses a sensible neighbor; the tab limit closes the least recently used tab (read-only, no dirty state). ARIA tabs pattern with keyboard support (Left/Right/Home/End, Delete to close), middle-click closes, duplicate names show a disambiguating parent folder segment. Tabs are in memory only (not persisted in F9).
- **D14 Viewer**: read-only; line-number gutter (not selectable, `aria-hidden`), no wrapping with horizontal scroll, monospace font from the design system, syntax highlighting via F7's lazy highlighter within its size guards and language set (above a line/size cap: plain). A file with at most `VIRTUALIZE_AFTER_LINES` (constant) lines renders all rows (native selection and find work); above it, use a minimal in-house fixed-row-height windowing component (no new dependency) with a documented limitation (native find and select-all only cover rendered rows) and a "Sao chép toàn bộ nội dung" toolbar action that copies the full raw text (F7's copy approach; no clipboard IPC). The design's "Copy" button maps to this action. File text is rendered ONLY as text nodes/tokens, never as HTML, markdown or images.
- **D15 Status bar** (bottom, per design): branch (D9), file count (D10), and for the active file: language, encoding, line ending, line count (or "binary"/"không hỗ trợ"). Items without data are omitted. No git modification badges anywhere (the design's "M" marker is out of scope; report it).
- **D16 Explorer header and actions**: workspace name with a menu: open another folder (native dialog), recent workspaces (with unavailable ones marked and removable), refresh, show hidden/ignored toggle, close workspace. No workspace: an empty state with a primary "Chọn thư mục làm việc" button. The File menu items from D17 do the same via Main.
- **D17 Menu**: add "Mở thư mục làm việc…" (`CmdOrCtrl+O`) and "Đóng thư mục làm việc" to the File menu (macOS and Windows/Linux variants) via `buildMenuTemplate`; the click handlers run entirely in Main (dialog, then notify the Renderer through the workspace change event). Do not extend the F8 command allowlist. Update menu tests and the shortcut documentation; check `CmdOrCtrl+O` does not conflict with existing shortcuts.
- **D18 Errors**: stable codes (extend the shared list and the Vietnamese strings module): `WORKSPACE_NOT_SELECTED`, `WORKSPACE_INVALID`, `WORKSPACE_UNAVAILABLE`, `WORKSPACE_CHANGED`, `PATH_INVALID`, `PATH_OUTSIDE_WORKSPACE`, `PATH_DENIED`, `PATH_NOT_FOUND`, `NOT_A_FILE`, `NOT_A_DIRECTORY`, `READ_FAILED`, `PERMISSION_DENIED`. Messages never include absolute paths, file names from the file system, or raw error text.

## Step 4: Contracts (adapt names to repository conventions; follow the roadmap amendment's shared contracts if they define them)

```ts
type WorkspaceInfo = {
    id: string
    token: string // changes on every open; required on fs requests
    name: string // sanitized folder name
    displayPath: string // display only; home abbreviated; never used as input
}

type RecentWorkspace = {
    id: string
    name: string
    displayPath: string
    lastOpenedAt: string
    available: boolean
}

type DirEntryKind = 'file' | 'directory' | 'link-file' | 'link-directory' | 'other'
type DirEntry = {
    name: string // sanitized for display; see note about the exact name
    kind: DirEntryKind
    accessible: boolean // false for links leaving the workspace, denied or unsupported names
    ignored: boolean
}
// Note: the Renderer sends back `parentPath + '/' + entry.name`. If sanitization would alter a name, the entry is
// returned with accessible: false (it cannot be opened) instead of sending a mismatching name.

type WorkspaceRequestBase = { token: string }
type ListDirectoryRequest = WorkspaceRequestBase & { path: string; showHidden: boolean } // path '' = root
type ListDirectoryResponse = Result<{ entries: DirEntry[]; truncated: boolean }>

type ReadFileRequest = WorkspaceRequestBase & { path: string }
type FileVersion = { mtimeMs: number; size: number }
type FileContent =
    | {
          kind: 'text'
          text: string
          language: string
          encoding: 'utf-8' | 'utf-8-bom' | 'utf-16le' | 'utf-16be'
          lineEnding: 'lf' | 'crlf' | 'cr' | 'mixed' | 'none'
          lineCount: number
          sizeBytes: number
          truncated: boolean
          version: FileVersion
      }
    | { kind: 'binary'; sizeBytes: number; version: FileVersion }
    | { kind: 'unsupported-encoding'; sizeBytes: number; version: FileVersion }
type ReadFileResponse = Result<FileContent>

type CheckFilesRequest = WorkspaceRequestBase & { files: { path: string; version: FileVersion }[] } // bounded count
type CheckFilesResponse = Result<{
    results: { path: string; state: 'unchanged' | 'changed' | 'deleted' }[]
}>

type WorkspaceStatus = {
    branch?: { name: string; detached: boolean }
    fileCount?: { count: number; complete: boolean }
}
type GetStatusRequest = WorkspaceRequestBase
type GetStatusResponse = Result<WorkspaceStatus> // computed lazily; cancellable by workspace change

// Workspace management (no token needed except where noted)
// workspace.getCurrent()      -> Result<{ workspace: WorkspaceInfo | null }>
// workspace.select()          -> Result<{ workspace: WorkspaceInfo } | { cancelled: true }>     (opens the native dialog from Main)
// workspace.openRecent({id})  -> Result<{ workspace: WorkspaceInfo }>
// workspace.close()           -> Result<{}>
// workspace.listRecent()      -> Result<{ recent: RecentWorkspace[] }>
// workspace.removeRecent({id})-> Result<{}>
// Main -> Renderer event: workspace.onChanged(cb({ workspace: WorkspaceInfo | null })) (opened/closed/restored/menu-triggered)
```

Hard rules:

- Preload gains exactly: `workspace.getCurrent`, `select`, `openRecent`, `close`, `listRecent`, `removeRecent`, `listDirectory`, `readFile`, `checkFiles`, `getStatus`, and `workspace.onChanged(callback) -> unsubscribe`. Nothing else, no generic channel access, no Electron event objects, correct unsubscribe without listener accumulation. Update the F8 exact-allowlist guard tests deliberately.
- All payloads Zod-validated in Main (token format, path rules from Step 5, bounded array sizes, booleans); sender validated per `security.md`.
- No absolute paths, raw errors or file contents in logs; file contents cross IPC only in `readFile` responses, bounded by D7.
- Recent workspaces persist in `workspaces.json` (path stored in Main only, never returned to the Renderer except the display label), with its own `schemaVersion`, Zod validation, F4 atomic write, quarantine on corruption, maximum N entries (constant), and no file content or tabs inside it.

## Step 5: Implementation requirements

### Main: confinement module (`resolveInWorkspace` and related; injectable fs; reusable by F10-F13)

Input: the workspace's canonical real root plus a client-supplied relative path. Output: a verified absolute path with metadata, or a stable error. Requirements:

1. **Input rules** (before touching the disk): type string; max length; `/` as the only separator accepted from the Renderer (reject `\` outright); no leading `/`; no drive letters or colon in the first segment on any platform; no `..` or `.` segments; no empty segments (except the root path `''`); no NUL or other control characters; reject Windows alternate data stream syntax (`name:stream`), device and reserved names (CON, PRN, AUX, NUL, COM1-9, LPT1-9, also with extensions), trailing dots/spaces, `\\?\` or `\\.\` prefixes; max segment length and max depth. Apply the same checks on every platform (a file that can't be opened on Windows must not be addressable by a cross-platform shared code path), and report any Linux/macOS names this rejects.
2. **Canonical containment**: join with the real root, `lstat` each segment or `realpath` the full path (verify `fs.realpath.native` behavior for the installed Node on Windows/macOS: casing, 8.3 short names, junctions), then assert the resolved real path is the root or lies strictly inside it using a platform-correct comparison (case-insensitive where the filesystem is; separator-aware prefix check so `/work/app-evil` is not inside `/work/app`). Symlink/junction rules per D6.
3. **Denylist**: `.git` (any path segment equal to `.git`, case-insensitively on case-insensitive platforms, including via links), the app's `userData` tree (even if reachable through a link), and any additional entries the security design lists. Denied paths return `PATH_DENIED` indistinguishably from `PATH_NOT_FOUND` where the design says to avoid existence leaks (decide and report).
4. **TOCTOU mitigation (best effort, documented)**: after resolving, open the file, then `fstat` the handle and compare identity (dev/ino where available) with the `stat` of the resolved path; re-verify containment of the opened target when the platform allows; fail closed on mismatch. Document the residual race honestly. Inject the fs adapter so tests can swap targets between check and open.
5. **Unicode**: file names are used exactly as returned by `readdir` (do not normalize); verify round trips for NFC/NFD Vietnamese names (macOS normalization), CJK and emoji names; names that cannot be represented safely are returned as `accessible: false`.
6. Pure and testable: no Electron imports; the app-specific denylist/userData path is injected.

### Main: services

- **Workspace service**: dialog via `dialog.showOpenDialog` attached to the focused window with `properties: ['openDirectory']` (verify options for the installed Electron; on macOS verify whether sandboxed/MAS builds need security-scoped bookmarks and report: not in scope unless the project targets MAS). Validate (D1), compute canonical real root, create the token, persist recents, set current, emit change events, cancel in-flight work of the previous workspace (status walk, pending reads should fail with `WORKSPACE_CHANGED`). Handle the folder being deleted/unmounted while open: subsequent calls return `WORKSPACE_UNAVAILABLE`, and the UI shows a clear state with "Chọn thư mục khác".
- **Directory listing**: `readdir` with file types, sort (directories first, then `Intl.Collator` with numeric and case-insensitive options; stable; document the locale choice), apply D5/D6/D7, never recurse. Entries cap with `truncated`. Do not `stat` every entry unless needed for link handling.
- **File reading**: resolve (confinement), stat (must be a regular file; reject FIFOs, sockets, devices, directories), read at most the cap using a bounded read on the verified handle, classify and decode (D8), compute metadata and version, close the handle in all paths (no leaked descriptors; test). Limit concurrent reads (small constant) with a queue.
- **checkFiles**: resolve each path, `stat` only; bounded list size; never reads content.
- **Status**: branch (D9), file count walk (D10).
- **Lifecycle**: nothing keeps file handles or watchers; on `before-quit` cancel the walk (use F8's single quit sequence; do not add parallel quit paths).
- Logging via F8's redaction layer: kinds, codes, counts, sizes, durations only; sentinel tests for paths and file contents.

### IPC handlers and preload

In the locations defined by `architecture.md`; Zod-validate; sender-validate; consistent error mapping; payload size limits before any work. Update guard tests, `security-audit.md` inventories.

### Renderer: workspace store (Zustand)

- State: `workspace` (info | null), `status`, `tree` (map of relative directory path -> `{ status: 'idle'|'loading'|'ready'|'error', entries, truncated, error }`), `expanded` set, `selectedPath`, `showHidden`, `tabs` (ordered, each with path, name, content state, version, stale flag), `activeTabPath`, bounded `contentCache`.
- Actions: `init()` (getCurrent + subscribe to `workspace.onChanged`), `selectWorkspace()`, `openRecent(id)`, `closeWorkspace()`, `toggleDir(path)`, `refresh()`, `openFile(path)`, `closeTab(path)`, `activateTab(path)`, `reloadTab(path)`, `checkOpenTabs()` (on window focus, debounced), `setShowHidden()`.
- **Stale-response protection**: every request includes the token; responses for a token that is no longer current are ignored; the store clears tree, tabs and caches when the workspace changes or closes; `WORKSPACE_CHANGED` triggers a refetch of `getCurrent`. Guard against races such as double-click opening the same file twice or rapid expand/collapse (dedupe in-flight requests per path).
- One shared subscription to `workspace.onChanged` for the app lifetime, correct teardown, no duplicates under StrictMode/hot reload.
- Bound memory (max cached contents, max tabs); never store absolute paths (only the display label); map error codes to Vietnamese messages via the strings module.

### Renderer: UI (follow design-system and component-development conventions, JSDoc, reuse existing components, tokens only)

1. **Layout**: three columns per D12 with the F5 sessions sidebar above the explorer in the left column (movable divider), chat center, code panel right, status bar at the bottom spanning the width (per design). Keep every slot documented in `ui-design-mapping.md` intact for later features. Persisted sizes are NOT required (report as an open question).
2. **Explorer header** (D16) and **file tree**:
    - ARIA tree pattern: `role="tree"`/`treeitem`/`group`, `aria-expanded`, `aria-level`, `aria-setsize`/`aria-posinset`, `aria-selected`, roving tabindex; keys: Up/Down, Right (expand or move into), Left (collapse or move to parent), Home/End, Enter/Space (open file or toggle folder), `*` optional; type-ahead optional.
    - Icons from lucide-react by kind and extension (small constants map), disclosure chevrons, indentation by level, dimmed ignored entries, a distinct state for inaccessible entries with an explanatory tooltip, loading placeholders for expanding directories, error row with retry, "danh sách bị cắt bớt" note when truncated, "thư mục trống" state.
    - Names are rendered as plain text, truncated with a tooltip for long names; neutralize bidi/zero-width characters in display; names with `<`, quotes or HTML-like text must appear as text.
    - Use the small in-house windowing component when the number of visible rows exceeds a constant threshold (keep ARIA position info correct); no new dependency.
3. **Code panel**: tab bar (D13) with an overflow strategy, the viewer (D14), the toolbar "Sao chép nội dung", banners (partial view, changed on disk, deleted), placeholders for `binary`, `unsupported-encoding`, "liên kết ra ngoài", loading skeleton, error state with retry, and a neutral empty state when no tab is open. File content never renders as HTML.
4. **Status bar** (D15) with sensible truncation and ARIA live region only for important changes (avoid chatty announcements).
5. **No-workspace state**: explorer shows the primary button and recents; the code panel stays hidden; the rest of the app works exactly as before F9.
6. Respect `prefers-reduced-motion`, both themes (tokens only), visible focus, full keyboard operation, accessible names for icon-only buttons, and all UI copy via the strings module in Vietnamese (list the strings you wrote for my review).
7. Existing F5/F6 behaviors (sessions, chat, composer shortcuts) must not regress: shortcuts inside the tree/tabs only act when those controls have focus.

## Step 6: Security checklist (verify each item before reporting)

- [ ] All filesystem access is in Main; the Renderer cannot read or list anything except through the validated methods.
- [ ] The Renderer never sends or receives absolute paths (only the display label); no absolute path in errors, logs or events.
- [ ] Every request is token-bound and validated (Zod); relative-path rules from Step 5 are enforced identically on all platforms; sender validated.
- [ ] Path traversal, absolute paths, drive letters, UNC, ADS, reserved names, NUL, over-long inputs, and encoded variants are rejected (abuse suite passes).
- [ ] Symlinks/junctions cannot lead outside the workspace; `.git` and the app's `userData` are denied even through links; links are never followed during counting.
- [ ] Root validation rejects filesystem roots, the home directory, UNC, system dirs and the app's `userData`.
- [ ] Files are opened read-only only; no write/rename/delete APIs are used anywhere in F9 (a guard test or lint rule asserts it for the workspace modules).
- [ ] Reads are bounded (size, concurrency, entries, depth, time); handles are always closed.
- [ ] Non-regular files (FIFO, device, socket) are never opened.
- [ ] File names and contents are rendered only as text; no `dangerouslySetInnerHTML`/`innerHTML`; XSS-like names and contents are inert.
- [ ] `HEAD` parsing cannot be abused (size cap, sanitization, no path following).
- [ ] The preload surface grew by exactly the listed methods and the allowlist guard tests were updated deliberately.
- [ ] The F1 credential file and the app data directory are unreachable through the explorer.
- [ ] No file content or path in logs (sentinel tests); no network access added; CSP and Electron hardening unchanged.

## Step 7: Tests (per `testing.md`)

Use temporary directories with an injectable fs adapter for fault injection. Symlink/junction creation can require privileges (notably on Windows): detect and skip those tests with a clear reason, and list them as manual steps.

- **Confinement abuse suite**: `..`, `../`, `a/../../b`, encoded forms (`%2e%2e`, double-encoded; they must be treated as literal names, not decoded), absolute paths, `C:\`, `\\server\share`, leading/trailing separators, backslashes, NUL, control characters, over-long path/segment, too deep, Windows reserved names (with and without extensions), trailing dots/spaces, ADS (`file.txt:stream`), `\\?\` prefix, case variants of `.GIT`, `.Git`; symlink to outside (file and directory), symlink chain, symlink loop, symlink inside pointing inside (allowed), junction (Windows), a symlink swapped between check and open (TOCTOU) failing closed; sibling-prefix directory (`/work/app` vs `/work/app-evil`); paths into `userData`; root equal/outside; Unicode names (NFC/NFD Vietnamese, CJK, emoji) round trip exactly as returned by `readdir`.
- **Root validation (D1)**: each rejected category and accepted normal folders; folder deleted after selection (`WORKSPACE_UNAVAILABLE`).
- **Listing**: sorting rules (numeric, case-insensitive, directories first), ignore rules with/without the toggle, `.git` always denied, truncation at the entries cap, unreadable directory (`PERMISSION_DENIED`), links flagged, names that cannot be addressed flagged `accessible: false`, special files shown as `other`.
- **Reading**: UTF-8, UTF-8 BOM, UTF-16LE/BE with BOM, invalid UTF-8 (unsupported), binary heuristics, empty file, file exactly at the caps, one byte over (preview + truncated flag), multibyte character cut at the preview boundary, line endings (`lf/crlf/cr/mixed/none`), line counts, very long single line, version tokens, file deleted/changed between stat and read, FIFO/device rejected, file handle closed on every path (leak test), concurrency limit.
- **checkFiles**: unchanged/changed/deleted, bounded list, paths re-validated, no content read.
- **Status**: branch variants (`ref: refs/heads/feature/x`, detached hash, garbage, oversize HEAD, `.git` file, missing `.git`, symlinked `.git`), sanitization of hostile branch names (bidi, control characters, very long); file count walk: ignore rules, caps and time budget (fake timers), event-loop yielding, links not followed, cancellation on workspace change.
- **Workspace service/persistence**: select (dialog mocked: selected/cancelled/invalid), recents (dedupe by canonical path with platform-correct comparison, max N, unavailable marking, removal), corrupted/newer-version `workspaces.json` handling per F4 behavior, restore at startup (valid, no longer valid), token regeneration, request with a stale token rejected, in-flight work cancelled on switch/close.
- **IPC/preload**: valid and invalid payloads (bad token, bad path, oversize arrays, extra keys), sender validation, error mapping, exactly the listed preload methods, subscribe/unsubscribe without leaks, updated exact-allowlist guard tests.
- **Menu**: `buildMenuTemplate` includes the new items on each platform with correct accelerators; click handlers call Main logic directly; no new command ids.
- **Renderer store**: init, workspace switch clears state, stale responses ignored, dedupe of in-flight requests, expand/collapse races, `showHidden` re-listing, tabs (open/focus/close/LRU limit/duplicate names), focus-triggered re-check (debounced) with banners for changed/deleted, bounded caches, single shared subscription under double mount.
- **Components**: tree keyboard model and ARIA attributes, windowing correctness (`aria-posinset/setsize`), file names with HTML-like text rendered as text, truncation/tooltip, states (empty, loading, error, truncated, inaccessible), tabs keyboard and ARIA, viewer modes (small file full render, large file windowed, partial banner, binary/unsupported placeholders), gutter not selectable and not copied, copy button copies exact raw text, highlighting fallback on large files/long lines, line numbers alignment, splitter keyboard operation and bounds, collapse/expand panels, narrow-window overlay behavior, status bar items per file kind, no absolute paths in the DOM, both themes via tokens.
- **Guards**: workspace modules contain no write/rename/delete fs calls and no `child_process`; no `dangerouslySetInnerHTML` regression.
- **Secret hygiene**: sentinel file names and contents never appear in logs or error objects.
- Existing F0-F8 tests still pass, unweakened.
  Run the tests. Do not claim tests passed unless you ran them.

## Step 8: Process and constraints

- Work in this order: baseline and Step 1 gate -> constants, shared types, error codes and strings -> confinement module with the abuse suite -> file reading/classification with tests -> directory listing with tests -> status (branch, count) with tests -> workspace service and `workspaces.json` with tests -> IPC handlers, preload, menu items, updated guard tests and audit docs -> Renderer store with tests -> layout and splitters -> explorer tree -> code panel, tabs, viewer (reusing F7's highlighter) -> status bar -> docs (`ui-design-mapping.md`, README) -> full verification. Verify each step before moving on.
- Follow dependency direction and directory rules from `architecture.md`. Do not move files across architectural boundaries without a stated reason.
- Do not add dependencies (use Node built-ins, the existing stack and F7's highlighter). If you believe a package is needed (for example a virtualization or file-icon library), STOP and ask me with a justification.
- Do not rewrite the architecture, change the tech stack, loosen the CSP, change F4 schemas, edit instruction files, or make unrelated changes.
- Follow the source-of-truth priority in `AGENT.md` section 6. If instructions, plans, library/Electron documentation and existing code conflict, explain the conflict and propose a safe resolution; do not silently choose one.
- If a requirement is unclear and it affects architecture or security, ask instead of assuming.
- Do not claim cross-platform behavior you did not run. For each OS: "tested", "not run (manual steps provided)". Do not claim visual fidelity to the design unless you compared screenshots in both themes; otherwise provide a manual visual checklist.

## Step 9: Verification (run and report actual results)

1. `tsc --noEmit`, lint (including the new guards), full test suite, build.
2. Search the diff, logs and test output to confirm no absolute paths, file names from the user's disk or file contents are logged (describe how you checked).
3. Descriptor/handle leak check after scripted read scenarios (success, errors, cancellations) and a timer/listener leak check after mount/unmount and workspace switches.
4. Performance report: a directory with 20k+ entries, an expanded tree of several thousand visible rows, a 1 MiB file with a long-lines case, the file count walk on a large repository; report UI responsiveness and the practical limits.
5. Manual verification steps for me: open a real repository; browse folders; toggle hidden/ignored entries; confirm `.git` is never browsable; open TypeScript, JSON, Markdown, binary, UTF-16, CRLF and very large files; files with Vietnamese/CJK/emoji names; a symlink pointing outside (and a junction on Windows); change/delete an open file on disk and refocus the window; unplug/delete the workspace folder; open recents (including an unavailable one); try to select your home directory and a drive root (must be rejected); use the File menu items and shortcuts; resize the window to the minimum and check the overlay behavior; keyboard-only and screen reader pass on tree and tabs; compare layout and status bar with the design in both themes; on macOS check whether opening Documents/Desktop folders triggers OS permission prompts and note the behavior; in a PACKAGED build verify the dialog, paths and recents.
6. Self-review the diff against `.agent/workflows/code-review.md`.

## Step 10: Final report (format per `AGENT.md`)

1. **Summary** of what was implemented.
2. **Files changed** (NEW / MODIFY) with one-line purposes.
3. **Decisions D1-D18**: what you implemented for each, any deviation with the reason, and all constants with values.
4. **Electron/Node verification table**: each "verify" item, installed versions, finding, doc source (dialog options, `realpath.native`, junction handling, `TextDecoder` fatal behavior, macOS TCC prompts, MAS bookmarks).
5. **Design-to-implementation mapping**: layout, tree, tabs, viewer, copy button and status bar implemented/adapted/not built (including the git "M" badge) with reasons; Vietnamese strings you wrote that need my review.
6. **Checks performed** with actual results; anything not run, with the reason (per OS).
7. **Security checklist** results (Step 6), item by item, plus a summary of the abuse-suite results and the residual TOCTOU risk.
8. **Updated inventories**: the new IPC/preload entries as added to `security-audit.md` and the allowlist guard tests.
9. **Contract for F10-F13**: the exported Main-internal API (confinement `resolveInWorkspace`, the file reading function, classification, denylist hook, error codes, workspace token semantics), how F10 should add sensitive-file/secret scanning on top, how tools (F11-F13) must obtain the workspace root and paths, and the Renderer extension points (tab/file selection state, "attach to chat" slot candidates).
10. **Known limitations** and deviations from the plan (no watchers, no `.gitignore`, branch only at root, UNC rejected, no legacy encodings, windowed viewer find/select limits, layout sizes not persisted, per-workspace sessions absent).
11. **Open questions**, at minimum: persisting layout sizes and tabs, adding watchers later, `.gitignore` support, supporting worktree `.git` files and nested repositories, UNC/network folders, the minimum window size, and any UNVERIFIED platform behavior.
12. **Manual verification steps** for me.

## Stop condition

After the final report, STOP. Do not start F10 or any other feature, do not add editing or file-context features, and do not edit the instruction files. Wait for my review and approval.
