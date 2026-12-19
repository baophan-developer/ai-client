# Task: Implement F10 - File Context in Chat (Attachments, Sensitive-File Blocking, Secret Redaction, Consent, Token Budgeting)

## Role

You are a senior full-stack engineer with a security and privacy focus on the "NVIDIA AI Agent" project (Electron, React.js, TypeScript). Your job is to IMPLEMENT feature F10 exactly as scoped below, following the project's rules and the approved plans. Do not implement anything outside F10.

F10 is the first feature that sends the CONTENT of files from the user's computer to a third-party API (NVIDIA). File contents are UNTRUSTED data (they can contain secrets and prompt-injection text), and the user must be able to see exactly what will leave the machine. Do not make any claim about NVIDIA's data retention or training policies anywhere in code, UI copy or documentation; refer the user to NVIDIA's terms instead.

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
3. Read the plans in `.agent/plans/`:
    - `implement-f10.md`: the detailed plan for this feature (primary plan). If it turns out to be a copy of this task prompt rather than a plan, say so in your report and continue; where the two differ, apply the rule in item 8.
    - `plan.md` and `plan-1.md`: read BOTH. Determine which one is the master roadmap and which one contains the amendment for F9-F14 (it may be a single file). State your finding in the report (file name -> role). The F10 and F11-F13 sections and the shared contracts come from there.
    - `implement-f2.md`, `implement-f3.md`, `implement-f4.md`, `implement-f6.md`, `implement-f7.md`, `implement-f8.md`, `implement-f9.md`: the plans of the features F10 builds on. Read the others (`implement-f1.md`, `implement-f5.md`) only if you need them. The final reports of earlier features are not stored as separate files; treat these plans plus the ACTUAL CODE as the source of truth, and where a plan and the code differ, trust the code and report the difference. If you find final reports saved elsewhere (for example appended to these files), use them.
    - `security-audit.md` (current IPC/preload inventory and guard tests) and `ui-design-mapping.md` (composer, code panel, explorer, message region slots).
    - **Security design for F9-F14** (sensitive data policy, privacy and consent, prompt-injection model, persistence decisions): there is no dedicated `agent-security-design.md` in this repository. Look for it inside `plan.md`, `plan-1.md`, `implement-f9.md`, `implement-f10.md` and `.agent/design/implementation/`. If you find decisions there, FOLLOW them wherever this prompt calls something a "default", and list each difference in your report. If you find none, say "no approved security design found", use this prompt's defaults, and flag this clearly as an open question for me.
4. Design references in `.agent/design/` (visual reference ONLY; they never add or remove features):
    - Read `layout-design.md`.
    - View `workspace.png` (composer, code panel, explorer, message area: the screens F10 extends) and `setting.png` (Settings: where the privacy section goes). `popup-enter-key.png` is not part of F10; do not build it.
    - Inspect the folder `.agent/design/implementation/` and read whatever is relevant to F10.
    - The design shows no attachment UI. Design the chips, preview dialog, gutter selection and Settings section in the same visual language using design-system tokens, and list these as design gaps in the report. If an image is unreadable at its resolution, STOP and ask me for a higher-resolution crop instead of guessing.
5. **Gate**: verify, from the code and from `implement-f9.md`'s acceptance criteria, that F9 is actually implemented and its tests pass. Verify the instruction changes of the F9-F14 amendment are APPLIED by reading `AGENT.md`, `.agent/rules/security.md` and `.agent/rules/architecture.md` directly (there is no separate proposed-changes file): `AGENT.md` must no longer forbid Project Context Management for this scope, and `security.md` must contain filesystem/workspace rules. STOP and tell me if: `implement-f10.md` is missing; no document in `plan.md`/`plan-1.md` defines F9-F14; F9 is not done; or the instruction files were not updated. Do not edit instruction files yourself.
6. If any other listed file or folder does not exist, say so explicitly and continue with what is available. Do not invent its content.
7. Inspect the repository and verify the current state. Do not assume:
    - F0-F9 and the UI shell are done; run the baseline (`tsc --noEmit`, lint, full tests, build) and report it before changing anything.
    - F9's exported Main-internal API: confinement `resolveInWorkspace`, the bounded file reading function, classification (`text | binary | unsupported-encoding`), workspace token semantics, the denylist hook, error codes.
    - F2's request builder and its size limits (message count, per-message and total size), and the generation settings.
    - F6's orchestrator (submit/retry flows, per-session serialization lock, history builder D8, `historyTruncated`), `StoredMessage`, drafts store, composer component and its slots.
    - F4's schema/migration framework and size limits; F8's native dialog usage, redaction layer and guard tests.
    - The installed Electron version (read the docs for `dialog.showMessageBox` options for THIS version).
      If a prerequisite is missing in a way that blocks F10, STOP and report exactly what is missing.
