# Task: Roadmap Amendment F9-F14 - Workspace, File Context and Agent Tools (Planning Only, No Implementation)

## Role

You are a senior software architect with a security focus on the "NVIDIA AI Agent" project (Electron, React.js, TypeScript). In this task you PLAN an amendment to the master roadmap. You do NOT write production code and do NOT modify source files.

## Step 1: Read and verify (mandatory)

1. Read `AGENT.md` completely.
2. Read in full: `.agent/rules/architecture.md`, `coding-conventions.md`, `security.md`, `testing.md`, and the skills under `.agent/skills/` (especially `ai-integration` and `design-system`).
3. Read the existing plans and reports: `.agent/plans/00-master-roadmap.md`, `ui-design-mapping.md`, `security-audit.md` (IPC and preload inventories, residual risks), and the final reports of F1-F8, including their "Contract for F8", open questions and known limitations.
4. If a listed file does not exist, say so explicitly and continue. Do not invent its content.
5. Inspect the repository and report the real state. Which of F0-F8 are actually done and passing? What is the exact current IPC/preload surface, the main process structure, the stored-data schemas (F4 migration framework, `schemaVersion`), the F6 orchestrator, the F7 renderer pipeline, the F8 guard tests and packaging setup? Plan on top of verified facts, not assumptions.

## Step 2: Scope decision (made by me, explicitly)

I explicitly request the full scope of file/code interaction. This brings the following Future goals into scope for this amendment ONLY in the limited form defined below:

- Project Context Management: a single user-selected workspace folder. No indexing, no embeddings.
- Tool Calling, Tool Registry, Agent Runtime: a single agent loop with the single fixed model and single provider.
  Still OUT of scope: multi-agent, multiple providers, MCP, RAG/vector search, reusable agent skills, auto-update, telemetry, cloud sync, collaboration, interactive terminal (PTY), debugger integration, git operations beyond reading the current branch name.
  Because `AGENT.md` currently forbids implementing these goals, the plan must include PROPOSED edits (as text, NOT applied) to `AGENT.md` (Future goals and constraints), `.agent/rules/security.md` (new rules for filesystem and command execution), and `.agent/rules/architecture.md` (new modules and dependency direction). I will approve them before anything is changed.

## Step 3: Feature breakdown to plan (challenge the boundaries if you find a better split, and say why)

