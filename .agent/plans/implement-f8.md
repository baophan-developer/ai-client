# Task: Implement F8 - Polish, Hardening and Packaging (Security Audit, Error Handling, Menus/Shortcuts, Lifecycle, Cross-Platform Builds)

## Role

You are a senior Electron/TypeScript engineer on the "NVIDIA AI Agent" project. Your job is to IMPLEMENT feature F8 exactly as scoped below, following the project's rules and the approved plan. Do not implement anything outside F8. F8 closes the roadmap: it audits and hardens what F0-F7 built, adds the missing app-level behavior, and produces installable builds.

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
    - `.agent/skills/ai-integration/SKILL.md`
3. Read the approved plans and reports if they exist:
    - `.agent/plans/00-master-roadmap.md` (F8 section, Definition of Done, consolidated risks)
    - `.agent/plans/ui-design-mapping.md`
    - `.agent/plans/f8-*.md` (the detailed F8 plan)
    - The final reports of F1-F7, especially their "Contract for F8" sections, open questions, and known limitations.
      If the detailed F8 plan does not exist, STOP and tell me. Do not improvise a plan.
4. If any other listed file does not exist, say so explicitly and continue with what is available. Do not invent its content.
5. Inspect the repository and verify the current state. Do not assume:
    - F0-F7 and the UI shell task are done and their tests pass (run them now and report the baseline).
    - The installed Electron version and the packaging setup that F0 created (scripts, config files, any packager already present, app icons, `productName`, `appId`, `package.json` metadata, ASAR settings). Read the official documentation for the INSTALLED Electron version before relying on any API in this prompt marked "verify".
    - The exact current inventory of IPC channels, preload methods, `webContents` event handlers, `session` permission handlers, CSP, `setWindowOpenHandler`, navigation guards, app lifecycle hooks (`before-quit`, `window-all-closed`, `activate`, `second-instance`), and logging facilities.
      If a prerequisite is missing in a way that blocks F8, STOP and report exactly what is missing. Do not rebuild earlier features inside F8.

## Step 2: Feature scope

### Goal

The app is robust, auditable and packageable: a final security audit confirms the hardening of F0-F7, unexpected errors are handled gracefully without data loss or secret leakage, the app behaves like a proper desktop application (single instance, window state, menus, shortcuts, clean quit), unused surface is removed, and installable builds can be produced for Windows, macOS and Linux with documented per-platform verification.

### Phase A (no new dependencies)

1. **Security audit and inventory** (deliverable: a written report plus guard tests).
2. **Global error handling** in Main and Renderer, crash recovery, and logging hygiene.
3. **Application lifecycle**: single-instance lock, platform-correct window/quit behavior, final quit sequence.
4. **Window management**: minimum size and persisted window state.
5. **Application menu and keyboard shortcuts** with a safe command bridge.
6. **Cleanup**: remove the unused `stream:*` surface from F3; resolve leftover TODOs from earlier reports that belong to F8.
7. **Dev/production data separation** and stable `userData` identity.
8. **Documentation** (README build/run/package section, release checklist) and plans/UI-mapping updates.

### Phase B (packaging; may need my approval)

9. **Packaging configuration** for Windows, macOS, Linux (targets in Step 6), including icons, metadata, ASAR, and file inclusion rules.
10. **Packaged-app hardening** (Electron Fuses) if supported and approved.
11. **Per-platform verification** of secure storage (`safeStorage`), data paths, CSP/fonts/lazy chunks, clipboard, external links, and quit behavior in the PACKAGED app.
12. **Signing/notarization documentation** (not execution).

### Out of scope (DO NOT do)

- Auto-update, update servers, crash/telemetry/analytics reporting of any kind, any new network access, license/activation systems, accounts or login.
- Tray icon, global (system-wide) shortcuts, auto-launch at login, deep links/protocol handlers, notifications, drag-and-drop file handling, multi-window support beyond what already exists.
- New product features (the first-run API key popup from the design, session search, export/import, regenerate/edit messages, diagrams, etc.).
- Changing F4 schemas or `schemaVersion` (use separate files with their own version where new persistence is needed).
- Loosening the CSP or any Electron security setting. If something seems to require it, STOP and ask me.
- Code signing, notarization or publishing releases (document only).
- New dependencies in Phase A. In Phase B only after my approval (Step 8).
- Unrelated refactors.

