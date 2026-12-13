# Task: Implement F5 - Multi-Session Management (Session Service, IPC, Store, Sidebar UI)

## Role

You are a senior full-stack engineer on the "NVIDIA AI Agent" project (Electron, React.js, TypeScript). Your job is to IMPLEMENT feature F5 exactly as scoped below, following the project's rules and the approved plan. Do not implement anything outside F5.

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
    - `.agent/plans/plan.md` (F5 and F6 sections, shared contracts: session model, IPC error shape)
    - `.agent/design/layout-design.md` (the sidebar frame and its slots built in the UI shell task)
    - `.agent/plans/implement-f5.md` (the detailed F5 plan)
      If the detailed F5 plan does not exist, STOP and tell me. Do not improvise a plan.
4. If any other listed file does not exist, say so explicitly and continue with what is available. Do not invent its content.
5. Inspect the repository and verify the current state:
    - F0-F4 and the UI shell task are done (check; do not assume).
    - F4's chat repository exists with its documented internal API (`listSessions`, `getSession`, `createSession`, `renameSession`, `deleteSession`, flush behavior, size limits, error codes), the stored session/index schemas, and the read-only/notice mechanism.
    - The sidebar frame in the shell exposes the slots documented in the UI mapping file (title area, "new session" slot, scroll region, empty state).
    - Existing id/title validation, constants, strings module, shared IPC result shape, and sender validation helpers. Reuse them; do not duplicate.
      If a prerequisite is missing in a way that blocks F5, STOP and report exactly what is missing. Do not rebuild earlier features inside F5.

## Step 2: Feature scope

### Goal

The user can create, switch, rename and delete chat sessions from the sidebar; sessions are ordered by recent activity; the active session survives app restarts in the sense that the most recently active session is opened at startup; and Main exposes a tested auto-title capability that F6 will trigger on the first user message.

### In scope

1. **Main: session service** on top of F4's repository (business rules in Step 5).
2. **Auto-title**: a pure function plus a Main method (not wired to any message flow yet; see Step 5).
3. **IPC + preload**: five request/response methods and one change-notification subscription (Step 4).
4. **Renderer: sessions Zustand store** (list, active session, loading/error state, actions).
5. **Sidebar UI**: fill the shell's sidebar frame: "Sessions Chat" header, a functional "Session mới" button, the session list (title, relative time, active highlight), inline rename, delete with confirmation, empty/loading/error/read-only states, full keyboard and screen-reader support.
6. **Main region wiring (minimal)**: the main region receives the active session id and shows a neutral empty-conversation state with the session title. No chat UI.
7. Tests per `testing.md`; update `.agent/plans/ui-design-mapping.md` (F5 row: implemented slots/components).

### Out of scope (DO NOT do)

- Sending messages, composer, message list, Thinking section, Stop button, wiring streams to sessions or to stored messages (F6). No message-write IPC.
- Message rendering (F7).
- Session search/filter, pinning, folders/tags, date-group headers, drag-and-drop reordering, export/import, duplicate session, multi-select delete, undo-delete.
- Changing F4's schemas, `schemaVersion`, file layout, or adding migrations. If you believe a schema change is unavoidable, STOP and ask me.
- A last-opened-session field in storage (decided: use the most recently updated session).
- A message preview line in the list (the design shows one, but the F4 index has no preview field; do not add one in F5).
- New dependencies, unrelated refactors, changes to Electron security settings.

## Step 3: Behavior decisions (apply; list each in the final report)

