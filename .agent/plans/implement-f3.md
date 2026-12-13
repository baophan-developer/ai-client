# Task: Implement F3 - Streaming Chat Responses (Main, Preload, Renderer Stream Client)

## Role

You are a senior full-stack engineer on the "NVIDIA AI Agent" project (Electron, React.js, TypeScript). Your job is to IMPLEMENT feature F3 exactly as scoped below, following the project's rules and the approved plan. Do not implement anything outside F3.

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
3. Read the approved plans if they exist:
    - `.agent/plans/plan.md` (F3 section and the shared contracts, especially the `requestId` convention and the IPC error shape)
    - `.agent/plans/implement-f3.md` (the detailed F3 plan)
    - `.agent/design/layout-design.md` (where the Stop button and the Thinking section will live, for context only)
      If the detailed F3 plan does not exist, STOP and tell me. Do not improvise a plan.
4. If any other listed file does not exist, say so explicitly and continue with what is available. Do not invent its content.
5. Inspect the repository and verify the current state. Verify that F0, F1 and F2 are actually done:
    - The NVIDIA client, provider boundary, request builder, response/error normalization, constants module, shared types, and the Main-only credential getter exist and their tests pass.
    - `chat:send` (non-streaming) and `connection:check` work as designed and the preload exposes only the expected methods.
      If a prerequisite is missing in a way that blocks F3, STOP and report exactly what is missing. Do not rebuild F0/F1/F2 pieces inside F3. Reuse F2's request builder, error mapper, constants, and key-handling rules; do not duplicate them.

## Step 2: Feature scope

### Goal

Main can send a streaming chat request to the NVIDIA model and deliver the model's reasoning text and answer text to the Renderer incrementally, over IPC events tied to a `requestId`, with support for aborting an in-flight stream and with guaranteed cleanup. The Renderer has a typed stream client and store that the future chat UI (F6) will use.

### In scope

1. **Main: SSE stream parsing** as a pure, well-tested module (see Step 5).
2. **Main: streaming NVIDIA call** using Axios (Main only) with `stream: true`, built on F2's request builder and error mapper, behind the existing provider boundary (extend the interface minimally for streaming; no multi-provider machinery).
3. **Main: stream manager** that tracks active streams by `requestId`, enforces limits, supports abort, and cleans up on completion, error, abort, window close, renderer reload/crash.
4. **IPC**: start, abort, and event delivery (contract in Step 4). All payloads validated with Zod in Main.
5. **Preload**: a narrow typed API: start a stream, abort a stream, subscribe to stream events (returning an unsubscribe function). No raw `ipcRenderer`, no `IpcRendererEvent` objects exposed, no generic channel access.
6. **Renderer: stream client** (a small service/hook) and a **Zustand stream store** holding per-request state: status, accumulated `content`, accumulated `reasoning`, final metadata, and a normalized error. Updates to the store are throttled/batched so React does not re-render for every tiny delta.
7. Tests per `testing.md`.

### Out of scope (DO NOT do)

- Any chat UI: composer, message list, Stop button, Thinking section, message rendering (F6, F7). Do not add a dev-only chat screen or any dead control.
- Sessions, persistence of messages or partial responses (F4, F5). The stream store is in-memory only.
- Retrying or resuming streams, queues, request prioritization, multi-provider support, tool calling, structured output.
- Parsing reasoning out of `content` using tags such as `<think>` (not confirmed for the hosted endpoint; see Step 3).
- Changes to F1/F2 behavior or Electron security settings, or new preload surface beyond Step 4.
- New dependencies. Unrelated refactors.

## Step 3: NVIDIA API facts

### Confirmed (hosted endpoint, official build.nvidia.com model page)

