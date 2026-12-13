# Task: Implement F2 - NVIDIA API Client (Non-Streaming) and Generation Settings

## Role

You are a senior full-stack engineer on the "NVIDIA AI Agent" project (Electron, React.js, TypeScript). Your job is to IMPLEMENT feature F2 exactly as scoped below, following the project's rules and the approved plan. Do not implement anything outside F2.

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
    - `.agent/plans/plan.md` (F2 section and shared contracts)
    - `.agent/design/layout-design.md` (where the generation settings section and the "Kiểm tra" slot live)
    - `.agent/plans/implement-f2.md` (the detailed F2 plan)
      If the detailed F2 plan does not exist, STOP and tell me. Do not improvise a plan.
4. If any other listed file does not exist, say so explicitly and continue with what is available. Do not invent its content.
5. Inspect the repository and verify the current state. Verify that:
    - F0 is done (secure BrowserWindow settings, working IPC through preload, test runner).
    - F1 is done: the Main-only credential getter exists and is NOT reachable via IPC; the credential status store exists; the Settings page has the API key card.
    - The UI shell task is done: the Settings page has a reserved place for the generation settings section and a slot for the "Kiểm tra" action on the key card.
      If a prerequisite is missing in a way that blocks F2, STOP and report exactly what is missing. Do not silently rebuild F0/F1/shell pieces inside F2.

## Step 2: Feature scope

### Goal

The Main process can send a non-streaming chat request to the NVIDIA model using the stored API key and return the model's answer (and its reasoning, when present) as a normalized result or a normalized, user-friendly error. The user can configure generation settings in Settings and run a connection check from the API key card.

### In scope