- **D1 Ordering**: sort by `updatedAt` descending, ties broken by `createdAt` descending, then by id for stability. Renaming does NOT change `updatedAt` unless F4's repository already does so; follow F4's rule and test it. Document whether rename reorders the list.
- **D2 Startup selection**: after loading, activate the first session in the sorted list. If the list is empty (first run), automatically create one untitled session and activate it, guarding against a race that creates two (React StrictMode double effects, double IPC); test it.
- **D3 New session**: if the currently active session has `messageCount === 0`, activate/focus it instead of creating another. Otherwise create a new session via IPC, insert it at the top, activate it, and focus the (future) composer slot if one exists (document the extension point; do not build a composer).
- **D4 Default title**: use the default-title constant from the strings module (Vietnamese, e.g., "Cuộc trò chuyện mới"; confirm the exact string used by the design). If F4's schema requires a non-empty title, store this constant. The UI may show it with a muted style when the stored title equals the default.
- **D5 Auto-title rule**: the title is auto-generated only when ALL hold: the session's stored title equals the default-title constant, the session had zero messages before this call, and the provided message is the first user message. A user rename (to anything else) therefore prevents auto-title. A user who renames to exactly the default string accepts that auto-title may later overwrite it (document this edge case).
- **D6 Delete**: always asks for confirmation (design-system dialog, destructive style, names the session title safely as plain text). Deleting the active session activates the next session in the list (the one below it; if it was last, the one above; if none remain, apply D2 to create a fresh session). Deleting a non-active session does not change the active one.
- **D7 Busy sessions**: streams are not yet bound to sessions (F3 tracks `requestId` only), so F5 cannot know whether a session has an active stream. Do NOT guess or poll. Document as a REQUIRED F6 task: bind `requestId` to `sessionId`, abort a session's active stream before deleting it, and decide switch-session-while-streaming behavior. In F5, deleting while a stream might exist is harmless to storage (F4's repository rejects writes to a missing session with a normalized error; verify this with a test), but report it as a known limitation.
- **D8 Limits**: enforce a maximum number of sessions only if F4 defines one; otherwise define a conservative constant (document it) and return `SESSION_LIMIT_REACHED` (new stable code, Vietnamese message) from create when exceeded.
- **D9 Read-only storage**: when F4 reports the sessions area as read-only (newer version) or write-unhealthy, create/rename/delete are disabled in the UI with an explanatory tooltip/inline message (reuse the F4 notice banner for the global message); Main returns `STORAGE_READ_ONLY` if called anyway.
- **D10 Time display**: show relative time using `Intl.RelativeTimeFormat`/`Intl.DateTimeFormat` with the `vi-VN` locale (for example "vừa xong", "5 phút trước", "Hôm qua", then `dd/MM/yyyy`). Refresh relative labels on a coarse timer (for example every minute) with correct cleanup. Provide the absolute date/time in a tooltip. No date library.
- **D11 No URL routing for sessions**: keep the selected session in the Zustand store, not in the route, unless `architecture.md` says otherwise.

## Step 4: Contracts (adapt names to repository conventions; reuse the master roadmap's shared types)

```ts
// Reuse F4 types: SessionIndexEntry, StoredSession, StoredMessage.

type SessionsListResponse = Result<{ sessions: SessionIndexEntry[] }> // already sorted per D1
type SessionsCreateRequest = {} // Main generates the id (UUID); title is the default
type SessionsCreateResponse = Result<{ session: SessionIndexEntry }>
type SessionsRenameRequest = { id: string; title: string }
type SessionsRenameResponse = Result<{ session: SessionIndexEntry }>
type SessionsDeleteRequest = { id: string }
type SessionsDeleteResponse = Result<{ id: string }> // idempotent: deleting a missing id is ok
type SessionsGetRequest = { id: string }
type SessionsGetResponse = Result<{ session: StoredSession }> // read-only; F6 will display messages with it

// Change notifications (Main -> Renderer), minimal payloads, NO message content:
type SessionsChangedEvent =
    | { type: 'upserted'; session: SessionIndexEntry }
    | { type: 'removed'; id: string }
    | { type: 'reloaded' } // e.g., after an index rebuild: Renderer refetches the list

// New stable error codes (extend the shared list and the Vietnamese strings module):
//   SESSION_NOT_FOUND, SESSION_LIMIT_REACHED, INVALID_TITLE   (reuse INVALID_INPUT, STORAGE_READ_ONLY, STORAGE_WRITE_FAILED from F4)
```

Hard rules:

