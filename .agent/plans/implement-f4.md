# Task: Implement F4 - Local JSON Persistence (Storage Layer, Versioned Schemas, Recovery)

## Role

You are a senior full-stack engineer on the "NVIDIA AI Agent" project (Electron, React.js, TypeScript). Your job is to IMPLEMENT feature F4 exactly as scoped below, following the project's rules and the approved plan. Do not implement anything outside F4.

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
3. Read the approved plans if they exist:
    - `.agent/plans/plan.md` (F4 and F5 sections, shared contracts: message model, session model, settings model, IPC error shape)
    - `.agent/design/layout-design.md` (the reserved place for the persistence recovery notice)
    - `.agent/plans/implement-f4.md` (the detailed F4 plan)
      If the detailed F4 plan does not exist, STOP and tell me. Do not improvise a plan.
4. If any other listed file does not exist, say so explicitly and continue with what is available. Do not invent its content.
5. Inspect the repository and verify the current state:
    - F0, F1, F2, F3 and the UI shell task are done (check, do not assume).
    - Where `architecture.md` says persistent data and user preferences must live, and whether any storage code, file paths, or `userData` usage already exist (including F1's credential file). Reuse existing helpers (atomic write, path utilities, logging) instead of duplicating them.
    - Whether the Main entry already has app lifecycle hooks (`before-quit`, `window-all-closed`, single-instance lock).
      If a prerequisite is missing in a way that blocks F4, STOP and report exactly what is missing. Do not rebuild earlier features inside F4.

## Step 2: Feature scope

### Goal

The app stores chat data and user preferences on disk as local JSON in the Electron `userData` area, reliably: writes are atomic, files are versioned and validated, corrupted or newer-format data never crashes the app and is never silently destroyed, frequent updates during streaming are debounced, and pending data is flushed on exit. Later features (F5, F6) build session management and the chat UI on top of this layer.

### In scope

1. **Main: file store primitives**: atomic JSON read/write, per-file serialized write queue, bounded retries, stale temp-file cleanup, size limits.
2. **Versioned schemas (Zod)** for: the session index, a session file (messages), and the preferences file; a migration framework (pure functions) with at least a tested v1 and a tested example migration path (see Step 5).
3. **Main: chat repository** (internal API, no IPC): operations needed by F5/F6, with debounced persistence (Step 5).
4. **Main: preferences service**: persisted generation settings and theme, with a narrow IPC (Step 4).
5. **Recovery**: corrupted file quarantine, index rebuild from session files, orphan handling, interrupted-message normalization, newer-version protection (Step 5).
6. **Flush on exit**: pending writes flushed on quit/close.
7. **Storage status IPC + Renderer**: a non-sensitive status/notice mechanism, the persisted preferences wiring in the Renderer (replacing the in-memory-only behavior of generation settings and theme), and the recovery notice banner in the reserved shell location.
8. Tests per `testing.md`.

### Out of scope (DO NOT do)

- Session management features and their IPC: create/rename/delete/switch from the UI, auto-title logic, ordering logic beyond storing the fields, the sidebar list (F5). The repository methods exist and are tested, but are NOT exposed through IPC/preload in F4 (preferences and storage status are the only new IPC).
- Chat UI, wiring streams into messages (F5/F6), message rendering (F7).
- Encryption of chat data, import/export/backup UI, search, cloud sync, SQLite or any database, migration of data from other apps.
- Changes to F1's credential file or its behavior. Credentials must NEVER be written into any file created by F4.
- New dependencies, unrelated refactors, changes to Electron security settings.

## Step 3: Storage layout decision

Follow `architecture.md` if it defines a layout. Otherwise use this default and report it as a decision:

<userData>/data/
preferences.json # { schemaVersion, generationSettings, theme }
sessions/
index.json # { schemaVersion, sessions: [ { id, title, createdAt, updatedAt, messageCount } ] }
<sessionId>.json # { schemaVersion, id, title, createdAt, updatedAt, messages: [...] }
quarantine/ # corrupted/unreadable files moved here, bounded count and age

Rationale to keep in the code comments: during streaming only one small session file is rewritten, and the sidebar needs only the index. If you find a strong reason to prefer another layout (for example, the plan or architecture file says single file), follow the plan and explain.

Rules:

- The data directory name and filenames are constants. Never create paths from untrusted input: session ids MUST be validated as UUIDs (or the project's id format) before being used in a filename; reject anything else. Verify with path-traversal tests (`../`, absolute paths, separators, null bytes, very long ids, Windows reserved names).
- Resolve and assert that every file path stays inside the data directory.
- File permissions: owner-only where the platform supports it (best effort on Windows; report the limitation).
- Do not store absolute paths inside the JSON files.

## Step 4: Contracts (adapt names to repository conventions; follow the master roadmap's shared contracts if they exist)

```ts
type MessageStatus = 'streaming' | 'complete' | 'interrupted' | 'error'

type StoredMessage = {
    id: string
    role: 'user' | 'assistant' | 'system'
    content: string
    reasoning?: string // separate from content, never sent back to the API
    status: MessageStatus // user messages are 'complete'
    createdAt: string // ISO 8601
    finishReason?: string
    usage?: { promptTokens?: number; completionTokens?: number; totalTokens?: number }
    error?: { code: string } // stable code only, never raw server text
}

type SessionIndexEntry = {
    id: string
    title: string
    createdAt: string
    updatedAt: string
    messageCount: number
}
type StoredSession = {
    schemaVersion: number
    id: string
    title: string
    createdAt: string
    updatedAt: string
    messages: StoredMessage[]
}

type StoredPreferences = {
    schemaVersion: number
    generationSettings: GenerationSettings // reuse F2's shared schema/type; do not redefine
    theme: 'light' | 'navy-dark' // match the theme ids already used by the shell
}

// Narrow IPC added in F4 (names per conventions; Zod-validated in Main; sender validated per security.md):
//   preferences:get   -> { ok: true, data: { generationSettings, theme } }
//   preferences:set   -> request is a partial { generationSettings?, theme? }, validated against the same schemas; returns the new full preferences
//   storage:status    -> { ok: true, data: StorageStatus }
//   storage:dismissNotice -> { notices: id[] } -> { ok: true }

type StorageNotice = {
    id: string
    kind:
        | 'DATA_RECOVERED'
        | 'DATA_QUARANTINED'
        | 'INDEX_REBUILT'
        | 'NEWER_VERSION_READ_ONLY'
        | 'WRITE_FAILING'
        | 'PREFERENCES_RESET'
    at: string
    // NO file paths, NO message text, NO raw error text
}
type StorageStatus = { readOnly: boolean; writeHealthy: boolean; notices: StorageNotice[] }
```

Hard rules for contracts:

- The Renderer never gets file paths, raw file contents, raw errors, or any capability to read/write arbitrary files.
- No chat data IPC in F4. The preload gains only the four methods above.
- `preferences:set` re-validates every field in Main (ranges from F2's schema). Invalid input returns `INVALID_INPUT` without touching disk.
- Stable error codes (extend the shared list and the Vietnamese strings module): e.g., `STORAGE_READ_FAILED`, `STORAGE_WRITE_FAILED`, `STORAGE_READ_ONLY`, `INVALID_INPUT`.

## Step 5: Implementation requirements

### Main: file store primitives

- **Atomic write**: write to a temp file in the SAME directory (unique name), flush to disk (`fsync` on the file handle), then rename over the target; on failure remove the temp file. On Windows, `rename` over an existing file can fail transiently (EPERM/EBUSY, antivirus): retry a small bounded number of times with short delays (constants), then surface a normalized failure. Never leave the target half-written.
- **Write queue**: serialize writes per target file (no two concurrent writes to the same path); a later write supersedes a queued earlier one for the same file (coalescing), but the last submitted state must always be the final state on disk.
- **Read**: size cap (constant) before parsing; parse JSON defensively; validate with Zod (strict objects: unknown keys handled per the migration rules, never merged into prototypes); results are plain data. Reject `__proto__`-style pollution attempts via validation, and test it.
- **Startup cleanup**: remove stale temp files left by a crash (only files matching the temp naming pattern and older than the current session start).
- Disk-full and permission errors map to normalized errors; the app keeps running with `writeHealthy: false` and a `WRITE_FAILING` notice; in-memory state remains authoritative until a write succeeds again (retry on next change, bounded; no tight retry loops).
- Never log message content, reasoning, titles, or file contents. Logs may contain file kinds, error codes, and sizes only.

### Schemas and migrations

- Every file carries `schemaVersion` (integer, starts at 1 for the first released format).
- Migrations are pure functions `vN -> vN+1`, chained, each with its own tests using frozen fixture objects. Provide the framework and at least one tested example migration (a clearly-labelled test-only v0->v1 or v1->v2 fixture migration is acceptable if no real migration exists yet). Do not invent product changes just to have a migration.
- Before migrating a file on disk, copy the original to `quarantine/` (or a `backups/` sibling, per the decision) with a bounded retention policy (constants), then write the migrated version atomically.
- **Newer-than-known version**: do NOT migrate, do NOT overwrite, do NOT quarantine. Load nothing from that file, mark the storage `readOnly` for that file, raise a `NEWER_VERSION_READ_ONLY` notice, and refuse writes to it. (This protects data after an app downgrade.)
- Message `content` and `reasoning` are stored as plain strings; enforce size limits per message and per session (constants); define behavior at the limit (reject the write with a normalized error; do not silently truncate).

### Recovery rules

- **Unreadable or invalid JSON / schema failure** in `index.json`, a session file, or `preferences.json`: move the file to `quarantine/` with a timestamped name (never delete), raise a notice, and continue with a safe state: preferences fall back to defaults (`PREFERENCES_RESET`); a bad session file is excluded and noted (`DATA_QUARANTINED`); a bad index triggers a rebuild.
- **Index rebuild**: scan `sessions/*.json`, validate each, rebuild the index (id, title, timestamps, count) from the valid files, write it atomically, raise `INDEX_REBUILT`. Session files not listed in the index are adopted; index entries whose file is missing are dropped (with a notice) .
- **Interrupted messages**: on startup, any stored message with `status: 'streaming'` is converted to `interrupted` (no stream can be running at startup) and persisted. Content already stored is preserved.
- **Quarantine retention**: keep at most N files / M days (constants); prune oldest first; never prune the file that was just quarantined in this run.
- Partial/duplicate/conflicting data never crashes startup; startup always completes with a defined state.

### Main: chat repository (internal)

- In-memory index loaded at startup; session files loaded lazily and cached with a bounded cache.
- Operations (internal TypeScript API; names per conventions): `listSessions()`, `getSession(id)`, `createSession({ id, title })`, `renameSession(id, title)`, `deleteSession(id)` (unlink; tolerate missing; update index atomically), `appendMessage(sessionId, message)`, `updateMessage(sessionId, messageId, patch)` (patch only `content`, `reasoning`, `status`, `finishReason`, `usage`, `error`), plus `flushAll()`.
- **Debounced persistence**: updates mark the session dirty; a trailing debounce with a maximum wait (constants) writes the session file; the index is updated with `updatedAt` and `messageCount` and written on its own debounce. Terminal-status updates (`complete`, `interrupted`, `error`) and structural changes (create, delete, rename) flush immediately. During a long stream the data on disk is never more than the max-wait interval stale.
- `updatedAt` changes only on real changes. Ids are validated (Step 3). Titles are length-limited and stored as plain text (never HTML).
- Operations on a read-only file fail with `STORAGE_READ_ONLY`.
- Messages order is preserved exactly; unicode (Vietnamese diacritics, CJK, emoji) round-trips byte-for-byte.

### Main: preferences service and IPC

- Load at startup (validated; invalid -> defaults + notice), cache in memory, debounce writes (short), flush on exit.
- Defaults for `generationSettings` come from F2's constants; default theme is Light.
- IPC handlers as in Step 4, in the location defined by `architecture.md`, Zod-validated, sender-validated.

### Lifecycle

- On `before-quit` (and window close when it is the last window, per `architecture.md`), flush all pending writes before the process exits, with a bounded timeout so quitting can never hang. Use the architecture's lifecycle location; if none exists, add a minimal hook in the Main entry and report it. If F3's stream manager exposes an abort-all, call it before flushing; otherwise do nothing about streams in F4 and say so.
- Single-instance: check whether the app already uses `requestSingleInstanceLock`. Two instances writing the same files can corrupt data. If it is missing, do NOT add it silently: report it as a risk with a proposed fix (it touches app startup behavior), unless the plan includes it.

### Renderer

1. **Preferences wiring**: at startup, load preferences through `preferences:get` BEFORE rendering the main UI (show a minimal neutral splash/loader per design-system, with a hard timeout fallback to defaults), hydrate the existing generation settings store and theme store, and apply the theme before first paint of the main UI so there is no wrong-theme flash. When the user changes a setting or the theme, save through `preferences:set` (debounced), show a sonner toast only on failure, and keep the in-memory value authoritative on failure.
2. **Recovery notice banner** in the reserved shell location: reads `storage:status` at startup and when notified; shows concise Vietnamese messages per notice kind (strings module); each notice is dismissible via `storage:dismissNotice`; `readOnly` and `writeHealthy: false` states are shown persistently until resolved; no file paths or raw text in the UI. Follow design-system and component-development conventions (JSDoc), reuse existing components.
3. No chat or session UI.

### Constants

Put all limits and timings in one constants module: debounce, max wait, retry counts/delays, file size caps, message/session size caps, quarantine retention, cache size. Comment the rationale next to each.

## Step 6: Security and privacy checklist (verify each item before reporting)

- [ ] The API key and any credential data are never read by, passed to, or written by F4 code; a test proves F4 files contain no credential material even when F1 is active.
- [ ] Session ids/filenames validated; no path traversal; every path asserted inside the data directory.
- [ ] The Renderer cannot read or write arbitrary files; preload exposes only the four new methods; payloads Zod-validated; sender validated.
- [ ] Raw file contents, file paths, and raw errors never cross IPC.
- [ ] Stored JSON is strictly validated on read; prototype pollution inputs rejected.
- [ ] Corrupted data is quarantined, never deleted or silently overwritten; newer-version files are never overwritten.
- [ ] Logs contain no chat content, titles, or file contents.
- [ ] Files are owner-only where supported; limitation on Windows documented.
- [ ] Chat data is stored UNENCRYPTED on disk (plain JSON). This is a deliberate scope decision; state it clearly in the report as a known limitation.
- [ ] Electron hardening, CSP, TLS settings untouched.

## Step 7: Tests (per `testing.md`)

Use a temporary directory per test and an injectable filesystem adapter for fault injection. Use fake timers for debounce.

- **Atomic write**: success; crash simulated between temp write and rename (target intact, stale temp cleaned on next start); write failure removes the temp file; EPERM/EBUSY on rename retried then succeeds; retries exhausted yields a normalized error; ENOSPC and permission denied; concurrent writes to one file serialize and the final content equals the last submitted state; coalescing never loses the last write.
- **Read/validation**: valid files; empty file; truncated JSON; wrong types; extra/unknown keys; prototype-pollution payloads; oversized file; file with BOM; unicode round trip (Vietnamese, CJK, emoji, very long strings).
- **Migrations**: each step with frozen fixtures; chain from the oldest version; backup created before migration; failure mid-migration leaves the original intact; newer-than-known version is read-only and never overwritten or quarantined.
- **Recovery**: corrupted preferences -> defaults + quarantine + notice; corrupted session file -> excluded + quarantined; missing/corrupt index -> rebuilt from session files; orphan session file adopted; index entry without file dropped; `streaming` messages become `interrupted` on startup and persisted; quarantine retention pruning; startup always completes.
- **Repository**: create/rename/delete/append/update behaviors; debounce (several updates -> one write; max wait forces a write during a continuous stream; terminal status flushes immediately); `flushAll` on quit writes pending data within the timeout; read-only file rejects writes; session limits; id validation including path traversal cases; message order preserved; `updatedAt`/`messageCount` consistency between index and session file.
- **Preferences + IPC**: get/set validation (ranges from F2's schema), partial updates, invalid payloads leave disk untouched, defaults on first run, sender validation, no extra preload methods, `storage:status` and notice dismissal.
- **Renderer**: startup hydration order (preferences applied before main UI), timeout fallback to defaults, theme applied without a wrong-theme render, debounced saves, failure keeps the in-memory value and shows a toast, banner states for each notice kind and for `readOnly`/`writeHealthy: false`, dismissal, and no file paths in rendered text.
- **Secret hygiene**: assert no credential material in any file or log produced during the F1+F4 combined scenario.
- Existing F0-F3 and shell tests still pass, unweakened.
  Run the tests. Do not claim tests passed unless you ran them.

## Step 8: Process and constraints

- Work in this order: constants, schemas and types -> file store primitives with tests -> migration framework with tests -> recovery logic with tests -> chat repository with tests -> preferences service, IPC and preload -> lifecycle flush -> Renderer hydration and banner -> full verification. Verify each step before moving on.
- Follow dependency direction and directory rules from `architecture.md`. Do not move files across architectural boundaries without a stated reason.
- Do not add dependencies: use Node's `fs/promises`, Zod and the existing stack. If you believe a package is required (for example a locking or storage library), STOP and ask me with a justification.
- Do not rewrite the architecture, change the tech stack, or make unrelated changes.
- Follow the source-of-truth priority in `AGENT.md` section 6. If instructions, plans, and existing code conflict, explain the conflict and propose a safe resolution; do not silently choose one.
- If a requirement is unclear and it affects architecture or security, ask instead of assuming.
- Do not claim crash-safety or cross-platform behavior that you did not test. Windows, macOS and Linux differences (rename semantics, permissions, path length) must be listed as manual verification steps if you cannot run them.

## Step 9: Verification (run and report actual results)

1. `tsc --noEmit`
2. Lint
3. Full test suite
4. Build (if a build script exists)
5. Confirm by search and test output that no credential material or chat content appears in logs, snapshots, or fixtures (describe how you checked)
6. Leak and hang check: timers, file handles and pending writes after scripted scenarios (success, failure, quit), and a quit-flush test showing that exit completes within the timeout
7. Manual verification steps for me: start the app, change theme and generation settings, restart and confirm they persist; hand-corrupt `preferences.json` and confirm defaults + banner + a quarantined file; delete `sessions/index.json` and confirm the rebuild notice (use a test seeding script or a repository test since there is no session UI yet); kill the process during activity and confirm the data files are valid JSON; check the files on each OS you can
8. Self-review the diff against `.agent/workflows/code-review.md`

## Step 10: Final report (format per `AGENT.md`)

1. **Summary** of what was implemented.
2. **Files changed** (NEW / MODIFY) with one-line purposes.
3. **Key decisions**: the storage layout chosen and why, all constants and their values, debounce and flush behavior, handling of newer-version files, quarantine retention, how startup hydration avoids the theme flash, what was done about quit/flush hooks, and single-instance findings.
4. **Resolved open questions** from earlier features: generation settings persistence, theme persistence, partial/interrupted message handling (schema and startup normalization; stream-to-message wiring remains for F5/F6).
5. **Checks performed** with actual results; anything not run, with the reason (including per-OS checks).
6. **Security and privacy checklist** results (Step 6), item by item, including the plain-text-on-disk limitation.
7. **Contract for F5/F6**: the repository's internal API (signatures, error codes, flush behavior, size limits) and how F5 should expose it over IPC.
8. **Known limitations** and deviations from the plan.
9. **Open questions**, at minimum: single-instance lock, whether chat data should be encrypted at rest, retention/size policy for very large histories, and whether titles/messages need a search index later.
10. **Manual verification steps** for me.

## Stop condition

After the final report, STOP. Do not start F5 or any other feature, and do not expose chat data through IPC. Wait for my review and approval.