- Base URL `https://integrate.api.nvidia.com/v1`, OpenAI-compatible `chat.completions`; fixed model `nvidia/nemotron-3-ultra-550b-a55b`.
- Streaming via `stream: true`.
- In streamed chunks: reasoning text arrives in `choices[0].delta.reasoning_content` and answer text in `choices[0].delta.content`. They are separate fields and must be accumulated separately.
- Some streamed chunks have NO `choices` (or an empty `choices`); the parser must skip them safely.
- Thinking is controlled by `chat_template_kwargs.enable_thinking` (F2 already builds this from `ThinkingMode`).

### NOT confirmed. Verify before coding the affected part (read the official API Reference / NIM docs; only fetch URLs present in the repo docs or reached via search; do not guess URLs). Record each finding with its source, or mark "UNVERIFIED" and keep the code tolerant:

1. The exact wire format: SSE `data:` lines, the terminator (expected `data: [DONE]`), comment/keep-alive lines, `event:` fields, CRLF vs LF.
2. Whether the final chunk carries `finish_reason` and `usage`, and whether `stream_options` (e.g., `include_usage`) is needed or supported. Do not send `stream_options` unless verified.
3. How an error is reported mid-stream (an error object inside a `data:` line? the connection closing?) and how errors are reported BEFORE the stream starts (HTTP status with a JSON body).
4. Idle gaps: how long the endpoint may stay silent during reasoning, to choose the idle timeout.
5. Whether reasoning can appear inline in `content` (for example with think tags) on the hosted endpoint. Default: NO heuristic parsing. If you find evidence, report it and ask me; do not implement it silently.
6. Whether `role` or other fields appear in deltas that need handling.

Rules for unverified items: put every API-specific value (terminator string, timeouts, size limits) in the existing constants module with a comment "source: <doc URL>" or "UNVERIFIED". Never hardcode vendor-specific values elsewhere. Fixtures built from assumed wire formats must be labeled as assumed in a comment.

## Step 4: Contracts (adapt names to repository conventions; follow the master roadmap's shared contracts if they exist)

```ts
type StreamStartRequest = {
    messages: ChatMessageInput[] // same validation as F2 (history = role + content only, never reasoning)
    settings: GenerationSettings // re-validated in Main
}

// Main generates or accepts the requestId per the roadmap convention.
// If the roadmap says the Renderer proposes it: validate as a UUID and reject duplicates of an active id.
type StreamStartResponse =
    { ok: true; data: { requestId: string } } | { ok: false; error: ApiError } // precondition failures, e.g. NOT_CONFIGURED, INVALID_INPUT, TOO_MANY_STREAMS

type StreamEvent =
    | { requestId: string; seq: number; type: 'started' }
    | { requestId: string; seq: number; type: 'delta'; reasoning?: string; content?: string } // batched text, never raw chunks
    | { requestId: string; seq: number; type: 'done'; finishReason?: string; usage?: Usage }
    | { requestId: string; seq: number; type: 'error'; error: ApiError; partial: boolean }
    | { requestId: string; seq: number; type: 'aborted' }

// Exactly one terminal event ('done' | 'error' | 'aborted') per stream, always the last one.
// seq starts at 0 and increases by 1 per event for a given requestId.

// Abort:
// stream:abort({ requestId }) -> { ok: true } (idempotent; unknown, finished, or already-aborted ids are NOT errors)
```

Add `TOO_MANY_STREAMS` (and any other new codes) to the shared error-code list and the Vietnamese strings module.

Hard rules for the contracts:

- The Renderer never sends an API key, base URL, model ID, or header. Main alone decides them (as in F2).
- Events are sent ONLY to the webContents that started the stream, never broadcast.
- No event, error, or log may contain the API key, the Authorization header, raw request bodies, or raw response bodies. Only normalized `ApiError` objects cross IPC.
- Event payloads contain only the fields above; no raw chunks, no Axios objects.

## Step 5: Implementation requirements

### Main: SSE parser (pure module, no Electron/Axios imports)