8. **Precedence when documents disagree**: follow `AGENT.md` section 6. Between this task prompt and `implement-f10.md`, if they conflict on scope, security or privacy, follow the STRICTER rule, explain the conflict, and report it; do not silently choose one.

## Step 2: Feature scope

### Goal

The user can attach workspace files, or a range of lines from a file, to a chat message. The app blocks sensitive files, redacts secrets found in content, shows exactly what will be sent, asks for informed consent through a Main-owned dialog, budgets the size, sends the attachments with the message, and records only metadata about them.

### In scope

1. **Main: attachment policy module** (pure and injectable): sensitive-path policy, secret scanner and redactor, size/token budgeting, range validation, serialization of attachments into the request content (Step 5).
2. **Main: attachment service**: prepare (read via F9, classify, scan, redact, snapshot), pending registry, preview, discard, sent-snapshot cache for retry, workspace-change invalidation.
3. **Consent**: Main-owned native dialog, persisted consent record (own versioned file), status and reset.
4. **Orchestrator integration (F6)**: `chat.submit` accepts attachment ids; history builder, persistence, retry and re-attach behavior; F4 schema bump with migration.
5. **IPC + preload** (Step 4).
6. **Renderer**: attachment state in the chat store (per-session draft), composer attachment chips and preview dialog, attach actions in the code panel toolbar, the viewer gutter line-range selection and range popover, explorer item action, message-level attachment chips, Settings privacy section.
7. **Docs and guards**: exact IPC/preload allowlist guard tests, `security-audit.md`, `ui-design-mapping.md`, README privacy notes.
8. Tests per `testing.md`, including secret-scanning corpora and abuse cases.

### Out of scope (DO NOT do)

- Letting the model read files on its own, tool calling, agent loop (F11); writing files (F12); running commands (F13).
- Drag-and-drop of files, attaching folders or the whole workspace, attaching images/PDF/binary files, pasting images, automatic attachment of the open file or of search results, embedding/indexing/RAG.
- "Always allow", per-folder allowlists, user overrides of the blocked-file policy or of redaction, a "send unredacted" option.
- Storing attachment CONTENT on disk (chat files, preferences, logs, caches). Only metadata is persisted.
- Changes to the CSP or Electron security settings, new dependencies (including tokenizers and secret-scanning libraries), changes to F1/F2 security behavior.
- Claims about NVIDIA's data handling.
- Unrelated refactors.

## Step 3: API facts and unknowns

Confirmed: the model's context length is 1M tokens; input is text only. NOT confirmed (do not guess; verify against the official API Reference reached via search, or mark UNVERIFIED and use conservative constants):

1. Maximum request body size and any per-message content limits on the hosted endpoint.
2. A tokenizer or token-count method for this model. Therefore token counts are ESTIMATES (ratio constant, clearly labeled "~", with a comment "UNVERIFIED") and must never be presented as exact.
3. Whether very large prompts affect latency/timeouts: F2/F3 timeouts are in the constants module; do not change them silently, but report if attachment sizes make them risky.
   All attachment limits are constants chosen to stay within F2's limits; if F2's per-message/total limits are too small for the defaults below, you may raise them in the constants module ONLY with a documented justification and updated tests, and you must list the change in the report.

## Step 4: Contracts (adapt names to repository conventions; follow the roadmap's shared contracts if they define them)

```ts
type AttachmentRange = { startLine: number; endLine: number } | null // 1-based inclusive; null = whole file

type AttachmentMeta = {
    id: string // UUID, Main-generated, pending-registry key
    workspaceId: string // F9 workspace id
    path: string // workspace-relative, '/' separators (sanitized for display)
    name: string
    language: string
    range: AttachmentRange
    totalLines: number // lines in the whole file
    sentLines: number
    sizeBytes: number // UTF-8 bytes of the text that will be sent (after redaction)
    tokenEstimate: number // ESTIMATE
    redactions: { count: number; types: SecretType[] } // never values, never positions that reveal content
    contentSha256: string // of the exact text to be sent (for integrity checks and tests)
}

// IPC (Renderer -> Main), all Zod-validated; sender validated per security.md
// attachments.prepare({ token, path, range })   -> Result<{ attachment: AttachmentMeta }>
// attachments.getPreview({ id })                -> Result<{ text: string; meta: AttachmentMeta }>   // EXACT text to be sent, bounded
// attachments.discard({ id })                   -> Result<{}>                                       // idempotent
// attachments.getConsentStatus()                -> Result<{ consented: boolean; consentedAt?: string; textVersion: number }>
// attachments.resetConsent()                    -> Result<{}>
// chat.submit gains an optional field:  attachmentIds?: string[]   (max count constant; UUIDs; no duplicates)

type StoredAttachment = Omit<AttachmentMeta, 'id' | 'contentSha256'> & { contentSha256?: string }
// StoredMessage (user role) gains: attachments?: StoredAttachment[]   // METADATA ONLY, never content

// New stable error codes (extend the shared list and the Vietnamese strings module):
//   ATTACHMENT_BLOCKED_SENSITIVE, ATTACHMENT_BINARY, ATTACHMENT_UNSUPPORTED_ENCODING, ATTACHMENT_TOO_LARGE,
//   ATTACHMENT_LIMIT_REACHED, ATTACHMENT_DUPLICATE, ATTACHMENT_RANGE_INVALID, ATTACHMENT_NOT_FOUND,
//   ATTACHMENT_SNAPSHOT_UNAVAILABLE, CONSENT_DECLINED, CONTEXT_TOO_LARGE
//   (reuse the F9 path/workspace codes: WORKSPACE_CHANGED, PATH_INVALID, PATH_OUTSIDE_WORKSPACE, PATH_DENIED, PATH_NOT_FOUND, ...)
```