- All payloads validated with Zod in Main (UUID ids, title rules below); sender validated per `security.md`.
- The Renderer never sees file paths or raw errors. IPC results use the shared result/error shape.
- `sessions:get` returns data only; there is no IPC that writes messages in F5.
- Preload gains exactly: `sessions.list()`, `sessions.create()`, `sessions.rename(request)`, `sessions.delete(request)`, `sessions.get(request)`, and `sessions.onChanged(callback) -> unsubscribe`. No generic channel access, no Electron event objects exposed; the unsubscribe removes exactly its own listener and listeners cannot accumulate.
- `sessions:changed` is sent to the app's windows' webContents that are alive (check `isDestroyed()`); the payload contains index entries only.

## Step 5: Implementation requirements

### Main: session service

- A thin service over F4's repository: it owns the business rules D1, D4, D5, D8, D9 and emits change events. It must not duplicate the repository's persistence logic.
- **Title validation (`INVALID_TITLE`)**: trim; collapse internal whitespace runs and newlines to single spaces; reject empty after trimming; enforce the maximum length from F4's constants (in graphemes, not UTF-16 units); strip control characters and Unicode bidirectional override/isolate characters (U+202A-U+202E, U+2066-U+2069) and zero-width characters that could disguise text; titles are plain text and are never interpreted as markdown or HTML anywhere.
- `create`: id from a cryptographically random UUID source already used in the project; title = default; persists immediately (F4 flushes structural changes immediately); returns the index entry.
- `rename`, `delete`, `get`, `list` per the contracts; `delete` of a missing id returns ok (idempotent) and emits `removed` only if something was actually deleted.
- Serialize concurrent operations on the same session id (for example a rename racing a delete) so results are deterministic; test it.
- **Auto-title (pure function + service method)**:
    - `deriveTitle(text: string): string | null` is a PURE function with no Electron/IO imports. Steps: take the first meaningful line, strip leading markdown noise (heading markers, list bullets, quote markers, code-fence lines, surrounding backticks/asterisks/underscores), reduce URLs to their hostname, collapse whitespace, apply the same sanitization as title validation, truncate to the maximum title length at a word boundary where possible and otherwise at a grapheme boundary using `Intl.Segmenter` (never split surrogate pairs, combining marks, ZWJ emoji sequences or Vietnamese diacritics), append an ellipsis only when truncated. Return `null` when nothing meaningful remains (empty, punctuation only, only a code fence); in that case the default title is kept.
    - Service method `maybeAutoTitle(sessionId, firstUserMessageText)` applies rule D5 and emits `upserted`. It is internal (not exposed through IPC) and is NOT called by any flow in F5; F6 calls it when it appends the first user message. Provide it with a documented contract and tests.
- Subscribe to F4's recovery/rebuild signals if they exist (for example an index rebuilt at startup) and emit `reloaded`; if F4 offers no such hook, report it and do not modify F4 beyond a minimal, tested hook that the plan allows.

### IPC handlers and preload

- Register in the location defined by `architecture.md`, with Zod validation, sender validation, and consistent error mapping. Unexpected exceptions map to generic stable codes and sanitized logs (never titles or content).
- Limit payload sizes (title length, id format) before any work.

### Renderer: sessions store

- Zustand store: `sessions` (sorted array), `activeSessionId`, `status` (`idle | loading | ready | error`), `error`, per-operation pending flags (to disable buttons and prevent double submits), and actions: `load()`, `createSession()` (D3), `selectSession(id)`, `renameSession(id, title)`, `deleteSession(id)` (D6), plus an internal `applyChange(event)` for the change subscription.
- Optimistic updates only for rename (with rollback on failure and a toast); create/delete wait for the Main result.
- Apply `SessionsChangedEvent`s idempotently and keep the list sorted; `reloaded` triggers `load()`; ignore events for unknown shapes.
- One shared change subscription for the app lifetime, with proper teardown; no duplicate subscriptions under StrictMode or hot reload.
- Selectors/hooks for F6: `useActiveSessionId()`, `useActiveSession()` (index entry), and a documented extension point for "load messages of the active session via `sessions.get`" (do NOT call `sessions.get` from the sidebar; F6 owns message loading). Document these in JSDoc.
- Never store raw errors; map codes to Vietnamese messages through the strings module.

### Renderer: sidebar UI (follow design-system and component-development conventions, including JSDoc; reuse existing components)