- Input: byte chunks (`Uint8Array`/Buffer) in arbitrary splits. Output: parsed events.
- Decode with a streaming-capable UTF-8 decoder so multi-byte characters split across chunks are not corrupted (important for Vietnamese and CJK text).
- Handle: events split across chunks at any byte position; multiple events in one chunk; CRLF/LF/CR line endings; comment lines; empty lines as event boundaries; multi-line `data:` fields per the SSE rules; the terminator; a stream that ends without a terminator; trailing partial data at end of stream (treat per the verified format and report how); a bounded internal buffer (reject or error if one event exceeds a maximum size).
- A second pure function maps a parsed JSON payload to `{ reasoning?, content?, finishReason?, usage?, error? }`, validated defensively with Zod: chunks without `choices`, empty `choices`, `delta` without text, `content: null`, unknown extra fields, and malformed JSON must never crash the stream. Decide and document whether a malformed single event is skipped or fatal (recommended: skip and count, but fail the stream if the malformed ratio or a consecutive count exceeds a small constant; report the choice).

### Main: streaming client

- Use Axios with `responseType: 'stream'` and an `AbortSignal` created per request. The Authorization header and key handling follow F2's rules exactly (key fetched per request from the Main-only getter, never cached, never logged, never present in thrown/returned errors).
- With a streaming response type, an HTTP error response arrives as a stream. Read it with a strict byte cap, parse it safely, pass it through F2's error mapper, and never forward raw body text. Discard the original Axios error object (it embeds headers).
- Timeouts: a connect/response-start timeout, an IDLE timeout (no bytes received for N seconds, reset on every chunk), and an optional overall maximum duration; all from the constants module. Timeouts produce `TIMEOUT` errors with `partial` set correctly.
- Cap the total accumulated size per stream (constant) to protect memory; exceeding it ends the stream with a normalized error and closes the connection.
- On abort, destroy the upstream response stream/socket so the HTTP connection actually closes (verify in a test with a fake stream that `destroy` was called). After abort, emit exactly one `aborted` event and nothing else.
- A stream that ends cleanly without a terminal marker but with accumulated content: handle per the verified format; report your choice.

### Main: stream manager

- Registry of active streams keyed by `requestId`, each holding its AbortController, its sender (webContents id), and its event sequence counter.
- Limits (constants): maximum concurrent streams overall and per window. Starting beyond the limit returns `TOO_MANY_STREAMS` without any network call.
- Duplicate `requestId` of an active stream is rejected.
- **Event batching**: accumulate small deltas and flush to the Renderer at a fixed short interval (constant, e.g., tens of milliseconds) and always flush before sending a terminal event, so no text is lost and order is preserved. Reasoning and content deltas stay distinguishable, and their relative order is preserved.
- **Cleanup guarantees**: an entry is removed and all timers/listeners released on done, error, abort, sender `destroyed`, sender `render-process-gone`, and navigation/reload of the sender. If the sender is gone, abort the upstream request and send nothing. Verify there are no leaked timers or listeners after every terminal path (test it).
- Sending events must be safe if the webContents is destroyed mid-stream (check `isDestroyed()`), and must not throw.
- Sender validation per `security.md` on start and abort. A window may abort only streams it started.
- App quit: abort all active streams cleanly if `architecture.md` provides a lifecycle hook for it; otherwise report it as a suggestion for F8.

### IPC handlers (Main)

- `stream:start` (name per conventions): validate, check preconditions (`NOT_CONFIGURED`, secure storage unavailable, limits) BEFORE any network call, register the stream, start it asynchronously, and return the `requestId` immediately. Errors that happen after the response is returned arrive as `error` events.
- `stream:abort`: validate, idempotent.
- Events are delivered on one channel (name per conventions) via `webContents.send`.

### Preload

- Expose exactly: `stream.start(request)`, `stream.abort(requestId)`, and `stream.onEvent(callback) -> unsubscribe`.
- Wrap the callback so only the validated plain event payload is passed through (never the Electron event object). Make `unsubscribe` remove exactly that listener. Guard against registering the same wrapper twice and against listener accumulation.
- Update the Renderer's global type declarations. Do not remove or change existing preload methods.

