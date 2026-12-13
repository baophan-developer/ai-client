# Task: Implement F1 - Secure API Key Management

## Role

You are a senior full-stack engineer on the "NVIDIA AI Agent" project (Electron, React.js, TypeScript). Your job is to IMPLEMENT feature F1 exactly as scoped below, following the project's rules and the approved plan. Do not implement anything outside F1.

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
3. Read the approved plans if they exist:
    - `.agent/plans/plan.md` (section for F1 and the shared contracts)
    - `.agent/plans/implement-f1.md` (the detailed F1 plan)
      If the detailed F1 plan does not exist, STOP and tell me. Do not improvise a plan. If the master roadmap is missing but the F1 plan exists, continue and note it.
4. If any other listed file does not exist, say so explicitly and continue with what is available. Do not invent its content.
5. Inspect the repository and verify the current state. In particular, verify that F0 (foundation) is actually done: Electron main/preload/renderer scaffold, secure BrowserWindow settings, working IPC through preload, test runner, Zustand, React Router, React Hook Form, Zod, Tailwind, shadcn/ui. If F0 is incomplete in a way that blocks F1, STOP and report exactly what is missing. Do not silently build F0 pieces inside F1.

## Step 2: Feature scope

### Goal

The user can enter, check the status of, replace, and clear their NVIDIA API key in a Settings screen. The key is encrypted and stored by the Main process and is NEVER sent to the Renderer after it has been submitted.

### In scope

