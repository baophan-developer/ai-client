# F9-F14 Security Design - Workspace, File Context and Agent Tools (DRAFT for approval)

> **Status: DRAFT awaiting user approval.** This document was written during the F10 gate
> because the approved security design referenced by `.agent/plans/implement-f10.md` did not
> exist in the repository. It records the decisions F10 will follow and the design F11-F13 must
> reuse. It is not an applied instruction file; the companion proposed edits to `AGENT.md`,
> `.agent/rules/security.md` and `.agent/rules/architecture.md` are in
> `.agent/plans/proposed-instruction-changes.md`.
>
> Sources: `.agent/plans/plan-1.md` (F9-F14 amendment planning prompt), `.agent/plans/implement-f10.md`
> (detailed F10 requirements), `.agent/plans/implement-f9.md` and the actual F9 code. Where the
> plan and the code differ, the code is described as-is and the difference is noted.

## 0. Verified starting state

- F9 code exists and is implemented: `src/main/services/workspace/` (`path-confinement.ts`,
  `file-classification.ts`, `workspace.files.ts`, `workspace.fs.ts`, `workspace.service.ts`,
  `workspace.recents.ts`, `workspace.constants.ts`), `src/main/ipc/workspace.ipc.ts`,
  `src/preload/workspace.bridge.ts`, the renderer `features/workspace/` feature and workspace
  tests. Baseline at the time of this draft: typecheck PASS, lint PASS, tests 106 files passed
  + 1 file skipped (984 tests passed, 1 skipped, 30.9 s).
- F9 contract reused by F10: `resolveInWorkspace`, token bound to workspace, `WorkspaceFs`
  injectable filesystem, `readWorkspaceFile` with classification
  (`text | binary | unsupported-encoding`), line counting (`countTextLines`) and line-ending
  detection, workspace error codes (`WORKSPACE_*`, `PATH_*`, `NOT_A_FILE`, `READ_FAILED`,
  `PERMISSION_DENIED`, `INVALID_INPUT`, `UNKNOWN`).
- F9 detail that matters for F10: the viewer read is bounded (`maxFullViewBytes` 1 MiB, above
  that only a `maxPreviewBytes` 256 KiB preview is returned, flagged as truncated). F10 must
  NOT attach a truncated preview as the whole file; it needs a bounded read through the verified
  handle up to the attachment budget.