### Renderer: stream client and store

- A small stream client that calls `stream.start`, registers ONE shared event subscription (not one per request), routes events by `requestId`, and removes the subscription when no streams are active and on unmount/teardown.
- Zustand store: per-request state `{ status: 'starting' | 'streaming' | 'done' | 'error' | 'aborted', content, reasoning, finishReason?, usage?, error? }`, plus actions and selectors. Events are applied in `seq` order; duplicates or out-of-order lower `seq` values are ignored and counted for diagnostics; events for unknown or finished `requestId`s are ignored.
- **Update throttling**: coalesce store updates (for example with `requestAnimationFrame` or a short timer) so a burst of events results in at most one state update per frame, and always apply pending text before a terminal state is committed.
- Provide an `abort(requestId)` action wired to `stream.abort`, a way to clear finished requests (memory hygiene), and a bounded number of retained finished requests.
- Never put keys or raw errors in the store. Reasoning and content are plain strings; they are untrusted model output and must not be rendered as HTML here (rendering belongs to F7).
- Do NOT add UI. Expose a typed hook/selector API that F6 can consume (document its usage in JSDoc).

## Step 6: Security checklist (verify each item before reporting)

- [ ] The API key never reaches the Renderer, events, errors, logs, or test fixtures.
- [ ] Axios exists only in Main; the Renderer/Preload make no network calls.
- [ ] Original Axios errors and raw error bodies never cross IPC; only sanitized `ApiError` objects do.
- [ ] All IPC payloads are validated with Zod; sender validation on start and abort; a window can only abort its own streams.
- [ ] Events go only to the originating webContents; none is broadcast.
- [ ] Preload exposes only `start`, `abort`, `onEvent`; no raw `ipcRenderer`/event objects; unsubscribe works and listeners cannot accumulate.
- [ ] Limits enforced: concurrent streams, event size, accumulated size, request size.
- [ ] Upstream connection is destroyed on abort, on sender loss, and on app quit hook (if available).
- [ ] No message content, reasoning, or response bodies are written to logs.
- [ ] Electron hardening, CSP, and TLS verification untouched.
- [ ] Reasoning/content treated as untrusted text; nothing in F3 renders it as HTML.

## Step 7: Tests (per `testing.md`)

Use fake byte streams and an injected HTTP layer; do NOT call the real API in the default test run.

- **SSE parser**: byte-by-byte splitting of a full sample stream yields the same events as one-shot delivery; multi-byte UTF-8 characters (Vietnamese, CJK, emoji) split across chunks; multiple events per chunk; CRLF/LF; comments; multi-line `data`; the terminator; no terminator; trailing partial event; oversized event; malformed JSON; chunk without `choices`; empty `choices`; `content: null`; reasoning-only chunks; interleaved reasoning and content.
- **Streaming client**: pre-stream HTTP errors (401, 403, 404, 422, 429, 5xx) with error bodies delivered as streams are mapped through F2's mapper without leaking raw text; connect timeout; idle timeout (with fake timers); overall timeout; accumulated-size cap; network drop mid-stream gives `error` with `partial: true` and the partial text already delivered; abort before first byte, mid-stream, and after completion; upstream `destroy` called on abort.
- **Stream manager**: exactly one terminal event per stream; `seq` monotonic from 0; delta batching preserves order and loses no text (compare concatenated deltas to the full text); flush-before-terminal; concurrent streams do not mix; `TOO_MANY_STREAMS`; duplicate `requestId`; cleanup on done/error/abort/sender destroyed/render-process-gone/reload (assert no leftover timers or registry entries); sending to a destroyed webContents does not throw; a window cannot abort another window's stream.
- **Secret hygiene**: for every failure scenario, assert the key and Authorization header appear nowhere in events, errors, IPC responses, or captured logs.
- **IPC/preload**: valid and invalid payloads, precondition failures before any network call, `onEvent` unsubscribe, no listener accumulation across repeated subscribe/unsubscribe, preload exposes no other methods.
- **Renderer store/client**: in-order and out-of-order/duplicate `seq`, unknown `requestId`, status transitions, throttled updates (a burst of N events causes far fewer than N store notifications and the final state is complete), terminal event flushes pending text, abort action, cleanup of finished requests, single shared subscription lifecycle.
- Existing F0/F1/F2/shell tests still pass, unweakened.
- Optional live integration test: skipped by default, enabled only when an environment variable provides a key; it streams a short prompt through the real client and asserts reasoning/content arrive and a terminal event is emitted. It never prints the key. Do not run it unless I provide a key; list it as a manual step otherwise.
  Run the tests. Do not claim tests passed unless you ran them.