## Step 3: Gates before you start (STOP and ask me if any is unresolved)

- **Product identity**: the final product name (the design says "MintCode Agent"; the project says "NVIDIA AI Agent") and the `appId` (reverse-DNS). Check what the repository defines today. Changing `productName`/`appId`/the app `name` after release changes the `userData` path and orphans stored chats and the encrypted credential. If the final values are not defined in `package.json`/config or in the plans, STOP and ask me for them. Do not guess.
- **App icons and branding assets** for each platform. If missing, you may use clearly marked placeholders and report it; do not invent a logo.
- **Packager**: if no packager exists in the repository, you must NOT install one. Follow Step 8.

## Step 4: Phase A requirements

### A1. Security audit and inventory (deliverable: `.agent/plans/security-audit.md`)

Produce, from the real code (not from memory of the plans):

1. **IPC inventory table**: every channel (invoke and event), direction, handler location, Zod schema location, sender validation (yes/no), data returned, error codes. Flag any channel without validation or sender checks and FIX it (small fixes only) or report it.
2. **Preload inventory**: every exposed method with its channel mapping; confirm no raw `ipcRenderer`, no generic channel access, no Electron event objects leaked, unsubscribe functions correct.
3. **Electron configuration audit**: `contextIsolation`, `sandbox`, `nodeIntegration`, `webSecurity`, `allowRunningInsecureContent`, `webviewTag`, `enableRemoteModule`-style legacy flags, `nodeIntegrationInWorker/SubFrames`, `experimentalFeatures`; navigation guards (`will-navigate`, `will-redirect`, `setWindowOpenHandler` deny), `will-attach-webview` blocked, `session.setPermissionRequestHandler` and `setPermissionCheckHandler` deny-all (or minimal allowlist with justification, for example clipboard if required), `setDevicePermissionHandler`, protocol handling of the loaded content (`file://` vs custom protocol; verify what the app loads in production), CSP present and unchanged, no `unsafe-eval`, no remote URLs, `connect-src` limited as designed. Verify each against the docs for the installed Electron version.
4. **Secrets audit**: confirm by code search and tests that the API key exists only in Main memory transiently and in the encrypted file; no key in logs, IPC, Renderer, persisted chat files, error objects, crash handlers, menus or dialogs.
5. **Data-at-rest summary**: where each file lives (relative to `userData`), what is encrypted (credential only), what is plain (chats, preferences, window state, logs), permissions applied.
6. **Dependency audit**: run the project's package audit command (for example `npm audit`) and report findings; do NOT auto-fix with breaking upgrades; list direct dependencies with their pinned versions and any known-advisory results, separating dev-only from runtime.
7. **Guard tests** that fail when the surface changes unexpectedly: an exact allowlist test for registered IPC channels and for the preload API shape (adding a method or channel requires updating the test deliberately), a test that asserts the hardened BrowserWindow options, and a test that the CSP string contains no `unsafe-eval`, no wildcard sources and no remote origins.
   Report residual risks honestly (for example unencrypted chat files, no signing).

### A2. Global error handling

- **Main**: handlers for `uncaughtException` and `unhandledRejection`.
    - `uncaughtException`: sanitized log entry (error kind/name, stack frames WITHOUT message text if the message may contain user data or secrets; define and test a redaction function), best-effort `abort all streams -> persist interrupted -> flush storage` with a short bounded timeout, show a native error dialog (Vietnamese, no technical text beyond an error id) offering to restart or quit, then exit. Do not continue running after an uncaught exception.
    - `unhandledRejection`: sanitized log + counter; continue running; if the count in a time window exceeds a threshold, show a non-blocking notice through the existing notice mechanism. Document the threshold.
    - Guard against re-entrancy (an error inside the error handler).