- Header "Sessions Chat" with the functional "Session mới" button (loading/disabled states; disabled with an explanation when read-only per D9).
- Session list: each item shows the title (single line, truncated with a tooltip for the full title), the relative time (D10), and the active highlight per the design tokens. Items are keyboard focusable; exposing semantics: a labelled list/listbox with `aria-current`/`aria-selected` for the active item, and `aria-label`s on icon buttons.
- **Item actions**: rename and delete via an actions menu (visible on hover AND on keyboard focus, always reachable for touch/keyboard users) and keyboard shortcuts on the focused item: F2 = rename, Delete = delete (with confirmation), Enter/Space = select, ArrowUp/ArrowDown = move focus. Define and document the shortcuts; make sure they do not conflict with the composer or text inputs (they only act when the list item has focus).
- **Inline rename**: Enter saves, Escape cancels, blur saves (or cancels; choose one, document it); input is pre-selected; validation errors are shown inline using the `INVALID_TITLE` message; IME composition (Vietnamese, CJK input) must not trigger save on the Enter that confirms a composition (check `isComposing`); test it.
- **Delete confirmation**: dialog per design-system, destructive button, focus management (focus returns to a sensible element after closing; after deletion focus moves to the newly active item).
- States: loading skeleton, empty state (should be rare given D2; still handled), error state with a retry action, read-only state, and "pending" visuals during operations.
- Large lists: render efficiently for several hundred sessions without jank (CSS containment or simple windowing only if it needs no new dependency; otherwise just keep rows lightweight and memoized, and report the practical limit).
- Respect `prefers-reduced-motion`; verify contrast in both themes; no new hardcoded colors (design tokens only).
- Truncation must be safe for long titles with no spaces and for RTL/mixed-script text (verify layout does not break).

### Main region wiring

- The workspace main region reads the active session via the hook and shows a neutral state: the session title and the existing "no conversation yet" empty state (or the "no API key" state from F1/shell). No composer, no messages. Keep the slots documented in the UI mapping file intact for F6.

## Step 6: Security checklist (verify each item before reporting)

- [ ] Session ids are validated as UUIDs on every IPC call and never used to build a path outside the F4 layer; path traversal inputs are rejected.
- [ ] Titles are sanitized (control and bidi characters stripped), length-limited, stored and rendered as plain text; no `dangerouslySetInnerHTML`; no markdown/HTML interpretation.
- [ ] Preload exposes only the six `sessions` methods; unsubscribe works; no listener accumulation; no Electron event objects.
- [ ] All payloads Zod-validated in Main; sender validated; error shapes contain only stable codes.
- [ ] No file paths, raw errors, or message content in IPC change events or logs; titles are not written to logs.
- [ ] No message-write capability was added; `sessions:get` is read-only.
- [ ] Credentials are not touched by F5 code.
- [ ] Electron hardening, CSP, TLS settings untouched.

## Step 7: Tests (per `testing.md`)

Use F4's temporary-directory/fake-filesystem helpers for the service, and fake timers for time-based UI.

- **`deriveTitle` (pure)**: plain sentence; leading/trailing whitespace; multi-line (first meaningful line); markdown headings, bullets, quotes, code fences, inline code/bold; URL-only message; very long text; long text without spaces; Vietnamese with combining and precomposed diacritics; CJK; emoji including ZWJ sequences and flags (never split); RTL text and bidi control characters; zero-width characters; only punctuation or only a code fence (returns `null`); text exactly at the limit and one grapheme over.
- **Service**: create/list/get/rename/delete; ordering rules (D1) including ties; idempotent delete; `SESSION_NOT_FOUND`; limit (D8); read-only rejection (D9); title validation cases; concurrent rename-vs-delete and double-create determinism; auto-title rule D5 (only default title, only first message, user rename blocks it, rename-to-default edge case); change events emitted exactly once per real change; `reloaded` after an index rebuild; deleting a session then a late `updateMessage` through the F4 repository yields a normalized error (documents D7).
- **IPC/preload**: valid and invalid payloads (bad UUIDs, traversal strings, oversized titles, extra keys), sender validation, error mapping, exactly the six preload methods, subscribe/unsubscribe lifecycle with no listener leaks across repeated cycles.
- **Store**: load/sort; D2 first-run auto-create with a double-invocation guard; D3 create-reuses-empty-session; select; optimistic rename with rollback; D6 delete selection rules (middle, last, only session, non-active); event application idempotency and out-of-order tolerance; single shared subscription under double mount.
- **Components**: list rendering and active highlight; truncation and tooltip; relative time labels with fake timers and cleanup; keyboard navigation and shortcuts; inline rename (Enter, Escape, blur, validation error, IME composition not saving early); delete confirmation and focus management; menu reachable by keyboard; loading/empty/error/read-only states; disabled states during pending operations; no raw HTML rendered from a title like `<img src=x onerror=alert(1)>` (assert it appears as text); both themes snapshot-free assertions on token usage where practical.
- Existing F0-F4 and shell tests still pass, unweakened.
  Run the tests. Do not claim tests passed unless you ran them.