## Step 8: Process and constraints

- Work in this order: verify API docs (Step 3) -> constants and shared types/schemas -> SSE parser and payload mapper with tests -> streaming client with tests -> stream manager with tests -> IPC handlers and preload -> Renderer client and store with tests -> full verification. Verify each step before moving on.
- Follow dependency direction and directory rules from `architecture.md`. Do not move files across architectural boundaries without a stated reason.
- Do not add dependencies (Axios, Zod, Zustand are already approved). If you believe another package is required (for example an SSE parser library), STOP and ask me with a justification. Prefer the small pure parser described above.
- Do not rewrite the architecture, change the tech stack, or make unrelated changes.
- Follow the source-of-truth priority in `AGENT.md` section 6. If instructions, plans, docs, and existing code conflict, explain the conflict and propose a safe resolution; do not silently choose one.
- If a requirement is unclear and it affects architecture or security, ask instead of assuming.
- Do not claim that streaming works against the live API unless you actually ran it. Without a real key you cannot; say so plainly and list the live verification as a manual step.

## Step 9: Verification (run and report actual results)

1. `tsc --noEmit`
2. Lint
3. Full test suite
4. Build (if a build script exists)
5. Confirm by search and test output that the key never appears in logs, snapshots, or fixtures (describe how you checked)
6. Leak check: report the number of active streams, timers, and IPC listeners after a scripted sequence of done/error/abort/window-destroy scenarios (via tests)
7. Manual verification steps for me (with my own key, since there is no chat UI yet): run the opt-in live integration test; confirm in DevTools that the Renderer makes no requests to NVIDIA; confirm that closing the window mid-stream stops the upstream request (observe in the live test or logs without sensitive data)
8. Self-review the diff against `.agent/workflows/code-review.md`

## Step 10: Final report (format per `AGENT.md`)

1. **Summary** of what was implemented.
2. **Files changed** (NEW / MODIFY) with one-line purposes.
3. **API verification table**: each item from Step 3 "NOT confirmed", with the finding and source URL, or "UNVERIFIED" and how the code stays tolerant.
4. **Key decisions**: constants chosen (timeouts, limits, batching interval, throttling), handling of malformed events, handling of streams ending without a terminator, how seq/ordering works, how the shared subscription is managed.
5. **Checks performed** with actual results; anything not run, with the reason (including live API checks).
6. **Security checklist** results (Step 6), item by item.
7. **Contract for F6**: the exact hook/selector/action API the chat UI should use, with a short usage example in JSDoc form.
8. **Known limitations** and deviations from the plan.
9. **Open questions**, at minimum: any UNVERIFIED API item, whether reasoning can appear inline in `content`, whether `stream_options`/usage is needed, app-quit abort hook for F8, and whether partial responses should be persisted when interrupted (F4).
10. **Manual verification steps** for me.

## Stop condition

After the final report, STOP. Do not start F4 or any other feature, and do not build any chat UI. Wait for my review and approval.