- **Renderer crash/hang**: handle `render-process-gone`, `unresponsive`/`responsive`, `did-fail-load`. For crashes (non-clean exit reasons) reload the window with a rate limit (for example at most N reloads in M minutes, constants); beyond that show a native dialog with options (reload, quit). After a reload verify that the Renderer restores state from Main (`chat.getActive`, sessions, preferences) and that F3's sender-loss cleanup already aborted and persisted the streams (add an integration test with fakes). `unresponsive`: dialog offering wait or reload.
- **Renderer**: a root error boundary (above the router) with a friendly fallback UI in the design language (message in Vietnamese, an error id, "Tải lại giao diện" button, "Sao chép mã lỗi"), no stack traces or message text displayed; route-level boundaries for Settings and Chat panels so one panel failing leaves the shell usable; keep F7's local message boundary as is. Window-level `error` and `unhandledrejection` listeners that log a sanitized kind to Main through ONE narrow, rate-limited, size-limited, Zod-validated IPC method (for example `diagnostics.report({ kind, errorId })`; the Renderer sends NO free-form text or stack) and show a gentle toast at most once per distinct error kind per time window. If you conclude the Renderer reporting IPC is unnecessary (logging to the Renderer console only), you may skip it and report why.
- Error ids: short random ids correlating a dialog/fallback with a log line.

### A3. Logging hygiene

- Use the project's existing logger. If none exists, add a minimal logger with no dependencies: levels, timestamped lines, file output in `<userData>/logs/` with size-based rotation and bounded retention (constants), console output in dev only.
- A central redaction layer: logs may contain kinds, codes, ids, counts, sizes and durations; NEVER message text, reasoning, titles, URLs from messages, file contents, API keys or headers. Add tests that feed sentinel secrets/text through every logging path used by Main and assert they never appear in output.
- Menu item "Mở thư mục nhật ký" (Help menu) opens the logs directory via `shell.openPath` on a Main-constructed path (never from Renderer input).

### A4. Lifecycle

- **Single instance**: `app.requestSingleInstanceLock()` early in startup (before creating windows or touching storage). If the lock is not acquired, quit immediately without touching any data. On `second-instance`, restore/focus the existing window. Verify the API against the installed Electron docs. Test with fakes.
- **Platform conventions**: macOS: keep the app running when all windows close and re-create the window on `activate`; Windows/Linux: quit when the last window closes (per the existing architecture; adjust only if the architecture says otherwise). Make sure streams and storage handling stay correct in the macOS "window closed but app alive" state (streams started from a closed window are aborted by F3 sender-loss cleanup; verify and test).
- **Quit sequence** (single, ordered, bounded by a total timeout so quitting never hangs): prevent default on `before-quit` once -> abort all active streams -> persist interrupted states -> flush storage and preferences/window state -> release the single-instance lock/logs -> `app.quit()`. Ensure it runs exactly once, also for window close of the last window, menu Quit, OS shutdown/logout signals where Electron exposes them (verify), and `SIGINT`/`SIGTERM` in dev. Consolidate hooks added by F3/F4/F6 into one documented place; do not leave parallel quit paths.
- `app.setAppUserModelId` for Windows using the `appId` (verify requirement/behavior in docs).

### A5. Window management

