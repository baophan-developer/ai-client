# Task: Implement F6 - Chat UI (Orchestration in Main, Message List, Composer, Thinking Section, Stop/Retry, Empty and Error States)

## Role

You are a senior full-stack engineer on the "NVIDIA AI Agent" project (Electron, React.js, TypeScript). Your job is to IMPLEMENT feature F6 exactly as scoped below, following the project's rules and the approved plan. Do not implement anything outside F6.

## Step 1: Read before writing any code (mandatory)

1. Read `AGENT.md` at the repository root completely.
2. Read in full:
    - `.agent/rules/architecture.md`
    - `.agent/rules/coding-conventions.md`
    - `.agent/rules/security.md`
    - `.agent/rules/testing.md`
    - `.agent/workflows/create-feature.md`
    - `.agent/skills/ai-integration/SKILL.md`
    - `.agent/skills/react-development/SKILL.md`
    - `.agent/skills/component-development/SKILL.md` and `.agent/workflows/create-component.md`
    - `.agent/skills/design-system/SKILL.md`
3. Read the approved plans if they exist:
    - `.agent/plans/plan.md` (F6 and F7 sections, shared contracts)
    - `.agent/design/layout-design.md` (the chat panel frame, composer region, message region, empty states, slots)
    - `.agent/plans/implement-f6.md` (the detailed F6 plan)
      If the detailed F6 plan does not exist, STOP and tell me. Do not improvise a plan.
4. If any other listed file does not exist, say so explicitly and continue with what is available. Do not invent its content.
5. Inspect the repository and verify the current state. Do not assume:
    - F0-F5 and the UI shell task are done and their tests pass.
    - F2: request builder, response/error normalization, constants, generation settings schema.
    - F3: stream manager (start/abort, limits, batching, cleanup), event contract (`seq`, terminal events), Renderer stream client/store, throttling helpers. Find whether it exposes an "abort all" and how a stream's terminal event is observed in Main.
    - F4: chat repository API (`appendMessage`, `updateMessage`, `getSession`, flush behavior, size limits), message statuses, read-only/notice mechanism, preferences service (generation settings held in Main).
    - F5: session service, `maybeAutoTitle`, the sessions store hooks (`useActiveSessionId`, `useActiveSession`), `sessions.get`, the sidebar, change events.
      Reuse existing helpers, constants, strings module, result/error shapes and sender validation. Do not duplicate. If a prerequisite is missing in a way that blocks F6, STOP and report exactly what is missing. Do not rebuild earlier features inside F6.

## Step 2: Feature scope

### Goal

The user can hold a conversation in the active session: type a message, see the model's reasoning ("Thinking") and answer stream in, stop generation, retry a failed or interrupted answer, switch sessions while an answer is being generated, and close or crash the app without losing already-streamed text. Main owns sending, streaming and persistence; the Renderer displays state.

### In scope

