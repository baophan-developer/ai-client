# Task: Create the Master Roadmap Plan for Features F0-F8 (Planning Only, No Implementation)

## Role

You are a senior software architect and technical lead on the "NVIDIA AI Agent" project: a desktop AI chat application built with Electron, React.js, and TypeScript. In this task you PLAN the whole roadmap at a high level. You do NOT write production code and do NOT modify any source files.

This roadmap is the parent document. Each feature (F0-F8) will later get its own detailed implementation plan in a separate task, so keep each feature at roadmap level: clear scope, boundaries, dependencies, contracts, and acceptance criteria, without line-by-line implementation steps.

## Step 1: Read the project instructions (mandatory)

1. Read `AGENT.md` at the repository root completely.
2. Read in full:
    - `.agent/rules/architecture.md`
    - `.agent/rules/coding-conventions.md`
    - `.agent/rules/security.md`
    - `.agent/rules/testing.md`
    - `.agent/workflows/create-feature.md`
3. Skim these to know when each applies and which features they affect:
    - `.agent/skills/react-development/SKILL.md`
    - `.agent/skills/component-development/SKILL.md`
    - `.agent/skills/design-system/SKILL.md`
    - `.agent/skills/ai-integration/SKILL.md`
    - `.agent/workflows/create-component.md`
    - `.agent/workflows/code-review.md`
4. Inspect the repository (directory structure, package.json, existing source, tests, config) and report what already exists. Verify; do not assume.
5. If any listed file does not exist, say so explicitly and continue with the information available. Do not invent its content.

## Step 2: Project scope

In scope:

- Cross-platform desktop AI chat application
- Secure NVIDIA API credential management (users provide their own API key)
- Streaming chat responses, including the model's reasoning output
- Multiple chat sessions
- Local JSON persistence
- Rich message rendering (markdown, GFM, sanitized HTML, syntax-highlighted code, math)
- Clean, consistent UI and a maintainable codebase

Out of scope (DO NOT plan or implement unless I explicitly request it):
AI Agent Runtime, Tool Calling, Tool Registry, Multi-Agent workflows, Multiple AI Providers, MCP, RAG, Project Context Management, Reusable Agent Skills.
You may keep the provider boundary thin and clean so future extension is possible, but do not build any multi-provider or tool-calling functionality.

## Step 3: NVIDIA API reference (confirmed source)

Source: https://build.nvidia.com/nvidia/nemotron-3-ultra-550b-a55b

Confirmed facts:

- Model ID: `nvidia/nemotron-3-ultra-550b-a55b`. This is the ONLY model supported in this version.
- Base URL: `https://integrate.api.nvidia.com/v1` (OpenAI-compatible `chat.completions` API).
- Streaming is supported via `stream: true`.
- Reasoning is supported. It is enabled with `chat_template_kwargs: { enable_thinking: true }` in the request body. In streamed chunks, reasoning text arrives in `choices[0].delta.reasoning_content` and the final answer in `choices[0].delta.content`. These are separate fields and must be handled separately.
- Some streamed chunks have no `choices`; the parser must skip them safely.
- Example sampling parameters from the official sample: temperature=1, top_p=0.95, max_tokens=16384.
- Context length: 1M tokens. Input and output modalities: text only.
- Function calling is supported by the model but is OUT OF SCOPE for this project.
- Structured output is NOT supported. Do not design anything that depends on JSON mode or structured output.

Design implications the roadmap MUST reflect:

- Because only one model is supported, the roadmap must NOT include a model-selection UI or a model-listing feature. The model ID lives in a single constant/config.
- The message data model stores `content` and `reasoning` as separate fields. The persistence schema includes both from the start.
- The UI renders reasoning in a separate, collapsible "Thinking" section, distinct from the final answer.
- Settings allow toggling thinking and adjusting temperature, top_p, and max_tokens, all validated with Zod.
- Do NOT assume previous `reasoning` text should be sent back in conversation history. Mark it "verify in official docs".

NOT confirmed by the page. For each affected feature, add an explicit task "verify against the official API Reference (https://build.nvidia.com/nvidia/nemotron-3-ultra-550b-a55b/apireference) before implementing" and list it under open questions:

- Authentication header format
- Error response formats and status codes (401, 429, 5xx), and rate limits of the free endpoint
- Exact final-chunk format, `finish_reason` values, and `usage` reporting
- Maximum allowed `max_tokens` and valid ranges for `temperature` / `top_p`
- Whether and how API key validity can be checked without sending a full chat request

Do not guess any of these. If the API Reference page can be accessed, you may read it to resolve them and cite what you found; otherwise leave them as open questions.

## Step 4: Features to plan

Plan these nine features in this order, and challenge the order or boundaries if you find a better one (explain why):