## Step 8: Process and constraints

- Work in this order: constants and shared types/codes -> `deriveTitle` with tests -> session service with tests -> IPC handlers and preload with tests -> Renderer store with tests -> sidebar components with tests -> main-region wiring -> UI mapping doc update -> full verification. Verify each step before moving on.
- Follow dependency direction and directory rules from `architecture.md`. Do not move files across architectural boundaries without a stated reason.
- Do not add dependencies. Use the existing stack (Zustand, React, shadcn/ui, lucide-react, sonner, Zod) and built-in `Intl`. If you believe a package is required (for example a virtualization or date library), STOP and ask me with a justification.
- Do not rewrite the architecture, change the tech stack, change F4's schemas, or make unrelated changes.
- Follow the source-of-truth priority in `AGENT.md` section 6. If the design, the plan, the instruction files and existing code conflict, explain the conflict and propose a safe resolution; do not silently choose one.
- If a requirement is unclear and it affects architecture or security, ask instead of assuming.
- Do not claim UI behavior matches the design unless you compared it. If you can run the app and capture screenshots in both themes, do so; otherwise provide a manual visual checklist.

## Step 9: Verification (run and report actual results)

1. `tsc --noEmit`
2. Lint
3. Full test suite
4. Build (if a build script exists)
5. Search the diff, logs and test output to confirm no titles or message content are logged (describe how you checked)
6. Listener/timer leak check after mount/unmount cycles and repeated subscribe/unsubscribe
7. Manual verification steps for me: first run creates exactly one session; "Session mới" on an empty session reuses it; create several sessions (use the UI) and confirm order; rename with Vietnamese diacritics, emoji, an extremely long title, and an HTML-like title; delete the active, a middle, and the last session; restart and confirm the most recently updated session opens; hand-corrupt `sessions/index.json` and confirm the rebuilt list appears; verify keyboard-only operation and a screen reader pass if possible; compare against the design in both themes
8. Self-review the diff against `.agent/workflows/code-review.md`

## Step 10: Final report (format per `AGENT.md`)

1. **Summary** of what was implemented.
2. **Files changed** (NEW / MODIFY) with one-line purposes.
3. **Decisions D1-D11**: what you implemented for each, and any deviation with the reason.
4. **Design-to-implementation mapping**: sidebar elements implemented, adapted (with reason) or not built (with reason), explicitly including the omitted message-preview line and a proposal for how to add it later (schema change plan for F4's index).
5. **Checks performed** with actual results; anything not run, with the reason.
6. **Security checklist** results (Step 6), item by item.
7. **Contract for F6**: the exact internal API (`maybeAutoTitle`, the repository's message operations), the hooks/selectors (`useActiveSessionId`, `useActiveSession`), the `sessions.get` usage, the change-event behavior, and the REQUIRED F6 tasks from D7 (bind `requestId` to `sessionId`, abort-before-delete, switch-while-streaming policy, main-owned persistence of streamed messages).
8. **Known limitations** and deviations from the plan.
9. **Open questions**, at minimum: whether F6 should persist streamed messages from Main (recommended, so a Renderer crash does not lose data), whether a preview field should be added to the index (schema bump), session count limit value, and whether session search is wanted later.
10. **Manual verification steps** for me.

## Stop condition

After the final report, STOP. Do not start F6 or any other feature, and do not build any chat input or message UI. Wait for my review and approval.