- Main process: a credential service that stores the API key encrypted with Electron `safeStorage`, persisted in a file under the app's `userData` directory.
- Main process: an internal, Main-only getter that later features (F2) will use to read the key. It must NOT be reachable through IPC or preload.
- IPC channels (names may follow the architecture file's naming convention; defaults below):
    - `credentials:set` - Renderer sends the key once; Main validates, encrypts, stores.
    - `credentials:status` - returns only non-sensitive status (see contract below).
    - `credentials:clear` - deletes the stored key.
- Payload validation with Zod at the Main boundary for every channel. Validate sender/frame according to `security.md`.
- Narrow preload API exposing only these three operations (typed). No generic `invoke`/`send` passthrough.
- Renderer: Settings route/screen with a form (React Hook Form + Zod + @hookform/resolvers), using shadcn/ui components and design tokens, sonner toasts for results, and a Zustand store (or hook) holding ONLY status, never the key.
- Basic app navigation entry point to Settings, and a minimal "no API key configured" indicator that later features (F6) can reuse. Do not build the chat UI.
- Tests per `testing.md`.

### Out of scope (DO NOT do)

- Calling the NVIDIA API, Axios usage, or any network request (that is F2). Do not add a "test connection" button.
- Streaming, chat, sessions, persistence of chats, message rendering.
- Generation settings UI (thinking toggle, temperature, top_p, max_tokens). That belongs to a later feature.
- Model selection (only one fixed model is used in this project).
- Multi-provider credentials, key rotation, import/export of keys.
- Any item in the project's Future goals.
- Unrelated refactors or dependency additions.

### Facts about the NVIDIA API relevant to F1

- Base URL `https://integrate.api.nvidia.com/v1`, model `nvidia/nemotron-3-ultra-550b-a55b`; users supply their own API key.
- The key format, authentication header format, and any key-validation endpoint are NOT confirmed. Therefore:
    - Do NOT enforce a vendor-specific key prefix or regex. Validate generically: string, trimmed, non-empty, no whitespace or control characters, a reasonable maximum length (propose a value in the plan/report and keep it in one named constant).
    - Do NOT verify the key against the network in F1.
    - Add this to your report under open questions: "Confirm key format and auth header from the official API Reference before F2."

## Step 3: Contracts (follow, but adapt names to repository conventions)

```ts
// Shared types (placed per architecture.md)
type CredentialStatus = {
    configured: boolean
    // true only if encryption is available and the key is stored securely
    secureStorageAvailable: boolean
    // optional, non-sensitive metadata only (e.g., last updated timestamp)
    updatedAt?: string
}

type CredentialsSetRequest = { apiKey: string }

// Every IPC response uses the project's shared result/error shape.
// If none exists yet, define a minimal one: { ok: true, data } | { ok: false, error: { code, message } }
// Error codes (stable, no secrets in messages), e.g.:
//   INVALID_INPUT, SECURE_STORAGE_UNAVAILABLE, STORAGE_FAILURE, NOT_CONFIGURED
```

Hard rules for the contract:

- No IPC channel, event, preload function, or Renderer store may ever return, echo, or expose the API key, a masked version derived from it (no "last 4 characters"), or its length.
- `credentials:set` response contains only the new status.
- Error messages and logs never contain the key or any part of it.

## Step 4: Implementation requirements

### Main process

1. Credential service (pure logic separated from Electron specifics where possible, so it can be unit-tested with an injected encryption adapter):
    - `set(key)`: validate -> check `safeStorage.isEncryptionAvailable()` -> encrypt -> write atomically (temp file then rename) with restrictive file permissions where the platform supports it.
    - `getStatus()`: no decryption needed just to report `configured`.
    - `clear()`: remove the stored data; idempotent.
    - `getKeyForMainUse()` (name per conventions): internal only, decrypts on demand, never caches the plaintext longer than needed, never logs it.
2. If secure encryption is NOT available, REFUSE to store the key and return `SECURE_STORAGE_UNAVAILABLE`. NEVER fall back to plain text or weak encoding. On Linux, `safeStorage` may use a basic/plain text backend when no secret store is available: check the selected storage backend API for the installed Electron version (verify in the official Electron docs for that version) and treat an insecure backend as unavailable.
3. Handle a corrupted or undecryptable stored file gracefully: report `configured: false` (or a dedicated error code), allow the user to set a new key, and never crash the app.
4. Register IPC handlers in the location defined by `architecture.md`, with Zod validation, sender validation per `security.md`, and consistent error mapping. Unexpected exceptions are mapped to generic error codes; internal details go to a sanitized log only.

### Preload

- Expose a minimal, typed API on `window` (name per conventions), e.g. `credentials.set(apiKey)`, `credentials.getStatus()`, `credentials.clear()`. No raw `ipcRenderer` exposure. Update the Renderer's global type declarations.

### Renderer

1. Settings screen with an API key form:
    - Password-style input (masked), toggle to reveal what the user is currently typing is optional. Never pre-fill the field with a stored key (there is none available to it).
    - Zod schema + React Hook Form; clear inline validation messages.
    - Actions: Save, Clear (with a confirmation step), and a status display ("Configured" / "Not configured" / "Secure storage unavailable" with an explanation).
    - After a successful save, reset the form so the key is cleared from component state and the DOM.
    - Disable `autocomplete` and avoid putting the key in URLs, route state, local/session storage, or logs.
2. Zustand store holds `CredentialStatus` only, with actions that call the preload API and update status. No key in any store.
3. Loading, success, and error states are surfaced via sonner toasts and inline messages, with user-friendly text.
4. Follow `design-system/SKILL.md` for styling and `component-development/SKILL.md` (including JSDoc) for components. Reuse existing components; do not duplicate.

## Step 5: Security checklist (verify each item before reporting)

- [ ] API key is never written to disk in plain text.
- [ ] API key never crosses back from Main to Renderer in any form (including masked, partial, or length).
- [ ] No channel/preload function can read the key; the Main-only getter is not registered on IPC.
- [ ] All IPC payloads validated with Zod in Main; sender validated per `security.md`.
- [ ] Preload exposes only the three typed operations.
- [ ] Electron hardening settings from F0 are untouched and still in place (contextIsolation on, nodeIntegration off, sandbox, CSP).
- [ ] Logs, error messages, thrown errors, and test snapshots contain no key material.
- [ ] No fallback to insecure storage; unavailable encryption results in a clear error.
- [ ] No network calls added.

## Step 6: Tests (per `testing.md`)

Add tests for at least:

- Credential service with an injected fake encryption adapter: set, replace, status, clear, clear when nothing stored, encryption unavailable (refuse and never write), corrupted file, write failure, atomic write behavior.
- Zod validators (main-side request schema and renderer form schema): empty, whitespace-only, contains whitespace/control characters, too long, valid.
- IPC handlers: valid and invalid payloads, error mapping, and an explicit test that no response object contains the key or any derived value.
- Zustand store: status transitions on success and failure, and a test that the store state never contains the key.
- Settings form/component behavior: validation messages, submit success resets the field, clear confirmation, secure-storage-unavailable state.
  Run the tests. Do not claim tests passed unless you ran them.

## Step 7: Process and constraints

- Work in this order: contracts and validators -> Main credential service and tests -> IPC handlers and preload -> Renderer store -> Settings UI -> integration check -> full verification. Keep each step small and verified before moving on.
- Follow dependency direction and directory rules from `architecture.md`. Do not move files across architectural boundaries without a stated reason.
- Do not add dependencies. If you believe one is truly required, STOP and ask me first with a justification.
- Do not rewrite the architecture, change the tech stack, or make unrelated changes.
- Follow the source-of-truth priority in `AGENT.md` section 6. If instructions conflict with each other or with existing code, explain the conflict and propose a safe resolution; do not silently choose one.
- If a requirement is unclear and it affects architecture or security, ask instead of assuming.
- Do not claim a feature works or that checks passed unless you actually ran and observed them. If something cannot be run in your environment (for example, a real `safeStorage` on a given OS), say so explicitly and list it as a manual verification step.

## Step 8: Verification (run and report results)

1. `tsc --noEmit`
2. Lint
3. Unit/integration tests (full suite, not only the new tests)
4. Build (if the project has a build script)
5. Manual verification checklist for me to run (provide exact steps): save a key, restart the app and confirm status is "Configured", confirm no key appears in DevTools (network, storage, React state), clear the key, restart and confirm "Not configured", inspect the stored file and confirm it is not readable plain text.
6. Self-review the diff against `.agent/workflows/code-review.md`.

## Step 9: Final report (format per `AGENT.md`)

Reply with:

1. **Summary** of what was implemented.
2. **Files changed**: NEW / MODIFY list with one-line purposes.
3. **Key decisions**: including the key validation rules and constants chosen, the file location and permissions, how insecure `safeStorage` backends are handled.
4. **Checks performed**: each command and its actual result; anything not run, with the reason.
5. **Security checklist** results (Step 5), item by item.
6. **Known limitations** and deviations from the plan, if any.
7. **Open questions**: at minimum, "confirm key format and auth header from the official NVIDIA API Reference before F2".
8. **Manual verification steps** for me.

## Stop condition

After the final report, STOP. Do not start F2 or any other feature. Wait for my review and approval.