1. **Main: NVIDIA client service** using Axios (Main process ONLY), behind a thin provider boundary (a small interface/type for "send chat request" so the code is not hard-wired to one class; NO multi-provider functionality, no registry, no factory of providers).
2. **Single fixed model**: `nvidia/nemotron-3-ultra-550b-a55b` and base URL `https://integrate.api.nvidia.com/v1`, each defined in ONE shared constant/config module. No model selection, no model-listing endpoint, no `models:list`.
3. **Request building**: messages, generation settings, and the reasoning switch (see facts below).
4. **Response normalization**: extract the final answer, the reasoning text (when present), the finish reason, and token usage (when present), into a provider-agnostic result type shared with the Renderer.
5. **Error normalization**: map network/HTTP/timeout/parse failures to stable error codes and user-friendly Vietnamese messages (via the project's strings module).
6. **IPC (validated at the Main boundary with Zod)**:
    - `chat:send` - non-streaming request, returns the normalized result or error.
    - `connection:check` (name per conventions) - the "Kiểm tra" action.
    - Narrow typed preload methods for exactly these two operations.
7. **Generation settings model** (shared types + Zod schema + defaults): thinking mode, temperature, top_p, max_tokens. Used by the Renderer form and re-validated in Main on every request.
8. **Renderer**: the "Generation settings" section in the Settings page (React Hook Form + Zod + @hookform/resolvers, design-system components, "reset to defaults"), a Zustand store for these settings, and the "Kiểm tra" action on the API key card with idle/checking/success/error states and sonner feedback.
9. Tests per `testing.md`.

### Out of scope (DO NOT do)

- Streaming, SSE parsing, chunk events, abort/stop of an in-flight request, `requestId` event routing (F3). You may accept an optional `requestId` field in the `chat:send` contract only if the master roadmap's shared contracts define it; do not build any streaming or cancellation behavior.
- Chat UI, composer, message list, sessions, persistence of chats or of settings (F4, F5, F6). No dev-only chat screen either.
- Markdown or message rendering (F7).
- Tool calling / function calling, structured output, RAG, MCP, multiple providers, model selection.
- Persisting generation settings to disk (they live in the Zustand store only; persistence is decided in F4/F8; report it as an open question).
- Any change to F1 security behavior, to Electron security settings, or new preload surface beyond the two operations above.
- Unrelated refactors or new dependencies.

## Step 3: NVIDIA API facts

### Confirmed (hosted endpoint, from the official build.nvidia.com model page)

- Base URL `https://integrate.api.nvidia.com/v1`, OpenAI-compatible `chat.completions`.
- Model ID `nvidia/nemotron-3-ultra-550b-a55b`.
- Sample request parameters: `temperature: 1`, `top_p: 0.95`, `max_tokens: 16384`, `stream: true`, `extra_body: { chat_template_kwargs: { enable_thinking: true } }`. In the raw HTTP body, `extra_body` content is sent as TOP-LEVEL fields (so `chat_template_kwargs` is a top-level field of the JSON body). Verify this when you read the official docs before relying on it.
- In streamed chunks, reasoning arrives in `delta.reasoning_content` and the answer in `delta.content`.
- Context length 1M tokens; text in, text out.
- Structured output is NOT supported. Function calling exists but is out of scope.

### Documented in the model's NIM reference page (these examples target a SELF-HOSTED server at localhost, so treat them as "to verify on the hosted endpoint")

- Reasoning on/off: `chat_template_kwargs: { enable_thinking: true | false }`.
- Lower reasoning effort: `chat_template_kwargs: { enable_thinking: true, medium_effort: true }`.
- `force_nonempty_content: true` is recommended for coding agents and for tool calling. It is NOT needed for plain chat; do not send it unless the docs show it is required for the hosted endpoint.
- Example sampling parameters in the docs: temperature 1.0, top_p 0.95, max_tokens 16000.
- Supported languages listed by NVIDIA do not include Vietnamese. Do not claim Vietnamese quality in the UI or docs.
- Do not copy any self-hosted-only value (localhost URL, `nvidia/nemotron-3-ultra` served name, vLLM/SGLang flags) into the code. The `reasoning_budget` client pattern in those docs is a self-hosted two-step workaround; do NOT implement it.

### NOT confirmed. Resolve BEFORE coding each affected part

Read the official API Reference for this model (https://build.nvidia.com/nvidia/nemotron-3-ultra-550b-a55b/apireference and the NIM reference at https://docs.api.nvidia.com/nim/reference/nvidia-nemotron-3-ultra-550b-a55b-infer). Only fetch URLs that exist in the repo docs or that you reach by search; do not guess URLs. For each item, record the finding with its source, or mark it "unverified" and make the code tolerant:

1. Authentication header format (expected `Authorization: Bearer <key>`, unverified).
2. Error response shapes and status codes (401, 403, 404, 422, 429, 5xx) and any rate-limit headers.
3. Where reasoning appears in a NON-streaming response (likely `choices[0].message.reasoning_content`, unverified). The parser must tolerate its absence, and must tolerate `content` being null or empty.
4. `finish_reason` values and the `usage` object shape.
5. Valid ranges for `temperature`, `top_p`, and the maximum `max_tokens` on the hosted endpoint. (A 65,000 output-token figure seen on a third-party gateway is NOT NVIDIA's limit; do not use it.)
6. Whether `medium_effort` is honored on the hosted endpoint, and whether any other effort/budget parameter exists there.
7. Whether prior assistant `reasoning` should be omitted from the conversation history sent back. Default to sending only `role` + `content` and never `reasoning`, and report this as an assumption.
8. Whether a request with `enable_thinking: false` behaves correctly on the hosted endpoint.
9. A suitable timeout for non-streaming reasoning responses (they can be long).

Rules for unverified items:

- Put every API-specific value (header names, parameter ranges, defaults, timeouts) in ONE constants/config module with a comment "source: <doc URL>" or "UNVERIFIED".
- Do not hardcode vendor-specific values elsewhere. Do not guess; if an item cannot be verified, choose a conservative, tolerant implementation and list it under open questions.

## Step 4: Contracts (adapt names to repository conventions; keep the shared-contract names from the master roadmap if they exist)

```ts
// Shared types (placed per architecture.md)
type ChatRole = 'system' | 'user' | 'assistant'
type ChatMessageInput = { role: ChatRole; content: string } // NEVER includes reasoning

type ThinkingMode = 'off' | 'on' | 'medium' // include 'medium' ONLY if verified on the hosted endpoint; otherwise 'off' | 'on'

type GenerationSettings = {
    thinkingMode: ThinkingMode
    temperature: number
    topP: number
    maxTokens: number
}

type ChatSendRequest = {
    messages: ChatMessageInput[] // validated: non-empty, last message role is 'user', size limits
    settings: GenerationSettings // re-validated in Main
}

type ChatSendResult = {
    content: string
    reasoning?: string
    finishReason?: string
    usage?: { promptTokens?: number; completionTokens?: number; totalTokens?: number }
}

type ConnectionCheckResult = { ok: true } | { ok: false; error: ApiError }

// Use the project's shared result/error shape for IPC responses. If none exists, define:
// { ok: true, data } | { ok: false, error: { code, message } }
// Stable error codes (extend per verified findings), e.g.:
//   INVALID_INPUT, NOT_CONFIGURED, SECURE_STORAGE_UNAVAILABLE,
//   AUTH_FAILED, FORBIDDEN, RATE_LIMITED, MODEL_NOT_FOUND, BAD_REQUEST,
//   SERVER_ERROR, NETWORK_ERROR, TIMEOUT, RESPONSE_PARSE_ERROR, UNKNOWN
```

Hard rules for the contracts:

- The Renderer never sends an API key, a base URL, a model ID, or a header. Main alone decides them.
- No IPC response, error message, or log may contain the API key, the Authorization header, or the raw request/response bodies.
- `chat:send` and `connection:check` return only normalized, serializable data. Raw Axios errors/objects never cross IPC.

## Step 5: Implementation requirements

### Main process

1. **Provider boundary**: a small interface (e.g., `ChatProvider.send(request) -> result`) implemented by the NVIDIA client. The IPC handlers depend on the interface, not on Axios.
2. **NVIDIA client**:
    - Obtain the key only through the Main-only credential getter from F1, per request, and do not cache it in module state, config objects, or Axios defaults beyond the single request.
    - Create the Axios instance/request so the Authorization header exists only on the outgoing request. Never log request config, headers, or bodies.
    - IMPORTANT security detail: Axios errors embed `config.headers` (including Authorization) and request data. Catch every error at the client boundary, convert it to a sanitized `ApiError`, and discard the original error object. Never rethrow, serialize, or log the original. Add a test that proves a failing request does not leak the key through the error or through anything logged.
    - Do NOT disable TLS verification; do not add proxy handling beyond Axios/Node defaults (note it as a limitation if relevant).
    - Set an explicit timeout (value from the constants module), and a bounded response size.
    - Build the request body: `model`, `messages`, `temperature`, `top_p`, `max_tokens`, `stream: false`, and `chat_template_kwargs` derived from `ThinkingMode` (off -> `enable_thinking: false`; on -> `enable_thinking: true`; medium -> `enable_thinking: true, medium_effort: true` only if verified).
    - Parse the response defensively with a Zod schema that tolerates missing/extra fields; extract `content`, `reasoning` (tolerating where it lives), `finish_reason`, `usage`. A response with no usable content results in `RESPONSE_PARSE_ERROR` (or a verified more specific code), never a crash.
    - Never send reasoning back to the API (history contains only `role` + `content`).
3. **Error mapping**: one pure function mapping (HTTP status, network error code, timeout, parse failure) to `ApiError { code, message, retryable?, retryAfterSeconds? }`. Include `retryAfterSeconds` only if the verified rate-limit headers allow it. User-facing messages come from the strings module (Vietnamese) and never include raw server text, request content, or key material. Server error text, if shown at all, must be length-limited and sanitized, and only after verifying it cannot contain secrets.
4. **IPC handlers** in the location defined by `architecture.md`, with Zod validation of the payload, sender validation per `security.md`, size limits (max messages, max content length; constants documented), and consistent error mapping. Handle "no key configured" (`NOT_CONFIGURED`) and "secure storage unavailable" before making any network call.
5. **`connection:check`**: send the smallest possible chat request that uses only verified API behavior (for example one short user message, thinking off, a very small `max_tokens`). Interpret success vs. error codes. Do not treat a rate-limit response as an invalid key. Do not add any model-list or other endpoint call. Note the token cost in your report. If the verified docs show that a minimal request cannot work reliably (for example a minimum `max_tokens`), adapt and report it.
6. Keep concurrency simple: no queueing system, no retries with backoff unless the plan explicitly requires them. If the plan requires a retry policy, make it small, bounded, and test it (never retry 4xx other than a verified rate-limit case).

### Preload

- Expose exactly two typed methods (names per conventions), e.g. `chat.send(request)` and `connection.check()`. No generic `invoke`/`send`/`on` passthrough. Update the Renderer's global type declarations.

### Renderer

1. **Generation settings section** in the Settings page at the reserved location:
    - React Hook Form + Zod schema shared with Main (the same schema/constants, imported per `architecture.md`), with clear Vietnamese validation messages.
    - Controls: thinking mode (switch or segmented control), temperature, top_p, max_tokens (numeric inputs or sliders per design-system), a short help text for each, and "Khôi phục mặc định".
    - Defaults from the constants module (sample defaults: temperature 1, top_p 0.95, max_tokens 16384, thinking on) unless the verified docs say otherwise.
    - If thinking is off, explain in the helper text that reasoning will not be shown; if `max_tokens` is low with thinking on, show a gentle hint that reasoning tokens may consume the budget (only if verified that reasoning counts toward the limit; otherwise omit the hint and report it).
2. **Zustand store** for `GenerationSettings` (in memory only), with actions and selectors, plus a typed accessor the future chat feature will use. No persistence in F2.
3. **"Kiểm tra" action** on the API key card, in the reserved slot: disabled when no key is configured or secure storage is unavailable; shows a checking state; on result shows success or a specific, friendly error message by error code; never displays or logs the key. Make sure double-clicks do not fire concurrent checks.
4. Follow `design-system/SKILL.md` and `component-development/SKILL.md` (including JSDoc). Reuse existing components. UI copy goes in the strings module.

## Step 6: Security checklist (verify each item before reporting)

- [ ] The Renderer never receives, sends, or stores the API key; no new channel can read it.
- [ ] Axios exists only in Main; no network code in Renderer or Preload.
- [ ] The Authorization header is built per request and never logged, serialized, or placed in a returned/thrown error.
- [ ] Raw Axios errors/responses never cross IPC; only sanitized `ApiError` objects do.
- [ ] All IPC payloads validated with Zod in Main (including settings ranges and message size limits); sender validated per `security.md`.
- [ ] Preload exposes exactly two new typed methods, nothing generic.
- [ ] Model ID and base URL are fixed constants in Main; the Renderer cannot influence them.
- [ ] TLS verification not weakened; Electron hardening from F0 untouched; CSP not loosened (the Renderer makes no network requests).
- [ ] No message content, reasoning, or response bodies are written to logs.
- [ ] Reasoning text is treated as untrusted model output (it will be rendered through the sanitizing pipeline in F7; do not render it as HTML anywhere in F2).

## Step 7: Tests (per `testing.md`)

Use an injected/mocked HTTP layer (mock the Axios adapter or the transport); do NOT call the real API in the default test run.

- Request building: body per thinking mode, `stream: false`, fixed model, history contains only role + content, reasoning never included.
- Response parsing: normal response, reasoning present/absent, `content` null/empty, missing `usage`, unexpected extra fields, malformed JSON, empty `choices`.
- Error mapping table: 401, 403, 404, 422, 429 (with and without retry-after if verified), 5xx, timeout, DNS/connection failure, aborted, parse failure, unknown. Each yields the right stable code and a Vietnamese message with no raw server text.
- Secret hygiene: for every failure scenario, assert that the key and the Authorization header appear nowhere in the returned error, the IPC response, or captured log output.
- Credential preconditions: not configured, secure storage unavailable, and corrupted credential file all stop the flow BEFORE any HTTP call.
- IPC handlers: valid and invalid payloads, boundary values for settings, message limits, sender validation, error mapping.
- `connection:check`: success, auth failure, rate limit (not reported as invalid key), network failure, no key.
- Zod settings schema: boundaries and defaults; Renderer form behavior (validation messages, reset to defaults, submit), the store, and the "Kiểm tra" button states (disabled, checking, success, each error code, no concurrent runs).
- Existing F0/F1/shell tests still pass, unweakened.
- Optional live integration test: skipped by default, enabled only when an environment variable is set; it reads the key from the environment, never from the repo, and never prints it. Do not run it unless I provide a key; if you cannot run it, list it as a manual verification step.
  Run the tests. Do not claim tests passed unless you ran them. Fixtures based on assumed response shapes must be labeled as such in a comment until verified.

## Step 8: Process and constraints

- Work in this order: verify API docs (Step 3) -> constants and shared types/schemas -> pure functions (request builder, response parser, error mapper) with tests -> NVIDIA client and provider boundary with tests -> IPC handlers and preload -> Renderer store -> Settings generation section -> "Kiểm tra" action -> full verification. Verify each step before moving on.
- Follow dependency direction and directory rules from `architecture.md`. Do not move files across architectural boundaries without a stated reason.
- Do not add dependencies. Axios, Zod, Zustand, React Hook Form and @hookform/resolvers are already in the approved stack. If you believe another package is required, STOP and ask me with a justification.
- Do not rewrite the architecture, change the tech stack, or make unrelated changes.
- Follow the source-of-truth priority in `AGENT.md` section 6. If instructions, plans, docs, and existing code conflict, explain the conflict and propose a safe resolution; do not silently choose one.
- If a requirement is unclear and it affects architecture or security, ask instead of assuming.
- Do not claim the API integration works unless you actually exercised it. Without a real key you cannot call the live API: say so plainly, and list the live verification as a manual step for me.

## Step 9: Verification (run and report actual results)

1. `tsc --noEmit`
2. Lint
3. Full test suite
4. Build (if a build script exists)
5. Search the diff and test output to confirm the key never appears in logs, snapshots, or fixtures (describe how you checked)
6. Manual verification steps for me (with my own key): save the key in Settings, press "Kiểm tra" (expect success), try an invalid key (expect a friendly auth error), disconnect the network (expect a network error), adjust generation settings and confirm validation, confirm in DevTools that no key or request to NVIDIA appears in the Renderer's network panel
7. Self-review the diff against `.agent/workflows/code-review.md`

## Step 10: Final report (format per `AGENT.md`)

1. **Summary** of what was implemented.
2. **Files changed** (NEW / MODIFY) with one-line purposes.
3. **API verification table**: each item from Step 3 "NOT confirmed", with the finding, the source URL, or "UNVERIFIED" and how the code stays tolerant.
4. **Key decisions**: constants chosen (timeout, limits, defaults, ranges) and why; whether `medium` thinking was included; how reasoning is extracted in non-streaming mode; how the connection check works and its token cost.
5. **Checks performed** with actual results; anything not run, with the reason (including any live-API check).
6. **Security checklist** results (Step 6), item by item.
7. **Known limitations** and deviations from the plan.
8. **Open questions**, at minimum: generation settings persistence (F4/F8), any UNVERIFIED API item, Vietnamese output quality (not in the officially listed languages), and whether a retry policy is wanted.
9. **Manual verification steps** for me.

## Stop condition

After the final report, STOP. Do not start F3 (streaming) or any other feature. Wait for my review and approval.