- **Minimum size** from constants chosen so the sidebar, chat region and Settings stay usable (derive from the design; verify visually at the minimum size in both themes and report).
- **Persisted window state** in a SEPARATE file `window-state.json` (own `schemaVersion`, Zod-validated, written with F4's atomic write primitives, debounced on move/resize, flushed on quit): bounds, maximized state. On restore, validate against the CURRENT displays (`screen` API; handle disconnected monitors, resolution changes, negative coordinates, off-screen bounds) and fall back to centered defaults; clamp to minimum size. Corrupt file: quarantine via F4 behavior or ignore with defaults; never crash. Show the window only when ready (`ready-to-show`) to avoid a white flash, and keep the window background color matched to the theme (read the persisted theme preference synchronously/early if the architecture allows; otherwise use the Light default and report).
- Do not persist or log anything else about windows.

### A6. Application menu and shortcuts

- Build the menu from a PURE function `buildMenuTemplate(platform, state)` (testable without Electron) and apply it with `Menu.setApplicationMenu`.
    - **macOS**: standard app menu (About, Services/Hide/Quit roles as appropriate), so that copy/paste/select-all/undo shortcuts work through Edit-menu roles.
    - **Windows/Linux**: File (New session, Settings, Quit), Edit (undo, redo, cut, copy, paste, select all via roles), View (zoom in/out/reset via roles if the layout survives zoom; otherwise omit and report; Reload and DevTools ONLY when running unpackaged/dev), Window (minimize, close), Help (Open logs folder, About).
    - **About**: product name, app version, Electron/Chromium/Node versions from `process.versions`, and a link/notice location for third-party licenses (verify that the packaged app includes license files for bundled components; if not, report).
    - Menu labels in Vietnamese through the strings module; accelerators use `CmdOrCtrl`.
- **App commands**: a closed allowlist of command ids (for example `session.new`, `settings.open`, `composer.focus`, `chat.stop`, `session.previous`, `session.next`) defined in ONE shared module. Main sends `app:command` (Main -> Renderer, only to the focused window) with `{ id }`; the preload exposes exactly one subscription method (`commands.onCommand(cb) -> unsubscribe`) that passes only validated ids. The Renderer maps ids to existing store actions (F5/F6 actions; do not duplicate logic). The Renderer cannot invoke menu actions and cannot pass arguments. Unknown ids are ignored and counted.
- **Keyboard shortcuts**: define defaults and verify there are no conflicts with the composer, inline rename, dialogs, and IME composition (shortcuts must not fire during IME composition or while a modal is open unless intended). Suggested defaults (adjust if conflicting): New session `CmdOrCtrl+N`, Settings `CmdOrCtrl+,`, Focus composer `CmdOrCtrl+L`, Stop generation `Escape` ONLY when a stream is active in the current session and focus is not inside an input that uses Escape (rename, dialogs), previous/next session `CmdOrCtrl+Alt+ArrowUp/ArrowDown`. Show shortcuts in menu items and in the relevant buttons' tooltips. Document all shortcuts in the README and in the UI mapping file.
- Disable the DevTools shortcuts and the default Reload accelerators in packaged builds (verify how the default menu behaves when you replace it).

### A7. Cleanup

- **Remove F3's unused `stream:*` surface**: first prove with code search and tests that no Renderer code calls `stream.start/abort/onEvent`, then remove the IPC handlers, preload methods and the Renderer stream client/store that F6 did not use (keep the Main stream manager and everything the orchestrator uses). Update tests and the guard allowlists. If anything still depends on them, STOP and report instead of forcing the removal.
- Resolve TODO/FIXME markers and deprecated code paths listed in the earlier reports; list what you resolved and what you intentionally left.
- Remove dead strings/constants/exports (use the project's lint/TypeScript unused checks; do not auto-delete anything that is exported for tests without checking).

### A8. Dev/production separation and identity

- In development (unpackaged), use a separate `userData` directory (for example by setting the path BEFORE `app.ready` with a `-dev` suffix) so development never reads or corrupts real data or the real encrypted credential. Verify the API and ordering rules in the Electron docs. Make it explicit in logs (kind only) and in the About dialog ("development build").
- Confirm `app.name`/`productName` is stable and equals the final product name from Step 3; add a test or startup assertion that the resolved `userData` path ends with the expected name in production configuration.

### A9. Documentation

- README sections: prerequisites, run in dev, test, lint, typecheck, build, package, data locations per OS (derived from Electron's paths; verify), shortcuts, troubleshooting (for example Linux without a secret service), and privacy notes (what is stored, what is encrypted, that chats are plain JSON on disk).
- `RELEASING.md` (or the location the repo uses): the release checklist (versioning, running the full verification, building on each OS, smoke test list, signing/notarization requirements, checksums).
- Update `.agent/plans/ui-design-mapping.md` (F8 rows) and write `.agent/plans/security-audit.md`.

## Step 5: Contracts (adapt names to repository conventions)

```ts
// The ONLY new IPC surface in F8 (everything else is audit, removal, or Main-only):
// 1) Main -> Renderer, allowlisted command ids
type AppCommandId =
    | 'session.new'
    | 'settings.open'
    | 'composer.focus'
    | 'chat.stop'
    | 'session.previous'
    | 'session.next'
type AppCommandEvent = { id: AppCommandId }
// preload: commands.onCommand(callback) -> unsubscribe   (ids validated; no arguments; no Electron event objects)

// 2) OPTIONAL Renderer -> Main diagnostics (see A2), only if you keep it:
type DiagnosticsReportRequest = {
    kind: 'RENDER_ERROR' | 'UNHANDLED_REJECTION' | 'BOUNDARY_CAUGHT'
    errorId: string
}
// Zod-validated, sender-validated, rate-limited, size-limited; NO free text, NO stack, NO message content.
// New stable codes (shared list + strings module): INTERNAL_ERROR (generic) and others you need.
```

Hard rules:

- Preload surface changes in F8 are exactly: REMOVED `stream.*` methods; ADDED `commands.onCommand`; OPTIONALLY ADDED `diagnostics.report`. Update the exact-allowlist guard tests accordingly.
- No logs, dialogs, menus, events or errors contain message text, reasoning, titles, URLs from messages, API keys, headers or file contents.

## Step 6: Phase B requirements (packaging)

### Targets (adjust to what the chosen tool and my approval allow; verify against current docs)

- **Windows**: x64 installer (and optionally arm64 if the toolchain supports it without extra work).
- **macOS**: universal or separate x64/arm64 builds in a disk-image/zip form.
- **Linux**: x64 AppImage and/or deb (per tool support).
  Produce build scripts per platform in `package.json` plus a single documented "package current OS" command. Building macOS targets requires macOS and Windows installers usually require Windows or a compatible toolchain: do not claim a platform build works unless you built it; list unbuilt platforms as manual steps.

### Configuration requirements

- `productName`, `appId`, version, author/description, copyright, icons per platform, category (Linux), and a single source of truth for the version.
- ASAR enabled; include only needed files (exclude tests, plans, `.agent`, source maps unless intentionally included, dev dependencies, docs, design images); verify the final package contents by listing the archive; report the unpacked size.
- Native/unpacked files only if strictly needed (report each).
- No auto-update configuration; no publish configuration that could upload artifacts.
- Reproducible-ish builds: lockfile respected, no network access during packaging except dependency installation as usual; no secrets in config.
- Linux: confirm the app starts without extra flags in the packaged form; document `safeStorage` backend requirements; sandbox behavior for AppImage/deb (verify and document, do NOT disable the Chromium sandbox as a workaround without asking me).

### Packaged-app hardening (Electron Fuses)

- Evaluate Electron Fuses for the installed Electron version (verify the current list and defaults in the official docs). Recommended candidates to disable/enable: disable `RunAsNode`, disable `NODE_OPTIONS` environment variable support, disable `--inspect` CLI arguments, enable ASAR-only loading, enable embedded ASAR integrity validation if supported on the target platforms, and cookie encryption only if relevant. Fuses require a tool/package (for example the official fuses package or the packager's built-in support): this is a NEW DEPENDENCY or configuration and needs my approval (Step 8). Document each fuse's effect and any platform limitation. Verify the packaged app still starts and that `safeStorage`, logs and the single-instance lock still work with the fuses applied.

### Per-platform verification of the PACKAGED app (manual checklist if you cannot run a platform)

1. Install/run; first run creates the data directory at the expected `userData` path; paths match README.
2. **`safeStorage`**: save an API key, restart, status shows configured; Linux without a secret store must report `secureStorageAvailable: false`/refuse storage per F1 (and never fall back to plain text); macOS Keychain behavior (including prompts) and what happens to the stored credential after the app is rebuilt/re-signed or updated: observe and document; Windows DPAPI behavior across users/profiles: document.
3. Chats persist across restarts; crash simulation (kill the process mid-stream) leaves valid JSON and an `interrupted` message.
4. CSP and assets in the packaged build: fonts (UI, monospace, KaTeX), lazy chunks (shiki languages, KaTeX), no console CSP violations, no remote requests, clipboard copy works, external link confirmation and `external:open` work, DevTools are not reachable, the default menu accelerators for reload/devtools do not work.
5. Single-instance behavior, window state restore (including a disconnected monitor scenario if possible), minimum size, quit sequence timing with an active stream.
6. Uninstall behavior: document whether user data remains and where.
7. Startup time and memory baseline (report numbers per platform you can measure).
   Never include a real API key in logs, screenshots or reports.

### Signing and notarization (documentation only)

Describe, per platform, what signing/notarization requires, what unsigned builds look like to users (OS warnings), the effect on Keychain/credential access on macOS, and what changes in the config when certificates become available. Do not add signing steps that need secrets into the repo.

## Step 7: Security checklist (verify each item before reporting)

- [ ] The Phase A audit report exists and every flagged item is fixed or listed with a justification.
- [ ] IPC and preload allowlist guard tests exist and pass; the exposed surface equals the documented inventory.
- [ ] `contextIsolation: true`, `sandbox: true`, `nodeIntegration: false`, `webviewTag` off, navigation and window-open blocked, permissions denied, CSP free of `unsafe-eval` and remote origins; all verified in code AND in the packaged build.
- [ ] No secrets or user content in logs, dialogs, menus, error ids, diagnostics or crash handling (sentinel tests).
- [ ] Menu commands cannot be invoked or parameterized by the Renderer; ids are allowlisted.
- [ ] DevTools and reload accelerators are disabled in packaged builds.
- [ ] `shell.openExternal`/`shell.openPath` are called only with Main-validated or Main-constructed values.
- [ ] Single-instance lock prevents concurrent writers to the data directory.
- [ ] Dev builds cannot touch production data or credentials.
- [ ] Packaged contents contain no tests, plans, design assets, secrets, `.env` files or source maps unless intentional.
- [ ] Fuses (if approved) verified in the packaged app.
- [ ] No auto-update, telemetry, or new network access exists.

## Step 8: Dependencies and approvals

- Phase A: no new dependencies. Use Electron, the existing stack, Node built-ins, and built-in test utilities.
- Phase B: check whether a packager is already installed and configured (F0). If YES, use it. If NO, do not install anything: write a short proposal comparing the realistic options for this project (for example electron-builder vs Electron Forge: supported targets, Fuses support, ASAR/integrity handling, config complexity, maintenance status, dependency footprint; verify current facts from official docs, do not rely on memory), recommend one with justification, list each package you would add with pinned versions, and STOP Phase B. Complete and report Phase A fully, then wait for my approval.
- Anything else new (E2E test frameworks such as Playwright for Electron, fuses tooling, icon generators) also requires my approval; propose, do not install.

## Step 9: Tests (per `testing.md`)

Use fakes for Electron modules (`app`, `BrowserWindow`, `Menu`, `dialog`, `shell`, `screen`, `webContents`) and fake timers.

- **Guards**: exact IPC channel allowlist; exact preload API shape (after removals/additions); hardened BrowserWindow options; CSP string assertions; no `dangerouslySetInnerHTML`/`innerHTML` regression from F7 still enforced.
- **Redaction/logging**: sentinel API key, message text, titles, URLs and file paths never appear in log output across Main error paths, the uncaught-exception handler, menu actions and diagnostics; rotation and retention bounds.
- **Global errors**: uncaught exception sequence (abort -> persist -> flush -> dialog -> exit) in the right order, with a bounded timeout and no re-entrancy; unhandled-rejection counting and threshold notice; renderer-gone reload limiter (within threshold reloads, beyond threshold dialog); `unresponsive` handling; post-reload state restoration with the orchestrator and fakes.
- **Lifecycle**: single-instance (lock denied -> quit without touching storage; second-instance focuses/restores); macOS vs Windows/Linux window-all-closed behavior; quit sequence runs exactly once from every trigger, completes within the timeout even when a step hangs, and flushes data; streams started from a closed window on macOS are aborted and persisted.
- **Window state**: valid restore, off-screen bounds, disconnected display, tiny/huge bounds, negative coordinates, corrupt file, minimum size clamp, debounce and flush on quit, no extra data persisted.
- **Menu/commands**: `buildMenuTemplate` output per platform (items, accelerators, roles; DevTools/Reload only in dev), command id allowlist, unknown id ignored, command delivery only to the focused window, preload `commands.onCommand` lifecycle without listener leaks; Renderer command handlers call the existing store actions; shortcut conflicts with IME composition, composer, rename and modals; Stop shortcut only when a stream is active.
- **Cleanup**: removed `stream.*` surface is absent in preload and handlers; orchestrator streaming still works end to end with fakes; no unused exports remain flagged by lint/TypeScript.
- **Dev/prod separation**: dev path suffix applied before ready; production path equals the expected name.
- **Error boundaries**: root and panel fallbacks render, show an error id and no stack/text; recovery button works; the shell remains usable when a panel fails; F7's local boundary unaffected.
- **Diagnostics IPC (if kept)**: schema, rate limit, size limit, sender validation, no free text accepted.
- Existing F0-F7 and shell tests still pass, unweakened.
- Packaging scripts: a test or script that validates the packaged output contains expected files and excludes forbidden ones (run it only if you built a package).
  Run the tests. Do not claim tests passed unless you ran them.

## Step 10: Process and constraints

- Work in this order: baseline run and Step 1 inventory -> Step 3 gates -> A1 audit and guard tests -> A3 logging/redaction -> A2 global error handling -> A4 lifecycle -> A5 window management -> A6 menu/commands/shortcuts -> A7 cleanup -> A8 dev/prod separation -> A9 documentation -> Phase A verification and report checkpoint -> Phase B (only if a packager exists or has been approved) -> packaged verification -> final report. Verify each step before moving on.
- Follow dependency direction and directory rules from `architecture.md`. Do not move files across architectural boundaries without a stated reason.
- Do not rewrite the architecture, change the tech stack, loosen the CSP, change F2-F7 contracts (except the removals and hooks listed here), or make unrelated changes.
- Follow the source-of-truth priority in `AGENT.md` section 6. If instructions, plans, documentation and existing code conflict, explain the conflict and propose a safe resolution; do not silently choose one.
- If a requirement is unclear and it affects architecture or security, ask instead of assuming.
- Do not claim cross-platform behavior you did not run. For each OS: "built and tested", "built, not run", or "not built (manual steps provided)".

## Step 11: Verification (run and report actual results)

1. Baseline BEFORE changes: `tsc --noEmit`, lint, full tests, build (report results).
2. After Phase A: `tsc --noEmit`, lint, full test suite, build, guard tests.
3. Dependency audit output summary.
4. Manual Phase A checks for me: kill the main process mid-stream (data valid); force a Renderer crash (reload with state restored, limiter behavior); open a second instance; move/resize/maximize/restart (window restore); disconnect a monitor scenario if possible; use every menu item and shortcut including during Vietnamese IME composition; verify DevTools are unreachable in a packaged build; check the minimum size in both themes; confirm logs contain no sensitive data after a session of normal use and induced errors.
5. After Phase B (if performed): packaged-app checklist from Step 6 for each OS you can run, with real results; package contents listing; size report.
6. Self-review the diff against `.agent/workflows/code-review.md`.

## Step 12: Final report (format per `AGENT.md`)

1. **Summary** of what was implemented, by phase.
2. **Files changed** (NEW / MODIFY / REMOVED) with one-line purposes.
3. **Security audit results**: link to the report, the inventories (IPC, preload), findings fixed, residual risks.
4. **Decisions made** (error handling thresholds, shortcut map, window defaults, dev/prod separation, removal of `stream:*`, diagnostics IPC kept or skipped, logging approach) with the reason for each.
5. **Electron API verification table**: each "verify" item, the installed Electron version, the finding, and the doc source.
6. **Checks performed** with actual results, per OS for packaging; anything not run, with the reason.
7. **Security checklist** results (Step 7), item by item.
8. **Packaging summary**: tool, targets, artifacts, sizes, contents policy, fuses applied or proposed, signing/notarization documentation location, and per-platform status (built and tested / built, not run / not built).
9. **Roadmap close-out**: for each of F0-F8 the status and the list of its open questions that remain open; known limitations (for example unencrypted chats on disk, unsigned builds, Vietnamese not among NVIDIA's listed languages, `$` currency ambiguity from F7); items intentionally deferred (first-run API key popup, auto-update, search, export, regenerate/edit, diagrams).
10. **Open questions** for me, at minimum: signing certificates and distribution channel, whether to add auto-update later, whether to add encryption at rest for chats, whether to keep `external:open`, whether to adopt an E2E framework, and final branding assets.
11. **Manual verification steps** for me.

## Stop condition

If you stopped at the Phase B approval gate, report Phase A completely and WAIT for my decision on the packager and dependencies. Otherwise, after the final report, STOP. Do not start any new feature. Wait for my review and approval.