- **F9 Workspace and Explorer (read-only)**: choose workspace via native dialog (Main), recent workspaces, file tree (lazy loading, ignore rules, large directories), code viewer with tabs (read-only, reuse F7's highlighter, line numbers, encoding/line-ending detection, binary/large file handling), three-column layout (sessions + file tree sidebar, chat, code panel), status bar (branch from `.git/HEAD`, file count, language/encoding, line count), file watching or manual refresh.
- **F10 File context in chat**: attach files or selections to a message, explicit user consent before any file content is sent to the NVIDIA API, sensitive-file blocking and secret detection, size and token budgeting, how attachments are stored and displayed, how history reconstruction (F6 D8) treats attachments.
- **F11 Agent runtime foundation**: tool registry (typed tools with Zod schemas, risk levels), tool-call request/response handling for streaming and non-streaming, the agent loop (step/tool-call/time/token limits, abort, no silent continuation after errors), approval state machine, persistence of tool calls/results (schema v2 with migration from F4), read-only tools (for example list directory, read file, search text within the workspace) with their consent rules, UI primitives (tool call cards, status, approval card).
- **F12 File edits**: model-proposed edits, diff view (as in the design), accept/reject per change, atomic writes preserving encoding/BOM/line endings, conflict detection when the file changed on disk, checkpoint/undo, create/rename/delete policy, limits.
- **F13 Terminal commands**: command proposal card with approval ("Chấp nhận lệnh" in the design), execution in the workspace, output streaming with caps, timeout and kill of the whole process tree, environment sanitization, platform shell handling (Windows/macOS/Linux), concurrency limits, audit trail.
- **F14 Re-audit and release hardening**: update IPC/preload allowlist guard tests and the security audit, dependency audit, packaging impact, regression of F0-F8 behavior, documentation.

## Step 4: NVIDIA API facts for tool calling

Confirmed from NVIDIA's model documentation: the model supports tool use and function calling; its documented examples use OpenAI-style `tools` and `tool_choice`, and note `chat_template_kwargs` with `enable_thinking: true` and `force_nonempty_content: true` for tool calls and coding agents. Structured output is NOT supported. Those examples target self-hosted servers.
NOT confirmed for the hosted endpoint (`https://integrate.api.nvidia.com/v1`, model `nvidia/nemotron-3-ultra-550b-a55b`); verify against the official API Reference (reach pages via search, do not guess URLs) or mark UNVERIFIED and design tolerantly:

1. Whether hosted tool calling works and which request fields it accepts (`tools`, `tool_choice`, `parallel_tool_calls`).
2. The streamed format of tool calls (`delta.tool_calls`, argument fragments, indices, finish reason) and the non-streamed format.
3. Interaction between reasoning (`reasoning_content`) and tool calls; whether `force_nonempty_content` is needed on hosted.
4. Behavior on malformed or partial arguments; limits on tool count, schema size and argument size.
5. How tool results must be sent back (`role: 'tool'`, `tool_call_id`) and whether reasoning must be omitted from history.
   Treat tool-call arguments as UNTRUSTED model output: always parse defensively, validate with Zod, and never assume the JSON is well-formed.

## Step 5: Security architecture (deliver as `.agent/plans/agent-security-design.md`)

Provide a threat model (assets, actors, trust boundaries, abuse cases) and concrete design decisions for at least:

1. **Workspace confinement**: all filesystem access is in Main only; canonicalization with `realpath`, symlinks and Windows junctions, case-insensitive filesystems, Windows reserved names/UNC/8.3 short names/alternate data streams, null bytes, TOCTOU between check and use, depth limits; the Renderer only ever sees workspace-relative paths.
2. **Sensitive data policy**: default-deny list (for example `.env*`, private keys, credential stores, the app's own `userData`, `.git` internals), secret-pattern scanning before any content is sent to the API, user override rules, and what is never overridable (the app's own encrypted credential file).
3. **Privacy and consent**: what leaves the machine, when, and how the user sees it before it is sent; per-attachment vs per-session consent; how this is recorded and displayed.
4. **Prompt-injection model**: file contents, command output, and model text are all untrusted; define how they are delimited and displayed, why no tool result can approve anything, and why approvals can never be auto-granted by model text.
5. **Approval design**: one-time approval ids bound to the exact immutable action (hash of the exact command/diff and cwd), expiry, display of the full exact text with bidi/zero-width/control characters neutralized, no truncation of what is approved, no "always allow" in v1, state machine with explicit terminal states. Evaluate in-app approval card vs a Main-owned native confirmation dialog for command execution, discuss the limits when the Renderer is compromised, and recommend one (hybrid allowed).
6. **Write safety**: atomic writes, preserving encoding/BOM/line endings, conflict detection, checkpoints/undo storage and retention, size limits, protected paths, what happens on partial failure.
7. **Command execution**: shell vs direct spawn trade-offs per platform, command string handling and injection risks, cwd confinement, environment sanitization (never pass secrets), no stdin, timeouts, output caps, whole-process-tree termination on abort/timeout/quit, concurrency limits, behavior on app crash (orphaned processes), Windows-specific issues, non-goals (no sudo/elevation helpers).
8. **Agent loop limits**: max steps, tool calls, wall time, tokens and output bytes; user stop; loop detection; what happens after repeated tool errors.
9. **IPC/preload inventory (proposed)**: every new channel and event with direction, Zod schema, sender validation, returned data and error codes; the narrowest possible surface; how F8's exact-allowlist guard tests are updated deliberately.
10. **Persistence**: schema v2 for messages (attachments, tool calls, tool results, approvals) using F4's migration framework with fixtures; workspace/recent-workspace storage in its own versioned file; retention; what is never stored (file contents beyond what the user attached to a message?). Decide and justify.
11. **Electron/CSP/packaging impact**: confirm no CSP loosening, no native modules, no `nodeIntegration`; effect on fuses and packaging; file-watching approach and its dependency needs (prefer built-ins; propose, do not assume packages).
12. **Residual risks** stated honestly (for example a compromised Renderer, approval fatigue, commands that look harmless but are not).

## Step 6: What to produce for EACH feature F9-F14

ID and name; goal; scope and out-of-scope; dependencies; process ownership (Main/Preload/Renderer); key modules and files (indicative, per `architecture.md`); contracts (IPC, types, Zod schemas, new error codes); UI changes mapped to the design (three-column layout, file tree, tabs, diff, approval card, status bar) and where each slot lives in `ui-design-mapping.md`; security considerations tied to the new design; test strategy including abuse cases; acceptance criteria; risks and open questions; new dependencies marked "requires approval" (prefer none); size estimate (S/M/L).

## Step 7: Cross-cutting sections

Dependency graph and execution order; shared contracts (workspace model, attachment, tool call/result, approval, agent run state, error codes); consolidated dependency list requiring approval; consolidated risk register; list of existing features touched by the amendment (F3 stream parsing for tool calls, F4 schema v2, F6 orchestrator and history rules, F7 rendering of tool cards/diffs, F8 guard tests, menus/shortcuts); proposed edits to `AGENT.md`, `security.md`, `architecture.md`; layout changes to the shell; assumptions; questions I must answer; Definition of Done per feature (typecheck, lint, tests, abuse-case tests, security checklist, self-review).

## Step 8: Default decisions (apply and report each; challenge any you consider unsafe)

- Every file write and every command execution requires explicit user approval each time; no "always allow" in v1.
- The design's "Luôn duyệt trước khi chạy lệnh Terminal" toggle exists but is locked ON in v1.
- No interactive terminal (PTY); commands run one at a time, output captured.
- One workspace at a time, chosen via the native dialog in Main; the Renderer never supplies absolute paths.
- Branch name read from `.git/HEAD`; no git commands executed.
- The agent can only use tools registered in the registry; tools have declared risk levels; read tools still require consent for content sent to the API.
- No new native modules.

## Constraints

- Follow the source-of-truth priority in `AGENT.md` section 6. Explain any conflict and propose a safe resolution; do not silently choose.
- Do not weaken any existing Electron security setting or contract of F1-F8 without an explicit, justified proposal.
- Do not assume NVIDIA API behavior; mark UNVERIFIED and design tolerantly.
- Do not claim anything is implemented or safe unless verified in this task.
- If a requirement is unclear and affects architecture or security, ask instead of assuming.

## Output

1. Append the amendment to `.agent/plans/00-master-roadmap.md` (new "Amendment 1: F9-F14" section; do not rewrite existing content).
2. Create `.agent/plans/agent-security-design.md`.
3. Create `.agent/plans/proposed-instruction-changes.md` with the exact proposed text changes to `AGENT.md`, `security.md` and `architecture.md` (NOT applied).
4. Propose updates to `ui-design-mapping.md` in a clearly marked section (layout, slots, status bar, approval card, diff view).
5. In your reply: summary (max 15 lines), recommended execution order, new dependencies requiring approval, top risks, open questions and conflicts.

## Stop condition

After delivering these documents, STOP. Do not apply the proposed instruction changes, do not plan any feature in implementation detail beyond this level, and do not implement anything. Wait for my review and approval.