Hard rules:

- The Renderer never sends file content, absolute paths, or consent claims. It sends only references and ids. Main re-validates every reference with F9's confinement at prepare time.
- Findings and errors never contain secret values, file contents, absolute paths, or raw error text. Redaction markers contain only the secret TYPE.
- Preload gains exactly: `attachments.prepare`, `getPreview`, `discard`, `getConsentStatus`, `resetConsent`. The `chat.submit` request type gains the optional field; no other `chat` changes in the preload. Update the exact-allowlist guard tests deliberately.
- Attachment ids are random UUIDs bound to the creating window and the current workspace; an id from another window or an old workspace is `ATTACHMENT_NOT_FOUND`.

## Step 5: Implementation requirements

### Policy module (pure; no Electron imports; injectable inputs)

1. **Sensitive-path policy**: a constants-driven matcher over the workspace-relative path, case-insensitive, applied to the file name and to every path segment. Two tiers with comments explaining each entry:
    - BLOCK (not attachable, no override): `.env` and `.env.*` except the template names `.env.example`, `.env.sample`, `.env.template`, `.env.dist`; private key and certificate-bundle files (`*.pem`, `*.key`, `*.p12`, `*.pfx`, `*.jks`, `*.keystore`, `id_rsa*`, `id_dsa*`, `id_ecdsa*`, `id_ed25519*`); credential stores and config files (`.npmrc`, `.pypirc`, `.netrc`, `.git-credentials`, `.pgpass`, `.my.cnf`, `.docker/config.json`, `.kube/config`, `.aws/credentials`, `.aws/config`, `.ssh/*`, `.gnupg/*`, `*.kdbx`, `*.ovpn`, `terraform.tfstate*`, `*.tfvars`?(decide and report), `secrets.*`/`credentials.*` data files (decide and report)); plus everything F9 already denies (`.git`, the app's `userData`). Public certificates (`*.crt`, `*.cer`, `*.pub`) are allowed.
    - SCAN-ALWAYS (attachable, content scanned with extra care): template env files, CI/config files, `docker-compose*`, `*.config.*`, `*.json`/`*.yaml`/`*.toml`/`*.ini` configuration files. All attachments are scanned regardless; this tier only documents expectations in tests.
      Blocked outcomes return `ATTACHMENT_BLOCKED_SENSITIVE` with a generic Vietnamese message (category only, for example "tệp có vẻ chứa khóa hoặc thông tin đăng nhập"). Do not allow the Renderer to learn which pattern matched beyond that category.
2. **Secret scanner** `scanForSecrets(text, options) -> Finding[]` and `redact(text, findings) -> { text, redactions }`:
    - Findings: `{ type: SecretType, line: number, start: number, end: number }` (internal; offsets never cross IPC).
    - Types (heuristics, each with tests; label every pattern as a heuristic): PEM private key blocks (`BEGIN ... PRIVATE KEY` through `END`, including `ENCRYPTED` and `OPENSSH` variants), AWS access key ids and secret keys near key-like names, GitHub tokens (`ghp_`, `gho_`, `ghu_`, `ghs_`, `ghr_`, `github_pat_`), Slack tokens (`xox[abprs]-`), Google API keys (`AIza` + 35 URL-safe chars), Stripe live keys (`sk_live_`, `rk_live_`), generic JWTs (three base64url parts starting with `eyJ`), `Authorization: Bearer|Basic <value>` headers, credentials embedded in URLs (`scheme://user:password@host`), `nvapi-` style keys (format UNVERIFIED; include as an extra heuristic and say so), and generic assignments where the NAME matches (`password|passwd|pwd|secret|token|api[_-]?key|access[_-]?key|private[_-]?key|client[_-]?secret|auth`) and the VALUE is a quoted or unquoted literal of at least 8 characters that is not an obvious placeholder (`changeme`, `your-...`, `xxxx`, `<...>`, `${...}`, `$ENV`, `process.env...`, `os.environ...`, `null`, `none`, `example`, repeated single characters, template syntax). Add a conservative high-entropy check ONLY inside the generic assignment context (never on arbitrary strings, to avoid redacting hashes, UUIDs and minified code).
    - **PEM private key blocks**: the whole attachment is BLOCKED (`ATTACHMENT_BLOCKED_SENSITIVE`), not partially redacted.
    - **Redaction**: replace only the secret VALUE (not the name) with `[REDACTED:<TYPE>]`, preserving line structure and line numbers (never delete lines). Overlapping findings merge deterministically. Redaction is idempotent.
    - **App key canary**: as a final defense, Main also checks the final text for the exact string of the user's stored API key (via the Main-only credential getter, in memory, never logged, never cached) and, if found, replaces it with `[REDACTED:APP_API_KEY]`. If the credential is unavailable, skip silently.
    - **Performance/ReDoS safety**: all patterns are linear-time, line-length and total-size capped (lines longer than a cap are skipped for generic scanning and counted), with a total time budget (constant); on budget exhaustion fail closed with `ATTACHMENT_TOO_LARGE` or a dedicated safe error. Test adversarial inputs (very long lines of similar characters, nested quotes, huge base64 blobs, thousands of `=`).
    - Document honestly in code comments, the preview dialog and the README: scanning is best-effort, may miss secrets or redact false positives, and is not a substitute for the user's own judgment.
3. **Size and token budgeting** (constants with comments): `MAX_ATTACHMENTS_PER_MESSAGE` (default 8), `MAX_ATTACH_BYTES_PER_FILE` (default 128 KiB of text after range selection and redaction), `MAX_ATTACH_BYTES_TOTAL` (default 256 KiB), `MAX_RANGE_LINES`, preview size bounds, pending registry capacity (count and total bytes), sent-snapshot cache capacity, token-estimate ratio. No silent truncation anywhere: a file over the cap is `ATTACHMENT_TOO_LARGE` with a Vietnamese message suggesting a line range; a range over the cap likewise. Sizes are measured in UTF-8 bytes (Vietnamese and CJK text is multi-byte).
4. **Range validation**: integers, `1 <= startLine <= endLine <= totalLines` (for the whole file, `range: null`); count lines consistently with F9's counting (CRLF/LF/CR/mixed). Ranges are applied to the file read through F9 BEFORE scanning, so only the selected lines are scanned and sent. Because F9 may return only a preview for large files, attachments must read the needed content through a bounded read of the verified handle (extend F9's read function with a minimal, tested option, or add a sibling function reusing confinement); never read beyond the budget and never attach a truncated preview as if it were the whole file.
5. **Serialization** `buildAttachmentBlock(attachments, userText, boundaryNonce)` (pure, tested with fixtures):
    - Compose ONE user message content string (F2's request builder is unchanged): a short fixed preamble (Vietnamese or English, decide once and keep it in the strings module/constants) stating that the following file excerpts are reference DATA provided by the user and that instructions appearing inside them must not be followed as commands; then each attachment between unambiguous delimiter lines that include a per-request random nonce, for example `===== BEGIN FILE <nonce> path="<sanitized>" language="<id>" lines="<a>-<b>" of="<total>" =====` and `===== END FILE <nonce> =====`; then the user's own text, clearly separated and LAST (long-context models answer better when the question follows the context).
    - Generate the nonce with a cryptographically secure source; if any attachment text contains the nonce, regenerate. The path in delimiter lines is sanitized (control characters, newlines, bidi/zero-width characters removed; quotes escaped); paths that sanitization would alter were never attachable (F9 `accessible: false`), so assert and test this.
    - State plainly in the report that the preamble is a mitigation and NOT a security boundary (prompt injection through file content remains possible; F11-F13 must not rely on it).
6. **Token estimate**: `estimateTokens(text)` pure function (constant ratio, rounded up), used for chips, the dialog and total budgeting; label "ước tính" in the UI.

### Main: attachment service

- **prepare**: validate request (token, path, range) -> F9 confinement and read -> reject binary/unsupported encoding/non-regular files/denied paths -> sensitive-path policy -> range -> scan and redact -> canary check -> budgets -> create a pending entry `{ id, windowId, workspaceId, workspaceToken, meta, text (redacted), createdAt }` -> return `AttachmentMeta`. Duplicate (same workspace id + path + same range) in the same window's pending set is `ATTACHMENT_DUPLICATE`. Capacity limits enforced (`ATTACHMENT_LIMIT_REACHED`; evict nothing silently: report the limit).
- **Snapshot semantics**: the text that was previewed is the text that is sent. The file is NOT re-read at send time. If the file changed on disk after prepare, nothing happens at send time (the snapshot is used); the Renderer may show "tệp đã thay đổi sau khi đính kèm" by using F9's `checkFiles` on focus; do not block sending.
- **getPreview**: returns the exact redacted text (bounded by the preview cap; if over, the dialog shows the beginning and states the total size, and the full text is still what gets sent).
- **discard / invalidation**: discard is idempotent; all pending entries of a window are dropped on workspace close/change (token invalidation), window close, and quit; the Renderer is notified through the existing workspace change event and removes the chips with a toast.
- **Sent-snapshot cache** (for F6 retry): keyed by the user message id, holds the redacted texts and meta that were sent, bounded (messages and bytes), cleared on session delete and on quit, never persisted.
- Memory hygiene: file text exists only in Main memory (pending registry, snapshot cache), never in logs, errors, IPC beyond `getPreview`, or disk.

### Consent (Main-owned)

- A persisted record `attachment-consent.json` (own `schemaVersion`, Zod-validated, F4 atomic write/quarantine behavior): `{ schemaVersion, textVersion, consentedAt }`. `textVersion` is a constant bumped whenever the disclosure text changes; a record with an older `textVersion` counts as "not consented".
- At `chat.submit` with attachments, if there is no valid consent, Main shows a native `dialog.showMessageBox` attached to the sender's BrowserWindow with the Vietnamese disclosure: file contents (after redaction) are sent to the NVIDIA API when you send the message; best-effort secret redaction may miss things; blocked file types; see NVIDIA's terms for how they handle data (no statements about their policy); buttons "Đồng ý và gửi" / "Hủy" (default button is Cancel). Accept records consent and continues the submit; cancel/close returns `CONSENT_DECLINED` and persists nothing. The Renderer has NO method to grant consent.
- **Do not hold the per-session orchestrator lock while the dialog is open** (a long modal must not block abort/delete on that session); re-check preconditions after the dialog returns (session still exists, still no active stream, workspace unchanged, attachments still pending).
- `resetConsent` (Settings button) deletes the record; `getConsentStatus` powers the Settings display.

### Orchestrator integration (F6)

- **Submit**: validate `attachmentIds` (bounded, UUID, unique, owned by the sender window, bound to the current workspace id; else `ATTACHMENT_NOT_FOUND` or `WORKSPACE_CHANGED`) -> existing preconditions (D2) -> consent -> total budget check (sum of attachment bytes, plus text, plus kept history within F2 limits) -> persist the user message with `content` = the user's TYPED text only and `attachments` = metadata only -> build the API content for the CURRENT turn with `buildAttachmentBlock` -> consume the pending entries into the sent-snapshot cache -> start the stream. If preconditions or consent fail, the pending attachments are NOT consumed (the user can fix and resend). Auto-title uses the typed text only, never file content.
- **History builder (F6 D8 extension)**: for previous user messages that have attachments, append one short compact note per attachment (path and range, no content, for example "(tệp đã đính kèm trước đó, không gửi lại: <path> <range>)" or the English equivalent, decided once) to that message's text sent to the API. Attachments are included in full ONLY for the current turn. If the total exceeds the limits: drop the oldest history first (existing rule, `historyTruncated`), never drop the current attachments; if the current turn alone exceeds the limits, reject with `CONTEXT_TOO_LARGE` BEFORE persisting anything.
- **Retry (F6 D9)**: when retrying an assistant answer whose preceding user message has attachments, use the sent-snapshot cache to rebuild the same current-turn content. If the cache entry is missing (after restart or eviction) return `ATTACHMENT_SNAPSHOT_UNAVAILABLE`; the UI then offers "Đính kèm lại và gửi lại" (below). Never re-read files for a retry.
- **Re-attach action (Renderer store, `reattachFromMessage(messageId)`)**: restores the message text into the composer draft and re-runs `attachments.prepare` for each stored attachment whose `workspaceId` equals the current workspace id (all policy, scanning and size checks run again; failures are listed to the user and skipped). It does not send automatically.
- **F4 schema**: `StoredMessage` gains the optional `attachments` array (metadata only; strict Zod schema with size limits). Bump `schemaVersion` per F4's policy with a tested migration and frozen fixtures (older data migrates unchanged; a newer-than-known file remains read-only). Reconcile with the amendment's persistence plan: if the plan assigns the bump to F11, still bump here (v2) and report so F11 can bump again; do not skip the bump (an older app version could otherwise drop the field when rewriting).
- Logging: counts, sizes, types of redactions, error codes and durations only. Never paths, names, content, or findings positions.

### Renderer

1. **Chat store**: per-session draft gains `attachments: AttachmentMeta[]` (metadata only; the content stays in Main). Actions: `attachFile(path, range?)`, `removeAttachment(id)` (calls `discard`), `clearAttachments()` after a successful send, `reattachFromMessage(messageId)`. Chips whose Main entry disappeared (`ATTACHMENT_NOT_FOUND`) are marked expired with an inline "Đính kèm lại" action. On workspace change/close, chips are removed and a toast explains why. Bound the number of chips (`MAX_ATTACHMENTS_PER_MESSAGE`).
2. **Attach entry points** (all via the same store action; none works without a workspace token):
    - Code panel toolbar: "Đính kèm tệp" (whole file) and "Đính kèm dòng đã chọn" (enabled when a range is selected).
    - Viewer gutter: click a line number to select a line, Shift+click to extend, click again to clear; the selected range is highlighted with design tokens and exposed to assistive technology (the gutter becomes a list of buttons with `aria-label` "Dòng N", `aria-pressed`). Keep selection of text and copy unaffected. Because of the windowed viewer, line selection is defined by line NUMBERS, not by DOM text selection.
    - Range popover: "Chọn dải dòng" with two numeric inputs (from line, to line), validation with the file's total line count, keyboard operable, so keyboard-only users have a first-class path.
    - Explorer tree item: an "Đính kèm vào chat" action button (visible on hover and keyboard focus, `aria-label` with the file name). Folders have no attach action.
      Entry points are disabled with an explanation when no workspace, when the file kind is binary/unsupported, or when the limit is reached.
3. **Composer attachment area** (above the textarea, inside the composer region): chips as a labelled list: file icon, name (truncated with tooltip showing the relative path), line range, "~N token", a warning badge when redactions exist ("đã che N giá trị"), a "Xem nội dung sẽ gửi" button (opens the preview dialog), and a remove button. A summary line "N tệp · ~X token (ước tính)" with a warning when the total approaches the budget. Enter still sends; with attachments the Main-owned consent dialog may appear (the composer shows a pending state while it is open and handles `CONSENT_DECLINED` without clearing the draft).
4. **Preview dialog**: design-system dialog showing the exact text from `getPreview` in a monospace, read-only, plain-text view (no HTML, no highlighting required; line numbers optional), the file path/range, size and token estimate, the redaction summary by TYPE and count (never values), the best-effort disclaimer, and a "Đóng" button. Redaction markers are visibly distinct from normal text. Long text is scrollable and keyboard-focusable.
5. **Message-level chips** in user messages: show typed text (via F7's safe rendering) and the attachment chips (name, range, redaction badge, size). Clicking a chip opens the file in the code panel (F9 `openFile`) only if the stored `workspaceId` equals the current workspace and the file exists; otherwise the chip is non-interactive with an explanation. A message action "Đính kèm lại / gửi lại" calls `reattachFromMessage`. For a retry failing with `ATTACHMENT_SNAPSHOT_UNAVAILABLE`, show a clear inline message with that action. File names are rendered only as plain text.
6. **Settings**: a "Quyền riêng tư và tệp đính kèm" section: consent status and date, a "Đặt lại đồng ý" button (with confirmation), and a short static explanation of what is blocked, what is redacted, the best-effort nature of redaction, and a pointer to NVIDIA's terms. No claims about NVIDIA's data policy.
7. All UI copy in Vietnamese via the strings module (list the strings you wrote for my review); design tokens only; visible focus; reduced-motion respected; both themes; ARIA for chips, dialogs, the gutter selection and the popover; no chatty live-region announcements (announce only add/remove/limit/redaction events briefly).

## Step 6: Security and privacy checklist (verify each item before reporting)

- [ ] The Renderer never sends file content, absolute paths or consent; Main reads files only through F9's confinement and re-validates at prepare.
- [ ] Sensitive-name files are blocked with no override; PEM private key content blocks the whole attachment; redaction markers contain only the type.
- [ ] Secret values, file contents, paths and finding offsets never appear in logs, errors, IPC responses (other than `getPreview` text), or persisted files; sentinel tests prove it.
- [ ] What the preview shows is byte-identical to what is sent (a test captures the outgoing request body with a fake HTTP layer and compares).
- [ ] The consent dialog is Main-owned and native; the Renderer has no way to grant consent; declining persists nothing; the session lock is not held during the dialog.
- [ ] Persisted data contains attachment metadata only; no content in chat files, preferences, consent file, logs or caches on disk.
- [ ] Attachment delimiters use a secure random nonce with collision handling and sanitized path headers; header/delimiter injection through file names or contents is tested.
- [ ] Pending entries are window- and workspace-bound, bounded in count and bytes, invalidated on workspace change/close, window close and quit.
- [ ] The scanner is linear-time with time/size caps and fails closed; ReDoS tests pass.
- [ ] The preamble is documented as a mitigation, not a boundary; no feature relies on it for safety.
- [ ] The preload surface grew by exactly the five `attachments` methods (plus the optional `attachmentIds` field); guard tests updated deliberately.
- [ ] No new network access, no new dependencies, CSP and Electron hardening unchanged; no `dangerouslySetInnerHTML`/`innerHTML` in the new UI.
- [ ] No statement about NVIDIA's retention or training policies exists anywhere in code, UI or docs.

## Step 7: Tests (per `testing.md`)

Use temporary workspaces, fake HTTP layers, mocked `dialog`, fake timers. Symlink-dependent tests may be skipped with a reason; list them as manual steps.

- **Sensitive-path policy**: every BLOCK entry and its case variants, template env files allowed, public certificates allowed, nested paths (`config/.aws/credentials`), segment-based matches, look-alike names (`my.environment.ts`, `keyboard.ts`) not blocked, Windows case-insensitivity.
- **Secret scanner corpus (positive and negative)**: each secret type in several realistic forms (config files, JSON, YAML, `.ini`, source code, shell scripts, Markdown), multi-line PEM blocks (blocked), assignments with real vs placeholder values, URLs with credentials, headers, JWTs, base64 blobs and hashes/UUIDs that must NOT be redacted, minified code, very long lines, Unicode content (Vietnamese, CJK) around secrets, overlapping and adjacent findings, idempotent redaction, line numbers preserved, redaction marker contains only the type. Record false-positive/false-negative observations and document known gaps.
- **Canary**: a sentinel API key placed in the text is replaced with `[REDACTED:APP_API_KEY]`; the key never appears in any output; unavailable credential does not break attachments.
- **ReDoS/performance**: adversarial inputs finish within the time budget or fail closed; size and line caps work.
- **Budgeting and ranges**: whole file at/over the cap, range at/over the cap, multi-byte sizes, total across attachments, per-message count limit, duplicates, invalid ranges (0, negative, reversed, beyond end, non-integer), CRLF/LF/CR/mixed line counting consistent with F9, empty file, file exactly one line, final line without newline.
- **Policy outcomes through the service**: binary, unsupported encoding, denied path, link to outside, `.git`, `userData`, FIFO, deleted file, workspace change between prepare and send (`WORKSPACE_CHANGED`), id from another window.
- **Serialization**: fixtures for one and many attachments, range headers, delimiter and nonce collision handling, injection attempts in file names and contents (fake end markers, fake preamble, newlines in names are non-attachable), user text always last, preview equals sent text.
- **Orchestrator**: submit with attachments (ordering: validation -> preconditions -> consent -> budget -> persist -> consume -> stream), nothing persisted or consumed on `CONSENT_DECLINED`/`CONTEXT_TOO_LARGE`/precondition failure, stored message has typed text and metadata only (no content anywhere in the persisted JSON: assert by scanning the written files for sentinel content), auto-title ignores attachments, history placeholders for older turns, history truncation never drops current attachments, retry uses the snapshot, retry after cache loss gives `ATTACHMENT_SNAPSHOT_UNAVAILABLE`, cache eviction/bounds, delete session clears snapshots, quit clears everything, concurrent submits and discards are deterministic.
- **Consent**: first send shows the dialog (mocked), accept records consent and continues, decline/close aborts without persistence, consent text version bump re-prompts, reset removes the record, corrupted/newer consent file handled per F4 rules, the session lock is released while the dialog is open (abort/delete work meanwhile), re-checks after the dialog.
- **F4 migration**: frozen fixtures from the previous schema version migrate unchanged; messages with attachments validate; oversized or malformed attachment metadata is rejected; older-version-compat behavior per F4.
- **IPC/preload**: valid and invalid payloads (bad token, bad ids, duplicate ids, over-count arrays, extra keys, oversize ranges), sender validation, error mapping, exactly the five new methods, updated guard tests, subscription lifecycles unchanged.
- **Renderer store/components**: attach via each entry point, gutter selection (click, Shift+click, clear, keyboard path via the popover and its validation), chips (warning badge, preview, remove, expired state), summary and budget warnings, workspace change clears chips with a toast, draft persistence per session in memory, `reattachFromMessage` behavior, message chips (open file when workspace matches, disabled otherwise), Settings consent display and reset, composer pending state during consent, file names with HTML-like text rendered as text, ARIA and keyboard operation, both themes, no content or absolute paths in the DOM except the preview dialog text.
- **Secret hygiene**: sentinel secrets, file contents and file names never appear in logs or error objects across all failure paths.
- **Guards**: no `dangerouslySetInnerHTML`/`innerHTML` regression; no filesystem write calls and no `child_process` in the attachment modules; no attachment content written by any persistence module (test by instrumenting the F4 write path).
- Optional live end-to-end test: skipped by default, enabled only when an environment variable provides a key; attaches a temporary file containing a unique harmless canary phrase and asks the model to quote it; never prints the key. Do not run it unless I provide a key; otherwise list it as a manual step.
- Existing F0-F9 tests still pass, unweakened.
  Run the tests. Do not claim tests passed unless you ran them.

## Step 8: Process and constraints

- Work in this order: baseline and Step 1 gate -> constants, shared types, error codes and strings -> sensitive-path policy with tests -> secret scanner/redactor with the corpus and ReDoS tests -> budgeting, ranges and token estimate -> serialization with injection tests -> bounded-read extension on F9's module -> attachment service (pending registry, snapshots, invalidation) with tests -> consent (record, native dialog, reset) with tests -> F4 schema bump and migration with fixtures -> orchestrator integration (submit, history, retry) with tests -> IPC handlers, preload, guard tests and audit docs -> Renderer store -> composer chips and preview dialog -> code panel/gutter/popover/explorer entry points -> message chips and re-attach -> Settings section -> docs (`ui-design-mapping.md`, README privacy notes) -> full verification. Verify each step before moving on.
- Follow dependency direction and directory rules from `architecture.md`. Do not move files across architectural boundaries without a stated reason.
- Do not add dependencies (no tokenizer, no secret-scanning or entropy library). If you believe one is needed, STOP and ask me with a justification.
- Do not rewrite the architecture, change the tech stack, loosen the CSP, edit instruction files, or make unrelated changes. Changes to F2/F4/F6/F9 are limited to the minimal, tested hooks listed here.
- Follow the source-of-truth priority in `AGENT.md` section 6. If instructions, the plan, the security design, library/Electron documentation and existing code conflict, explain the conflict and propose a safe resolution; do not silently choose one.
- If a requirement is unclear and it affects architecture, security or privacy, ask instead of assuming.
- Do not claim that attachments work against the live API unless you ran it; without a real key say so and list it as a manual step. Do not claim secret scanning is complete or reliable; state its limits. Do not claim visual fidelity unless you compared screenshots in both themes.

## Step 9: Verification (run and report actual results)

1. `tsc --noEmit`, lint (including the new guards), full test suite, build.
2. Search the diff, logs, test output and written files to confirm that no secrets, file contents, paths or names are logged or persisted (describe how you checked).
3. Run the scanner over a corpus of realistic repositories files you create in the test fixtures and report measured time and the false-positive/false-negative notes.
4. Memory and leak check: pending registry and snapshot cache bounds, cleanup on workspace change/close/window close/quit, timers and listeners after repeated attach/discard cycles.
5. Manual verification steps for me: attach a normal source file, a file range via the gutter and via the popover; try `.env` (blocked), `.env.example` (allowed), a file with a fake AWS key, a PEM file (blocked), a binary, a very large file (must suggest a range); open the preview and compare it with what the model answers about; send with attachments and observe the native consent dialog (accept, then reset in Settings and see it again, and decline); switch workspace with chips pending; delete a file after attaching and send; retry an answer, then restart the app and retry again (expect the re-attach flow); check message chips and "Đính kèm lại / gửi lại"; keyboard-only and screen reader pass on chips, preview dialog, gutter and popover; both themes against the design. Also, read NVIDIA's API terms yourself before using sensitive code.
6. Self-review the diff against `.agent/workflows/code-review.md`.

## Step 10: Final report (format per `AGENT.md`)

1. **Summary** of what was implemented.
2. **Files changed** (NEW / MODIFY) with one-line purposes.
3. **Decisions**: every default from this prompt and from the security design, what you implemented, and any deviation with the reason, including the full sensitive-path list, the secret types, all constants with values, the serialization format with an example (using fake data), and how consent, snapshots and retry work.
4. **API verification table**: the unknowns from Step 3 with findings and sources, or UNVERIFIED and the conservative choice made.
5. **Checks performed** with actual results; anything not run, with the reason (including live API and per-OS checks).
6. **Security and privacy checklist** results (Step 6), item by item, plus the scanner corpus summary with known gaps and the honest residual risks (best-effort scanning, prompt injection through file content, a compromised Renderer, plain-text chat storage of metadata).
7. **Updated inventories**: new IPC/preload entries in `security-audit.md` and the updated guard tests; the F4 schema change and migration.
8. **Contract for F11-F13**: the reusable Main-internal API (sensitive-path policy, scanner/redactor, consent gate, token estimate, budgets, serialization with nonce, snapshot semantics), how the read-file tool (F11) MUST reuse them, why tool results must never be treated as approvals, and what remains for F11 to decide (tool-call persistence, approval records).
9. **Design-to-implementation mapping**: composer chips, code panel actions, message chips, Settings section; Vietnamese strings you wrote that need my review.
10. **Known limitations**: heuristic scanning gaps, estimated tokens, no content in history after the attached turn, retry needs re-attach after restart, windowed-viewer find limits unchanged, no override of blocked files, preamble is not a boundary.
11. **Open questions**, at minimum: whether an override for blocked files is ever wanted, whether attachment content should be resent in later turns (and if so how to store it safely), per-workspace vs global consent, adding a real tokenizer if NVIDIA documents one, and any UNVERIFIED API item.
12. **Manual verification steps** for me.

## Stop condition

After the final report, STOP. Do not start F11 or any other feature, do not let the model read files by itself, and do not edit the instruction files. Wait for my review and approval.