1. **Main: chat orchestrator** that ties the session repository, the generation settings (from Main's preferences), the credential check, and F3's stream manager together (Step 5).
2. **IPC + preload** for chat actions and events (Step 4).
3. **Renderer: chat store** (messages of sessions, streaming state, drafts) with throttled updates.
4. **Chat panel UI**: header, scrollable message list with auto-scroll behavior, user and assistant message components, collapsible Thinking section, message states (streaming, error, interrupted, empty answer), composer with send/stop, empty and error states, read-only/no-key states.
5. **Sidebar indicator** for sessions that are currently generating (small addition to F5's list item).
6. **Required F5/D7 tasks**: bind `requestId` to `sessionId` and `messageId`; abort a session's stream before deleting that session; switch-while-streaming policy; Main-owned persistence of streamed messages; auto-title on the first user message.
7. **Lifecycle**: abort active streams and persist their partial state on app quit and on window close.
8. A single `MessageContent` component for displaying text (plain text in F6; F7 will replace its internals).
9. Tests per `testing.md`; update `.agent/plans/ui-design-mapping.md` (F3/F6 rows: implemented components and slots).

### Out of scope (DO NOT do)

- Markdown, GFM, math, syntax highlighting, code-block copy buttons, HTML rendering of any kind (F7). `MessageContent` renders PLAIN TEXT only (preserve line breaks with CSS; never `dangerouslySetInnerHTML`).
- Editing a sent message, regenerating a completed answer, message deletion, branching/versions, pinning, reactions, per-message copy button, feedback buttons, token usage display.
- File/image attachments, voice input, slash commands, mentions, prompt templates, a system prompt, model selection, tool calling, RAG, MCP, project context.
- Session search, export/import, changes to F4 schemas or `schemaVersion` (if a schema change seems unavoidable, STOP and ask me).
- New dependencies, unrelated refactors, changes to Electron security settings or to F1/F2/F3 behavior beyond the minimal, tested hooks listed in Step 5.

## Step 3: Behavior decisions (apply; list each in the final report)

- **D1 Main owns the flow**: the Renderer sends only `{ sessionId, text }`. Main validates, persists the user message, builds the API history FROM STORED DATA (never from Renderer-supplied messages), creates the assistant message placeholder, starts the stream, persists progress and the terminal state. The Renderer can never inject history, roles, settings, or system content.
- **D2 Preconditions are checked BEFORE anything is persisted**: session exists, storage not read-only/write-failing for that session, key configured and secure storage available, the session has no active stream, the stream limits of F3 are not exceeded, the text is valid. A failed precondition persists nothing and returns a normalized error.
- **D3 Message creation**: the user message is `complete`; the assistant placeholder is `streaming` with empty content. Ids are UUIDs created in Main. Content/reasoning are written to the repository as the stream progresses (using F4's debounce, so disk is at most the max-wait interval stale), and the terminal event writes the final state immediately.
- **D4 Terminal states**: `done` -> `complete` (+ `finishReason`, `usage` when present); `error` -> `error` with the stable error code, KEEPING the partial content/reasoning already streamed; user stop or app quit -> `interrupted`, keeping partial text; Renderer or window loss while streaming -> the stream is aborted by F3's sender-loss cleanup and the message is persisted as `interrupted`.
- **D5 Per-session single stream**: one active stream per session; a second submit/retry on the same session returns `SESSION_BUSY` (new stable code). Switching sessions never aborts anything.
- **D6 Switch-while-streaming**: allowed. The stream keeps running in Main and keeps persisting. The Renderer keeps live buffers for every streaming message in its store regardless of which session is visible; returning to a session shows the live state. The sidebar shows a subtle "generating" indicator on those sessions.
- **D7 Delete-while-streaming**: the session delete path (F5's service) must first abort the session's active stream, wait for its terminal event with a bounded timeout, then delete. Implement via a minimal, tested hook from the orchestrator into F5's delete flow; do not restructure F5. A late write after deletion must fail safely (normalized error, no crash, no resurrected file).
- **D8 History construction**: include user messages and assistant messages with status `complete`; EXCLUDE assistant messages with status `error`, `interrupted` or `streaming`, and NEVER include `reasoning`. Respect F2's request validation limits (message count, per-message and total size). If the history exceeds the limits, drop the OLDEST messages first (keeping the latest user message always) and return `historyTruncated: true`; if even the latest user message alone exceeds the limit, reject with `INVALID_INPUT` before persisting. The UI shows a small, dismissible note ("một phần hội thoại cũ không được gửi đi") on that answer. Do not summarize and do not compress.
- **D9 Retry**: allowed only when the LAST message of the session is an assistant message with status `error` or `interrupted` and no stream is active. Reuse the same assistant message id: reset it (`content: ''`, no reasoning, `status: 'streaming'`, error cleared) via the repository's update operation, then stream again with the history of all earlier messages. No retry for completed answers.
- **D10 Auto-title**: on the first user message of a session, call F5's `maybeAutoTitle(sessionId, text)` AFTER the user message is persisted and BEFORE/while streaming starts; failure to title never blocks sending.
- **D11 Generation settings**: Main reads the current generation settings from its preferences service at submit time (the Renderer does not pass them). A settings change affects only subsequent requests.
- **D12 Empty answer**: if a stream completes with empty `content` (for example reasoning consumed the budget), show a clear Vietnamese note under the Thinking section suggesting the user increase `max_tokens` or turn Thinking off; do not claim a cause that is not verified. Use F3's verified `finishReason` values if documented; if not, rely on empty content only.
- **D13 Text input rules**: the user text is plain text; trim leading/trailing blank lines but preserve internal whitespace and line breaks; reject empty/whitespace-only; maximum length from the constants (set to F2's per-message limit); normalize `\r\n` to `\n`; strip NUL and other control characters except `\n` and `\t`.
- **D14 Drafts**: the composer draft is kept per session in the Renderer store (in memory only, not persisted), restored when switching back, cleared after a successful send, kept after a failed send.

## Step 4: Contracts (adapt names to repository conventions; reuse the master roadmap's shared types and F3's event types)

```ts
// IPC requests (all Zod-validated in Main; sender validated per security.md; ids validated as UUIDs)
type ChatSubmitRequest = { sessionId: string; text: string }
type ChatSubmitResponse = Result<{
    userMessage: StoredMessage
    assistantMessage: StoredMessage // status 'streaming', empty content
    requestId: string
    historyTruncated: boolean
}>

type ChatAbortRequest = { sessionId: string } // idempotent; nothing active is not an error
type ChatAbortResponse = Result<{ aborted: boolean }>

type ChatRetryRequest = { sessionId: string }
type ChatRetryResponse = Result<{
    assistantMessage: StoredMessage
    requestId: string
    historyTruncated: boolean
}>

type ChatActiveStream = {
    sessionId: string
    messageId: string
    requestId: string
    content: string
    reasoning: string // current accumulated text, bounded by F3's size cap
    lastSeq: number // the Renderer applies only events with seq > lastSeq
}
type ChatGetActiveResponse = Result<{ streams: ChatActiveStream[] }> // used after a Renderer reload

// Event envelope (Main -> originating window): F3's StreamEvent plus routing ids
type ChatStreamEvent = StreamEvent & { sessionId: string; messageId: string }
// Exactly one terminal event ('done' | 'error' | 'aborted') per stream, always last; seq semantics as in F3.

// New stable error codes (extend the shared list and the Vietnamese strings module):
//   SESSION_BUSY, NOTHING_TO_RETRY   (reuse NOT_CONFIGURED, SECURE_STORAGE_UNAVAILABLE, SESSION_NOT_FOUND,
//   STORAGE_READ_ONLY, STORAGE_WRITE_FAILED, TOO_MANY_STREAMS, INVALID_INPUT and the API error codes from F2/F3)
```

Hard rules for the contracts:

- The Renderer never sends an API key, base URL, model ID, headers, settings, roles, or history. Main decides all of them.
- No event, error, or log contains the API key, the Authorization header, raw bodies, file paths, message text, or raw errors. Only normalized `ApiError` objects cross IPC.
- Events go only to the webContents that is displaying the app window that initiated the stream (and, if multiple windows are supported, only to windows that are allowed to see that session per architecture); never broadcast blindly. If the initiating sender is gone, the stream is aborted by F3's cleanup and the partial state is persisted as `interrupted`.
- The preload gains exactly: `chat.submit`, `chat.abort`, `chat.retry`, `chat.getActive`, and `chat.onEvent(callback) -> unsubscribe`. No generic channel access, no Electron event objects. The unsubscribe removes exactly its own listener and listeners cannot accumulate. Existing `stream.*` methods are left untouched (the UI does not use them).

## Step 5: Implementation requirements

### Main: chat orchestrator

- Depends on interfaces (repository, stream manager, credential/precondition checker, preferences, session service) so it can be tested with fakes. No Axios, no Electron imports in the pure logic.
- **Submit flow**: validate -> preconditions (D2) -> build history from stored messages plus the new text (D8) -> persist user message -> persist assistant placeholder -> `maybeAutoTitle` if this is the first user message (D10) -> start the stream via F3's manager with the settings from Main (D11) -> register `requestId <-> sessionId/messageId` in an active-streams map -> return the response. If the stream fails to START after persistence, finalize the assistant message as `error` with the code, emit the corresponding terminal event, and return the normalized error (the user message stays persisted).
- **Event handling**: subscribe to F3's per-stream events internally; accumulate `content` and `reasoning`; call the repository update with the accumulated text (F4 debounces); forward events to the window as `ChatStreamEvent`; on the terminal event, write the final state immediately, remove the map entry, and release listeners/timers. Guarantee exactly one terminal event and one final persistence per stream, even if the repository write fails (then keep the in-memory state authoritative, mark the session `writeHealthy: false` through F4's mechanism, and continue streaming to the UI).
- **Abort flow**: look up the active stream by `sessionId`, call F3's abort, wait for the terminal event (bounded timeout), persist as `interrupted`. Idempotent.
- **Retry flow** per D9.
- **Delete hook** per D7: expose `abortSessionAndWait(sessionId)`; F5's delete path calls it. Add the minimal change to F5's service and a test; do not otherwise modify F5.
- **Quit/close**: on `before-quit` and when the last window closes, abort all active streams, persist `interrupted` for each, then let F4's flush run (order: abort -> persist -> flush), all within a bounded timeout so quitting never hangs. Use the architecture's lifecycle location; if F3/F4 already added hooks, extend them instead of adding parallel ones.
- **Active snapshot** for `chat.getActive` (accumulated text and `lastSeq`), bounded in size.
- **Concurrency**: serialize operations per session (submit/retry/abort/delete race conditions must be deterministic); test them.
- Logging: only ids, codes, sizes, and durations. Never text.

### Renderer: chat store (Zustand; reuse F3's throttling approach)

- State per session: loaded messages (from `sessions.get`), `loadStatus` (`idle | loading | ready | error`), draft (D14), `historyTruncated` flags per assistant message, and the streaming buffers for messages currently streaming (content, reasoning, `lastSeq`, status).
- Actions: `loadSession(id)` (via `sessions.get`; after loading, reconcile with `chat.getActive` so a reloaded Renderer resumes live streams: seed buffers and apply only events with `seq > lastSeq`), `submit(text)`, `stop()`, `retry()`, `setDraft(id, text)`, plus an internal `applyEvent(event)`.
- One shared subscription to `chat.onEvent` for the app lifetime, with teardown and no duplicates under StrictMode or hot reload. Apply events in `seq` order per `requestId`; ignore duplicates, lower `seq`, and unknown ids (count them for diagnostics). Events for sessions that are not currently loaded still update the live buffers so switching back is seamless.
- **Update throttling**: coalesce store updates (rAF or short timer) so a burst of events results in at most one render per frame; flush pending text before committing a terminal state.
- Optimistic UI only for appending the user's message after `chat.submit` succeeds (use the persisted message returned by Main; do not invent ids). Failures return the draft to the composer and show a toast or inline error.
- Bound memory: drop live buffers of finished messages once merged into the loaded messages; limit cached loaded sessions (for example the most recent N; refetch on demand).
- Never store raw errors or keys. Reasoning and content are untrusted text and are only ever rendered as text.

### Renderer: UI (follow design-system and component-development conventions, including JSDoc; reuse existing components; no hardcoded colors)

1. **Chat panel** fills the chat region of the shell: header with the session title (read from the sessions store), message list, composer. Keep the slots documented in the UI mapping file.
2. **Message list**
    - `role="log"`-style semantics with `aria-busy` while streaming; avoid announcing every delta to screen readers: announce only start and completion via a visually hidden status element.
    - User messages and assistant messages styled per the design tokens (user bubble distinct from the assistant card; small role label or avatar per design). Time stamps in `vi-VN` format with absolute time in a tooltip.
    - **Auto-scroll ("stick to bottom")**: when the user is at (or near) the bottom, new content keeps the view pinned to the bottom; as soon as the user scrolls up, stop auto-scrolling and show a "Cuộn xuống tin mới nhất" floating button; clicking it (or sending a message) re-pins. Use `ResizeObserver`/scroll events with rAF; respect `prefers-reduced-motion` (no smooth scrolling then). On session switch, jump to the bottom without animation. No new dependencies.
    - Rows are memoized so only the streaming row re-renders on each update. Test with a conversation of several hundred messages for jank and report the practical limit (no virtualization library unless I approve).
    - Long unbroken strings, wide content and RTL/mixed-script text must not break the layout (wrap or scroll inside the row).
3. **Assistant message component**
    - **Thinking section** (collapsible, if `reasoning` is non-empty or the message is currently reasoning): header shows "Đang suy nghĩ…" with a subtle activity indicator while reasoning streams and no answer content has arrived; "Đã suy nghĩ" afterwards. It is expanded while reasoning streams with no content yet, auto-collapses when the answer content starts, unless the user toggled it manually (then respect their choice for that message). Use a proper disclosure pattern (`button` with `aria-expanded` and `aria-controls`), keyboard operable. Reasoning text is muted, plain text, scrollable with a max height.
    - Answer content via `MessageContent` (plain text).
    - **Streaming indicator** (typing/caret or subtle pulse; no motion under reduced-motion) until a terminal state.
    - **Error state** (`status: 'error'`): inline banner with a Vietnamese message chosen by error code (auth failed -> suggest checking the key in Settings with a link; rate limited -> try again later; network/timeout; server error; storage failure), and a "Thử lại" button when retry is allowed (D9). Partial content stays visible.
    - **Interrupted state**: clear label ("Đã dừng") with the partial content and a "Thử lại" button when allowed.
    - **Empty answer note** (D12) and the **history truncated note** (D8), both dismissible.
4. **Composer**
    - Auto-growing `textarea` (min 1-2 rows, max about 8 rows, then scrolls), labelled, with a visible hint about Enter / Shift+Enter (as in the design).
    - **Enter sends, Shift+Enter inserts a newline.** Never send while an IME composition is active (check `isComposing` and `keyCode === 229`; important for Vietnamese Telex/VNI and CJK input). Ctrl/Cmd+Enter behavior: do not add anything extra.
    - Send button disabled for empty/whitespace-only input, while a submit is pending, when the session is busy, or when preconditions are not met (no key, storage read-only/write-failing, secure storage unavailable) with a short explanation near the composer or a tooltip. When a stream is active in the CURRENT session, the Send button is replaced by a **Stop** button (accessible label, keyboard reachable); the textarea stays editable so the user can prepare the next message, but sending is blocked until the stream ends.
    - Paste inserts plain text only. Enforce the max length with a gentle counter shown near the limit, never silently truncating pasted text (show an error state instead).
    - Draft per session (D14). Focus: the composer is focused on app start, on session switch, after "Session mới" (use F5's documented extension point), and after sending; do not steal focus while the user is typing elsewhere (for example the inline rename in the sidebar).
5. **Empty and gating states** (reuse the shell's states; wire real conditions)
    - No API key configured (or secure storage unavailable): the main region shows a call to action linking to Settings and the composer is disabled with an explanation.
    - Active session with no messages: a neutral prompt-oriented empty state (no suggested prompts or templates).
    - Loading a session: skeleton; load error: message with a retry action; `SESSION_NOT_FOUND`: fall back to F5's selection logic.
    - Storage read-only/write-unhealthy: composer disabled with an explanation, banner from F4 remains the global message.
6. **Sidebar indicator**: in F5's list item add a small "generating" indicator (visually and for screen readers) for sessions with an active stream, driven by the chat store; nothing else about F5's UI changes.
7. UI copy only through the strings module (Vietnamese); where design text is unavailable, write concise copy and list those strings in the report.

### Existing code you must touch minimally (and test)

- F5 session service delete path (D7 hook), F5 list item (indicator), the app lifecycle hooks (quit abort/persist), and the shared error codes/strings. Nothing else.

## Step 6: Security checklist (verify each item before reporting)

- [ ] The API key never reaches the Renderer, events, errors, logs, or fixtures.
- [ ] The Renderer cannot supply history, roles, system text, generation settings, model, base URL or headers; Main builds the request from stored data.
- [ ] All IPC payloads Zod-validated; ids validated as UUIDs; text length and character rules enforced in Main; sender validated per `security.md`.
- [ ] Preload exposes exactly the five new `chat` methods; unsubscribe works; no listener accumulation; no Electron event objects.
- [ ] Events carry only the declared fields; no raw chunks, file paths, or raw errors.
- [ ] Reasoning and content are rendered strictly as plain text; no `dangerouslySetInnerHTML`, no markdown or HTML interpretation anywhere in F6; test with `<img src=x onerror=...>` and `<script>` payloads in user text, assistant text and reasoning.
- [ ] No message text, reasoning, titles or file paths appear in logs.
- [ ] Streams are aborted and partial state persisted on session delete, window close and app quit; no orphan upstream connections (verified in tests with fake streams).
- [ ] Writes after session deletion fail safely and never recreate files.
- [ ] Electron hardening, CSP and TLS settings untouched; the Renderer makes no network requests.

## Step 7: Tests (per `testing.md`)

Use fakes for the repository, the stream manager and the credential checker in orchestrator tests; fake timers for throttling and timeouts; do NOT call the real API in the default test run.

- **Orchestrator submit**: happy path ordering (user persisted -> placeholder persisted -> auto-title -> stream started), exact persisted states after done/error/abort/sender-loss; preconditions (no key, secure storage unavailable, read-only, missing session, `SESSION_BUSY`, `TOO_MANY_STREAMS`, invalid text) persist NOTHING; stream-start failure finalizes the assistant message as `error` and keeps the user message; repository write failure mid-stream keeps streaming and flags unhealthy storage; exactly one terminal event and one final persistence per stream; partial content preserved on error and abort; deltas accumulate in order (concatenation equals the full text); auto-title only on the first user message and never blocks sending.
- **History building (D8)**: includes only user + complete assistant messages, never reasoning, excludes error/interrupted/streaming assistants; truncation drops the oldest first, sets `historyTruncated`, always keeps the latest user message; an oversize latest message is rejected before persisting.
- **Retry**: allowed only for a last assistant message in `error`/`interrupted`; same message id reused and reset; `NOTHING_TO_RETRY` otherwise; busy session rejected.
- **Abort/delete/quit**: abort idempotency; abort waits for the terminal event with a timeout; deleting a streaming session aborts first, then deletes; a late write after deletion does not resurrect the file; quit aborts all, persists `interrupted`, flushes, within the timeout and without hanging; concurrent submit vs delete vs abort on one session behave deterministically.
- **IPC/preload**: valid and invalid payloads (bad UUID, traversal strings, empty/oversized text, control characters, extra keys), sender validation, error mapping, exactly five preload methods, subscribe/unsubscribe lifecycle with no leaks across repeated cycles, event routing only to the originating window, `getActive` snapshot content and bounds.
- **Secret hygiene**: for every failure scenario, assert the key and Authorization header appear nowhere in events, errors, persisted files or captured logs; message text never appears in logs.
- **Chat store**: load/reconcile with `getActive` after a simulated reload (resume live stream, apply only `seq > lastSeq`), in-order/duplicate/out-of-order events, unknown ids ignored, live buffers for non-visible sessions, throttling (a burst of N events yields far fewer than N notifications and the final state is complete), terminal flush, drafts per session, optimistic submit with persisted ids from Main, rollback of draft on failure, bounded memory, single shared subscription under double mount.
- **Components**: composer (Enter, Shift+Enter, IME composition does not send, disabled states and explanations, Stop replaces Send during streaming, paste as plain text, length limit behavior, focus rules, draft restore); message list (render order, auto-scroll pinned vs unpinned, "Cuộn xuống" button, re-pin on send, reduced-motion path, long unbroken strings, large lists); Thinking section (expanded while reasoning streams, auto-collapse when content starts, manual toggle respected, ARIA attributes, keyboard operation); error and interrupted states per error code with retry visibility rules; empty-answer and truncated-history notes; no-key and read-only gating; sidebar generating indicator; XSS payloads render as text only.
- Existing F0-F5 and shell tests still pass, unweakened.
- Optional live end-to-end test: skipped by default, enabled only when an environment variable provides a key; sends one short message through the real stack in a temporary data directory, asserts reasoning/content stream, persistence, and a terminal state. Never prints the key. Do not run it unless I provide a key; otherwise list it as a manual step.
  Run the tests. Do not claim tests passed unless you ran them.

## Step 8: Process and constraints

- Work in this order: constants, shared types, error codes and strings -> pure history builder, input sanitizer and state helpers with tests -> orchestrator with tests -> F5 delete hook and lifecycle hooks with tests -> IPC handlers and preload with tests -> Renderer chat store with tests -> message components and Thinking section -> composer -> chat panel wiring, empty/gating states, sidebar indicator -> UI mapping doc update -> full verification. Verify each step before moving on.
- Follow dependency direction and directory rules from `architecture.md`. Do not move files across architectural boundaries without a stated reason.
- Do not add dependencies. Use the existing stack and built-in browser APIs (`ResizeObserver`, `Intl`, etc.). If you believe a package is required (for example list virtualization), STOP and ask me with a justification.
- Do not rewrite the architecture, change the tech stack, change F4's schemas, or make unrelated changes.
- Follow the source-of-truth priority in `AGENT.md` section 6. If the design, the plan, the instruction files and existing code conflict, explain the conflict and propose a safe resolution; do not silently choose one.
- If a requirement is unclear and it affects architecture or security, ask instead of assuming.
- Do not claim that chat works against the live API unless you ran it. Without a real key you cannot; say so plainly and list the live verification as a manual step. Do not claim visual fidelity to the design unless you compared screenshots in both themes; otherwise provide a manual visual checklist.

## Step 9: Verification (run and report actual results)

1. `tsc --noEmit`
2. Lint
3. Full test suite
4. Build (if a build script exists)
5. Search the diff, logs and test output to confirm that no key, message text, reasoning or titles are logged (describe how you checked)
6. Leak check after scripted scenarios (done, error, abort, delete-while-streaming, window close, quit): number of active streams, timers and IPC listeners remaining; confirm no upstream connection remains open (via fakes)
7. Performance check: a 300+ message conversation and a long streamed answer; report observed behavior and any limit
8. Manual verification steps for me (with my own key): send a message and watch Thinking then the answer; stop mid-stream and confirm the partial text persists as "Đã dừng"; retry; switch sessions during a stream and return; delete a generating session; close the window mid-stream and reopen to confirm the partial text; kill the process mid-stream and confirm the data files remain valid; test Vietnamese typing with an IME (Telex/VNI) for Enter behavior; test no-key and read-only states; test an invalid key and a network drop; check both themes against the design; test keyboard-only use and a screen reader pass if possible. Note that NVIDIA does not list Vietnamese among the model's officially supported languages, so evaluate Vietnamese answer quality yourself.
9. Self-review the diff against `.agent/workflows/code-review.md`

## Step 10: Final report (format per `AGENT.md`)

1. **Summary** of what was implemented.
2. **Files changed** (NEW / MODIFY) with one-line purposes.
3. **Decisions D1-D14**: what you implemented for each, and any deviation with the reason.
4. **Design-to-implementation mapping**: chat panel elements implemented, adapted (with reason) or not built (with reason); Vietnamese strings you wrote that need my review.
5. **Checks performed** with actual results; anything not run, with the reason (including live API checks).
6. **Security checklist** results (Step 6), item by item.
7. **Contract for F7**: the exact `MessageContent` component API (props, where it is used for answers and for reasoning), what the plain-text implementation does, and what F7 must handle (sanitization, streaming performance, per-block memoization).
8. **Contract for F8**: lifecycle hooks added, the unused `stream.*` preload surface recommended for removal, error boundary needs, shortcut candidates (new session, focus composer, stop), and window minimum size.
9. **Known limitations** and deviations from the plan.
10. **Open questions**, at minimum: system prompt support, editing/regenerating completed answers, per-message copy, token usage display, list virtualization if long conversations are slow, multi-window behavior, and any UNVERIFIED API item that affected F6 (for example `finishReason` values).
11. **Manual verification steps** for me.

## Stop condition

After the final report, STOP. Do not start F7 or any other feature, and do not add markdown rendering. Wait for my review and approval.