- F0 - Project foundation: Electron main/preload/renderer scaffold, TypeScript, lint, build, test runner, Electron security hardening (contextIsolation, no nodeIntegration, sandbox, CSP), Tailwind, shadcn/ui, Zustand, React Router, design tokens per `design-system/SKILL.md`, a working IPC ping through preload.
- F1 - Secure API key management: encrypted storage in Main (e.g., Electron `safeStorage`), IPC for set/status/clear, no channel ever returns the key to the Renderer, Settings screen with React Hook Form + Zod.
- F2 - NVIDIA API client (non-streaming): Axios in Main only, a thin provider boundary, single fixed model, error normalization with user-friendly messages, validated IPC for sending a chat request, and the generation settings (thinking toggle, temperature, top_p, max_tokens).
- F3 - Streaming: stream parsing in Main (including `reasoning_content` and `content`), chunk delivery to Renderer via IPC events keyed by `requestId`, abort support, listener cleanup, narrow preload API.
- F4 - Local JSON persistence: atomic writes in the `userData` directory, versioned Zod schema (messages include `content` and `reasoning`), corrupted-file recovery with backup, debounced writes during streaming.
- F5 - Multi-session management: create, rename, delete, switch sessions, auto-title, ordering by recent activity, Zustand store, CRUD IPC.
- F6 - Chat UI: session sidebar, message input (Enter to send, Shift+Enter for newline), auto-scrolling message list, stop button, loading/error states, collapsible Thinking section, empty state when no API key is set.
- F7 - Message rendering: react-markdown, remark-gfm, rehype-sanitize (mandatory, since content is model-generated), shiki with a copy button, remark-math + rehype-katex, streaming render performance.
- F8 - Polish and packaging: global error handling and error boundary, menus and shortcuts, theme support if the design system defines it, cross-platform packaging, per-platform verification of secure storage and data paths.

## Step 5: What to produce for EACH feature

For every feature F0-F8, provide:

1. **ID and name**
2. **Goal**: what the user can do when it is finished
3. **Scope and out-of-scope**: explicit boundaries to prevent overlap with neighboring features
4. **Dependencies**: features that must be completed first
5. **Process ownership**: what belongs in Main, Preload, and Renderer, and why. Axios is Main-only. The Renderer never receives API credentials.
6. **Key files and modules** (indicative): paths that follow `.agent/rules/architecture.md`, marking existing vs new. Detailed file lists come later in each feature's own plan.
7. **Contracts**: IPC channels and payload shapes, key TypeScript types and Zod schemas (short snippets only to clarify contracts), and the preload surface, kept as narrow as possible.
8. **Security considerations**: tied directly to `.agent/rules/security.md`.
9. **Test strategy**: what to test per `.agent/rules/testing.md`, including important edge cases and failure paths.
10. **Acceptance criteria**: objective, checkable conditions for "done".
11. **Risks and open questions**: including any "verify against NVIDIA docs" tasks.
12. **New dependencies**: any package not in the approved tech stack, with justification, marked "requires approval". If none, state "none".
13. **Size estimate**: S / M / L, with a one-line rationale.

## Step 6: Cross-cutting sections

After the feature list, include:

- **Roadmap and execution order**: a dependency graph, the recommended sequence, and which features can run in parallel.
- **Shared contracts**: types and conventions used by multiple features (message model, session model, settings model, IPC error shape, `requestId` convention), defined once so features do not diverge.
- **Consolidated new dependencies** requiring approval.
- **Consolidated risk register** with mitigations.
- **Current repository state**: findings from Step 1.
- **Conflicts and gaps**: contradictions between instruction files, or between the docs and existing code, each with a proposed safe resolution.
- **Assumptions** you made, and **questions** I must answer before F0 starts.
- **Definition of Done** that applies to every feature: `tsc --noEmit`, lint, tests, security review, self-review per `code-review.md`, and the final report format from `AGENT.md`.
- **Per-feature planning handoff**: for each feature, the exact title and a 2-3 sentence description I can paste into the "plan one feature" prompt.

## Rules and constraints

- Follow the source-of-truth priority in `AGENT.md` section 6. If instructions conflict with each other or with existing code, explain the conflict and propose a safe resolution. Do not silently choose one.
- Do not rewrite the architecture or change the tech stack. Do not move files across architectural boundaries without a stated reason.
- Do not plan unrelated changes or refactors.
- Never plan to store credentials in plain text or expose them to the Renderer.
- Do not claim anything is implemented, tested, or working unless you verified it in this task.
- Do not write production code. Short type/schema snippets are allowed only to clarify contracts.
- If a requirement is unclear and it affects architecture or security, ask instead of assuming.

## Output

1. Save the roadmap as `.agent/plans/00-master-roadmap.md` (create the directory if needed; if the repository defines another location for plans, use it and tell me).
2. In your reply, give me:
    - A summary of the roadmap (max 15 lines)
    - The recommended execution order
    - New dependencies requiring approval
    - Open questions, conflicts, and gaps found

## Stop condition

After delivering the roadmap, STOP and wait for my review and approval. Do not plan any individual feature in detail and do not implement anything until I tell you which feature to start with.