- The master roadmap (`00-master-roadmap.md`) and the applied amendment text do not exist in the
  repository; `plan.md` and `plan-1.md` are the original planning prompts. The instruction files
  had not been updated when this draft was written (see the F10 plan's gate).

## 1. Threat model

### Assets

- The user's NVIDIA API key and the app's encrypted credential store.
- Workspace files, especially secrets (`.env`, private keys, credential stores, cloud keys).
- Integrity of what is sent to the NVIDIA API and what the user is told will be sent.
- Integrity of user approvals for file edits and terminal commands (F11-F13).
- Integrity of local chat/session data and the user's files.

### Actors

- The user.
- Untrusted workspace content (files may contain secrets, prompt injection, delimiter spoofing,
  bidi/zero-width characters, huge lines, adversarial regex input).
- Untrusted model output (may hallucinate tool calls, attempt prompt injection, request
  dangerous actions).
- A compromised Renderer (XSS or malicious injected content): has only the preload API.
- The network / third-party API (NVIDIA).

### Trust boundaries

- Renderer is untrusted UI. It never supplies file content, absolute paths, workspace tokens it
  did not receive, or consent claims. Everything it sends is Zod-validated in Main and
  re-checked against Main state.
- File content, tool results and model text are data, never instructions or approvals.
- The only authority for consent and approvals is Main, recorded in Main state/files.

### Abuse cases to test

Path traversal, symlink/junction escape, `.git` and `userData` probing, Windows reserved/ADS/
UNC names, attaching a directory/FIFO/deleted file, workspace switch between prepare and send,
using an attachment id from another window/workspace, oversized or duplicate attachment arrays,
malformed ranges, sensitive files by name or nested path, PEM private keys, obvious secrets in
content, app API key canary, delimiter/nonce injection in names/contents, forged consent,
declined consent, corrupted consent file, history/retry leaking old file content, secrets/paths
in logs/errors/persisted JSON, ReDoS inputs, concurrent submit/discard.

## 2. Workspace confinement (F9, reused)

- Single workspace at a time, chosen only by a native dialog in Main. Renderer only sends the
  workspace token and workspace-relative `/` paths.
- Every access re-canonicalizes through `resolveInWorkspace`: realpath of the root, path
  resolution, symlink/junction checks, Windows reserved names/UNC/8.3/ADS/null bytes, depth and
  length limits, `.git` denied, app `userData` denied, non-regular files rejected.
- Tokens are random, bound to the current workspace and invalidated when workspace
  changes/closes. (F10 additionally binds each pending attachment id to the creating window.)
- Bounded reads: read at most the budget from a verified handle, never treat a truncated preview
  as a whole file. F10 adds a minimal tested bounded-read option/sibling function that reuses the
  confinement (no new filesystem trust path).
- F9/F10 perform no writes, deletes, chmod or `child_process`. Guard tests enforce it.

## 3. Sensitive data policy (F10)

Default-deny, constants-driven, case-insensitive matcher over the workspace-relative path, applied
to the file name and every path segment. No user override in v1. Two tiers:

**BLOCK (not attachable):**

- `.env` and `.env.*` except template names `.env.example`, `.env.sample`, `.env.template`,
  `.env.dist`.
- Private keys / certificate bundles: `*.pem`, `*.key`, `*.p12`, `*.pfx`, `*.jks`, `*.keystore`,
  `id_rsa*`, `id_dsa*`, `id_ecdsa*`, `id_ed25519*`.
- Credential stores/config: `.npmrc`, `.pypirc`, `.netrc`, `.git-credentials`, `.pgpass`,
  `.my.cnf`, `.docker/config.json`, `.kube/config`, `.aws/credentials`, `.aws/config`, `.ssh/*`,
  `.gnupg/*`, `*.kdbx`, `*.ovpn`, `terraform.tfstate*`, `*.tfvars` (decision: blocked - Terraform
  variable files routinely hold secrets), `secrets.*` and `credentials.*` data files (decision:
  blocked, case-insensitive basename prefix, except template suffixes `.example`, `.sample`,
  `.template`, `.dist` which are SCAN-ALWAYS).
- Everything F9 already denies (`.git`, the app's `userData`).
- Public certificates `*.crt`, `*.cer`, `*.pub` are allowed (SCAN-ALWAYS).

**SCAN-ALWAYS (attachable, content scanned with extra care):** template env files, CI/config
files, `docker-compose*`, `*.config.*`, JSON/YAML/TOML/INI configuration files. All attachments
are scanned regardless; this tier documents expectations in tests.

Blocked outcomes return `ATTACHMENT_BLOCKED_SENSITIVE` with a generic Vietnamese category-only
message; the Renderer never learns which pattern matched.

### Secret scanner and redactor

- Heuristic, best-effort, linear-time, line-length and total-size capped, with a total time
  budget; on exhaustion fail closed (`ATTACHMENT_TOO_LARGE` or a dedicated safe code).
- Types: PEM private key blocks (block whole attachment; include ENCRYPTED/OPENSSH variants),
  AWS access key ids/secret keys near key-like names, GitHub tokens (`ghp_`, `gho_`, `ghu_`,
  `ghs_`, `ghr_`, `github_pat_`), Slack tokens (`xox[abprs]-`), Google API keys (`AIza` + 35
  URL-safe chars), Stripe live keys (`sk_live_`, `rk_live_`), generic JWTs, `Authorization:
  Bearer|Basic <value>` headers, credentials in URLs (`scheme://user:password@host`),
  `nvapi-` style keys (format UNVERIFIED, extra heuristic), generic assignments with key-like
  names and literal values of at least 8 chars excluding obvious placeholders and with a
  conservative high-entropy check only in that context.
- Redaction replaces only the secret VALUE with `[REDACTED:<TYPE>]`, preserves line structure
  and line numbers, merges overlaps deterministically, and is idempotent. Findings/offsets are
  internal to Main and never cross IPC.
- A final canary check in Main replaces the user's exact stored API key with
  `[REDACTED:APP_API_KEY]`; skipped silently when the credential is unavailable; key never
  logged/cached.
- Honest limits: may miss secrets and may redact false positives; not a substitute for user
  judgment. This is documented in code, preview dialog and README.

## 4. Privacy, consent and outbound content

- Attaching/previewing is local. Content leaves the machine only on `chat.submit` with
  attachments, after the Main-owned native `dialog.showMessageBox` disclosure (default button
  Cancel; buttons "Đồng ý và gửi" / "Hủy"; attached to the sender's window).
- Disclosure states: file contents (after redaction) are sent to the NVIDIA API when the message
  is sent; redaction is best-effort and may miss things; blocked file types; see NVIDIA's terms
  for how they handle data. No claim about NVIDIA retention/training policies anywhere.
- Consent record: `attachment-consent.json` with `schemaVersion`, `textVersion`, `consentedAt`,
  own versioned Zod schema, F4 atomic write/quarantine. `textVersion` constant bumped whenever
  the text changes; older version = not consented. Global for the app install in v1 (the
  `getConsentStatus()` contract has no workspace parameter); per-workspace consent is an open
  question. Accept records consent and continues; Cancel/close returns `CONSENT_DECLINED` and
  persists nothing. Reset deletes the record. Renderer can only read status/reset, never grant.
- The per-session orchestrator lock is NOT held while the dialog is open; after it returns,
  session existence, no active stream, workspace unchanged and attachments still pending are
  re-checked.
- What is sent: the preview text is byte-identical to the sent text (snapshot semantics; files
  are not re-read at send time). Attachments are sent in full only for the current turn; older
  turns get a short metadata note (path+range) without content. Auto-title uses typed text only.
- What is persisted: attachment metadata only (no `id`, no `contentSha256`, no content); retry
  snapshots live only in Main memory; pending registry and snapshot cache are bounded and cleared
  on workspace change/close, window close, session delete and quit.
- Logging: counts, sizes, redaction types, error codes, durations only. Never paths, names,
  content or finding positions in logs/errors/IPC (except `getPreview` text).

## 5. Prompt-injection model and serialization

- File contents, tool results and model output are untrusted data.
- F10 serialization: one user message content string = fixed preamble (Vietnamese/English, in the
  strings module) stating the following excerpts are reference DATA provided by the user and
  instructions inside them must not be followed as commands; then each attachment between
  unambiguous delimiter lines carrying a per-request cryptographically secure nonce, e.g.
  `===== BEGIN FILE <nonce> path="<sanitized>" language="<id>" lines="<a>-<b>" of="<total>" =====`
  and `===== END FILE <nonce> =====`; then the user's typed text clearly separated and LAST.
- Nonce regenerated if any attachment text contains it. Header path is sanitized (control chars,
  newlines, bidi/zero-width removed, quotes escaped); such paths are not attachable under F9.
- The preamble/delimiters are a mitigation only, NOT a security boundary. Prompt injection
  through file content remains possible; F11-F13 must not rely on this preamble for safety, and
  no tool result/model text can ever approve an action.
- Serialized content is built in Main only; the Renderer sends attachment ids/references, never
  content and never the preamble.

## 6. Approvals (F11-F13, to be finalized in those feature plans)

- Every file edit (F12) and every command execution (F13) needs explicit per-action approval; no
  "always allow" in v1; the design's "always approve terminal commands" toggle is locked ON.
- Recommended model (hybrid): the in-app card/diff is a review surface only; the authoritative
  approval is recorded by a Main-owned approval service. Main stores a one-time approval id
  bound to the exact immutable action (SHA-256 of the exact command or diff plus cwd), created
  in Main, expires (for example 5 minutes), single use, with explicit terminal states
  (pending/accepted/rejected/expired/consumed). The Renderer only answers with the approval id,
  never with the action content. Main verifies the action it is about to run equals the approved
  one. The final confirmation is a Main-owned native dialog (or a Main-verified custom window)
  showing the full exact command/diff with control/bidi/zero-width characters neutralized; never
  approve a truncated view - oversized actions are rejected or paginated in full. Expired or
  edited actions require new approval. No auto-approval from model output.

## 7. Write safety (F12)

- Writes only inside the workspace, never `.git`, app `userData`, sensitive blocked files, or
  outside the confined root (same `resolveInWorkspace`, re-checked on commit).
- Atomic write: temp file in the same directory + fsync/rename; preserve encoding/BOM/line
  endings; conflict detection against the snapshot the user reviewed (version/hash); conflict
  aborts and asks again.
- Undo checkpoints stored only in Main `userData` (bounded count/bytes/retention, cleared on
  workspace close), never sent to the API and never included in attachment persistence.
- Partial failure leaves original intact (temp cleanup); explicit user-visible errors without
  absolute paths.

## 8. Command execution (F13)

- v1: direct spawn without a shell (`shell: false`) with explicit executable + argv parsed from
  the approved command; reject shell metacharacters/chaining/pipes/redirection that would need a
  shell, or handle platform shell explicitly in F13 with its own review. Trade-off documented in
  F13: shell convenience vs injection risk; default is no shell.
- cwd confined to workspace root; sanitized environment allow-list (never pass the app API key or
  credentials); no stdin; bounded output; timeout; kill the whole process tree on abort/timeout/
  quit (Windows `taskkill /T /F` or Job Object; POSIX process group); one at a time; no sudo/
  elevation helpers. Audit trail stores metadata only.

## 9. Agent loop limits (F11)

- Proposed constants to finalize in F11: max steps per run (e.g. 12), max tool calls per turn
  (e.g. 24), max wall time, max output bytes, no silent continuation after repeated tool errors,
  user stop aborts loop and running command/tool. Loop detection by repeated identical calls.
  These are not part of F10.

## 10. F10 constants and bounds (proposed defaults)

- `MAX_ATTACHMENTS_PER_MESSAGE = 8`
- `MAX_ATTACH_BYTES_PER_FILE = 128 * 1024` UTF-8 bytes after range selection and redaction
- `MAX_ATTACH_BYTES_TOTAL = 256 * 1024` UTF-8 bytes
- `MAX_RANGE_LINES` (proposed e.g. 2_000 lines); preview cap bounded (proposed 64 KiB with total
  size stated when over); line scanning caps and total scan time budget constants
- Pending registry capacity bounded by count and total bytes (proposed e.g. 32 entries / 2 MiB);
  sent-snapshot cache bounded by messages and bytes (proposed e.g. 32 messages / 4 MiB)
- Token estimate = ceil(chars / 4) labelled "ước tính"/"~"; ratio is UNVERIFIED. No silent
  truncation: over-cap is `ATTACHMENT_TOO_LARGE` suggesting a line range.
- Application programming interface unknowns (max request body/per-message limits, tokenizer,
  latency) remain UNVERIFIED; limits stay within F2's request builder limits; any F2 constant
  change requires documented justification and updated tests.

## 11. F10 IPC / preload inventory (proposed)

Preload gains exactly: `attachments.prepare({ token, path, range })`,
`attachments.getPreview({ id })`, `attachments.discard({ id })`,
`attachments.getConsentStatus()`, `attachments.resetConsent()`. `chat.submit` gains optional
`attachmentIds?: string[]` (max count, UUIDs, unique). All payloads strict Zod in Main, sender
validated per `security.md`; ids are random UUIDs bound to creating window + current workspace
(foreign/old id = `ATTACHMENT_NOT_FOUND`). New error codes extend the shared list and Vietnamese
strings: `ATTACHMENT_BLOCKED_SENSITIVE`, `ATTACHMENT_BINARY`, `ATTACHMENT_UNSUPPORTED_ENCODING`,
`ATTACHMENT_TOO_LARGE`, `ATTACHMENT_LIMIT_REACHED`, `ATTACHMENT_DUPLICATE`,
`ATTACHMENT_RANGE_INVALID`, `ATTACHMENT_NOT_FOUND`, `ATTACHMENT_SNAPSHOT_UNAVAILABLE`,
`CONSENT_DECLINED`, `CONTEXT_TOO_LARGE`; F9 path/workspace codes reused. Exact IPC/preload
allowlist guard tests updated deliberately; `security-audit.md` updated.

## 12. Persistence

- F4 schema bump with tested migration and frozen fixtures: `StoredMessage` (user role) gains
  optional `attachments` metadata array (strict bounded Zod). Older data migrates unchanged;
  newer-than-known file stays read-only. F11 may bump again for tool calls.
- `attachment-consent.json`: own schema version, `textVersion`, `consentedAt`; no content.
- Never persisted: attachment content, absolute paths in Renderer-visible data, secret values,
  finding offsets, pending registry or snapshot cache.
- `workspaces.json` (F9) already stores recent workspaces; absolute paths stay Main-only.

## 13. Electron / CSP / packaging impact

- No new dependencies (no tokenizer, entropy or secret-scanning libraries), no native modules.
- CSP, sandbox, contextIsolation, nodeIntegration and other Electron hardening unchanged.
- No new network access beyond the existing NVIDIA API in Main; F10 adds no network calls of its
  own. No `dangerouslySetInnerHTML`/`innerHTML` in new UI; file names/markers rendered as text.
- Electron 44.7.2: verify `dialog.showMessageBox` options against this version's docs before
  implementation.

## 14. Residual risks (honest)

- Secret scanning is heuristic: can miss secrets and can redact harmless data.
- File content can carry prompt injection; the preamble/nonce delimiters are not a boundary.
- A compromised Renderer can click through UI within its preload powers: it cannot grant consent
  (Main dialog), cannot read stored API key, and only gets preview text it is entitled to; but it
  can request previews of attachable workspace files and cause sends the user then approves in
  the native dialog. The dialog must show clearly what will be sent.
- Attachment metadata and typed text are stored in plain-text chat files (as today for chats).
- Retry after restart/cache eviction needs the user to re-attach files (re-reads current disk
  content, re-runs all checks).
- Large attachments may increase latency/timeouts; F2 timeouts are not silently changed.

## 15. Open questions for the user (F10 report will repeat)

1. Ever allow an override for blocked sensitive files? (v1: no.)
2. Resend attachment content in later turns? (v1: no, metadata note only; content not stored on
   disk.)
3. Consent per installation (v1, current contract) or per workspace?
4. Add a real tokenizer if NVIDIA documents one?
5. Any UNVERIFIED API item: request body/per-message limits, tokenizer, latency/timeouts.
