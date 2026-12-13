# Task: Align the App Shell Layout and the Settings Screen with the UI Design (Design = Visual Reference Only)

## Role

You are a senior frontend engineer on the "NVIDIA AI Agent" project (Electron, React.js, TypeScript, Tailwind CSS, shadcn/ui). The UI design has now been provided. Your job is to UPDATE the existing implementation so that (1) the overall application shell/layout and (2) the Settings screen follow the design's visual language and layout, while preserving EVERY feature in the approved development plan (F0-F8).

## Governing principle (read carefully)

- The UI design is a VISUAL REFERENCE ONLY: layout, proportions, colors, typography, component styling, tone of the copy.
- The development plan (`AGENT.md`, `.agent/plans/00-master-roadmap.md` and the feature plans) is the SOURCE OF TRUTH for WHAT features exist.
- NEVER remove, shrink, or drop a planned feature because the design does not show it. If the design lacks a UI for a planned feature, design a consistent one using the design-system tokens and reserve its place in the layout.
- NEVER build something because the design shows it if it is not in the plan (see "Design elements not in the plan"). Do not silently build it and do not silently ignore it: list it in the report for my decision.
- Features are still delivered in their own feature (F2, F3, F5, ...). This task does NOT implement them; it makes sure the layout, structure, and extension points are ready, so later features slot in without restructuring the shell.

## Step 1: Read before writing any code (mandatory)

1. Read `AGENT.md` completely.
2. Read in full:
    - `.agent/rules/architecture.md`
    - `.agent/rules/coding-conventions.md`
    - `.agent/rules/security.md`
    - `.agent/rules/testing.md`
    - `.agent/skills/design-system/SKILL.md` (source of truth for tokens, typography, shapes, motion)
    - `.agent/skills/component-development/SKILL.md` and `.agent/workflows/create-component.md`
    - `.agent/skills/react-development/SKILL.md`
    - `.agent/workflows/code-review.md`
3. Read the plans in `.agent/plans/` (master roadmap and any F0/F1 plans). They define what each feature must eventually put in the UI.
4. If any listed file does not exist, say so explicitly and continue. Do not invent its content.
5. Inspect the repository and verify the current state. Confirm F0 (scaffold, routing, Tailwind, shadcn/ui, Zustand) and F1 (credential service, IPC, preload, Settings form, credential status store) exist and work. If something required is missing, STOP and tell me exactly what. Do not silently build F0/F1 pieces inside this task.

## Step 2: Design reference

- Design image: `[DESIGN_IMAGE_PATH]` (three screens: first-run API key popup, "AI Agent Workspace", "Cài đặt & Quản lý API Key").
- Inspect the image yourself. If it is missing or too low-resolution to read layout or text reliably, STOP and ask me for higher-resolution crops of each screen. Do not guess.
- Colors, spacing, radii, shadows, typography, motion MUST come from the tokens in `design-system/SKILL.md`. Use the image only to decide which token applies. If the design needs a value with no token, do not hardcode it: report it as a gap and propose a token.

### What to take from the design

**A. Overall layout ("AI Agent Workspace")**

- Top header: logo + brand text on the left; on the right a status pill and a "Cài đặt" button.
- Left sidebar (fixed width) with a "Sessions Chat" section: title, new-session button, list items with title, one-line preview, time.
- Central chat panel: title bar, scrollable message area, composer at the bottom with a send button and a hint about Enter / Shift+Enter.
- Visual language of the cards, borders, radii, badges, buttons, and spacing.

**B. Settings ("Cài đặt & Quản lý API Key")**

- Header with a "Quay lại Workspace" button; a centered content column with a page title and one-line subtitle.
- Section "Quản lý API Keys" with a key icon, a primary action button, and a card with provider name, status badge, key line, "updated on" line, and action buttons.
- Section "Cấu hình giao diện cơ bản" with a two-column card grid; theme tiles ("Nền sáng (Mặc định)" and "Navy Tối") with a clear selected state.

## Step 3: Feature-to-UI map (the plan wins; every row must remain achievable)

Create the shell and the Settings page so that each planned feature has a defined home. "This task" means structure/styling now; the feature logic stays in its own feature.

| Feature | Where it lives in the UI                                                                                                                                                                               | In this task                                                                                                  |
| ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------- |
| F0      | App shell, routing, design tokens                                                                                                                                                                      | Build/align the shell                                                                                         |
| F1      | Settings: API key card (set/replace/clear/status); header status pill; "no API key" empty state with a link to Settings                                                                                | Restyle, reuse existing F1 logic                                                                              |
| F2      | Settings: "Generation settings" section (thinking toggle, temperature, top_p, max_tokens, Zod-validated); optional "Kiểm tra" slot on the key card only if the F2 plan confirms a safe way to validate | Reserve the section's place and order in the page structure; do not build controls without backend            |
| F3      | Composer: Stop button; streaming state indicators                                                                                                                                                      | Reserve the composer region and its action area                                                               |
| F4      | Persistence recovery notice (e.g., corrupted data restored from backup)                                                                                                                                | Reserve a notice/banner location in the shell                                                                 |
| F5      | Sidebar: session list, new session, rename, delete, active-session highlight                                                                                                                           | Build the sidebar frame (title area, scroll region, empty state) with a defined slot for the list and actions |
| F6      | Chat panel: message list, auto-scroll, composer, loading/error states, collapsible "Thinking" section per assistant message, empty states                                                              | Build the panel frame (title bar, message region, composer region) and empty states                           |
| F7      | Message rendering: markdown, code blocks with copy button, math                                                                                                                                        | Message region must support rich content width/overflow (code blocks scroll horizontally, no layout break)    |
| F8      | Theme (Light / Navy Dark), error boundary, menus/shortcuts, window minimum size                                                                                                                        | Implement theme now (design defines it); reserve the rest                                                     |

Rules for this map:

- Do NOT render controls that look functional but do nothing (no dead "Session mới", "Gửi", or "Dừng" buttons). Reserve space through well-named layout slots/regions and documented extension points, and show neutral empty states instead. Use the simplest composition that works (props/children/slots); do not build a plugin or registry system.
- The shell must not need restructuring when F2, F3, F5, F6, F7 are added. Verify this by walking through each row against your layout and noting any row that would force a change.
- Where the design shows a UI for a planned feature, follow its look. Where it does not, create it in the same visual language.

## Step 4: Scope of this task

### Build now

1. **App shell**: header, sidebar region, main region, routing between the workspace route and the Settings route (keep the router chosen in F0).
2. **Header**: brand text from a single constant (`APP_DISPLAY_NAME`, set to the text shown in the design; do not rename package, app id, window title, or build metadata); status pill driven by the existing credential status store; "Cài đặt" button navigating to Settings.
3. **Sidebar and chat panel frames** with empty states and the slots described in Step 3.
4. **Settings page**: restyled and restructured per the design, with sections in this order: API key management (functional, reusing F1), then the reserved place for generation settings (F2), then appearance (theme).
5. **Theme switching**: Light (default) and Navy Dark via design-system tokens, selectable as an accessible radio group in Settings.
6. **Typography**: UI and monospace typefaces per the design-system skill.
7. Tests and verification.

### Not built here (deferred to its own feature, NOT removed from the plan)

Session logic (F5), chat input/send, streaming, stop button, Thinking section, message rendering (F3, F6, F7), generation settings controls and connection check (F2), persistence (F4), error boundary, menus, shortcuts, packaging (F8).

### Design elements not in the plan (do NOT build; list each in the report for my decision)

Multiple providers (Anthropic/OpenAI/Gemini), multiple keys, "Đặt mặc định" / "Dự phòng"; file tree; code editor panel and tabs; bottom branch/file status bar; command approval card and "Luôn duyệt trước khi chạy lệnh Terminal"; code font size setting; UI language selector; first-run API key popup (to be a separate task, but make sure the shell's empty state and Settings do not prevent it).
If any of these seems valuable, say so in the report with a proposed feature slot; do not build it.

## Step 5: Reconciling design vs. plan and security (apply these; report each)

- **D1 Single provider and single model**: one API key card for NVIDIA. Fixed model `nvidia/nemotron-3-ultra-550b-a55b`; never a model selector. Reuse an existing model constant if present, otherwise define ID and display name in one shared constant.
- **D2 No derived key characters**: the design shows a key with visible prefix/suffix. DO NOT. F1 forbids exposing the key, any partial/masked value derived from it, or its length. Show a fixed generic mask identical for every key, plus "Cập nhật dd/mm/yyyy" from the non-sensitive `updatedAt` status field (`vi-VN` formatting). Report as a deliberate deviation.
- **D3 Status wording**: "stored" is not "valid" (validity cannot be checked until F2). Use states consistent with that: configured / not configured / secure storage unavailable. If "Đang hoạt động" would mislead, use neutral copy and report it.
- **D4 Header pill**: shows the fixed model's display name plus key status (for example "Nemotron 3 Ultra · Đã lưu khóa" or "Chưa kết nối khóa"). It is a status label, not a selector.
- **D5 Copy language**: UI copy in Vietnamese as in the design, centralized in one strings module (no i18n library). Where the design text is illegible, write concise Vietnamese yourself and list those strings for my review.
- **D6 Accent palette dots**: implement only if `design-system/SKILL.md` defines selectable accent palettes; otherwise omit and report.
- **D7 Appearance section layout**: with the font/language controls out, the theme card takes the available width gracefully; no empty cards.

## Step 6: Implementation requirements

### Shell and components

- Follow `architecture.md` and `component-development/SKILL.md` (including JSDoc). Reuse existing components; do not duplicate.
- Layout handles resizing: fixed sidebar width, flexible main region, long text truncates, rich content scrolls inside its own container. Set a minimum window size only if `architecture.md` allows it and without touching any security-related window setting; otherwise report it as a suggestion for F8.
- Semantic landmarks (header, aside/nav, main), visible focus, full keyboard operability, `aria-label` on icon-only buttons, adequate contrast in both themes, respect `prefers-reduced-motion`.

### Settings

- Reuse the F1 form (React Hook Form + Zod), IPC calls, and Zustand status store. Do not change validation, IPC contracts, preload surface, or storage behavior.
- Key input masked and never pre-filled; form resets after save; "Xóa Key" keeps its confirmation; feedback through sonner toasts and inline messages.
- No key, partial key, or key length anywhere in the DOM, store, logs, route state, or test snapshots.
- The "secure storage unavailable" state is clearly shown in the design's visual language.

### Theme

- Light (default) and Navy Dark via CSS variables/Tailwind tokens; no hardcoded hex values in components.
- Apply the saved theme before first paint if feasible within the existing architecture.
- Persistence: use whatever mechanism `architecture.md` and `security.md` define for UI preferences. If none exists, keep it in a Zustand store only, create NO new IPC channels or storage, and report "theme persistence" as an open question for F4/F8.

### Fonts

- Strict CSP desktop app: no CDN fonts. Follow the font strategy in `design-system/SKILL.md`. If bundling requires a new package or font files not in the repo, use system fallback stacks for now and list the packages under "requires approval". Do not add dependencies without my approval.

## Step 7: Constraints

- Follow the source-of-truth priority in `AGENT.md` section 6. If the design, the plan, the instruction files, and existing code conflict, explain the conflict and propose a safe resolution; do not silently choose one.
- Do not rewrite the architecture, change the tech stack, or move files across architectural boundaries without a stated reason.
- Do not weaken any Electron security setting and do not add preload/IPC surface.
- Do not add dependencies; if one is truly required, stop and ask with a justification.
- Do not claim the UI matches the design unless you compared it. If you can run the app and capture screenshots, compare in both themes and report differences; otherwise provide a manual visual checklist.
- Do not claim tests passed unless you ran them.
- If a requirement is unclear and it affects architecture or security, ask instead of assuming.

## Step 8: Documentation deliverable

Create `.agent/plans/ui-design-mapping.md` (or the plans location the repo uses) containing: the feature-to-UI map from Step 3 as implemented (component names, slot names, file paths), the design elements not in the plan with my pending decisions, and the D1-D7 decisions. Later feature tasks will use it as the UI reference.

## Step 9: Tests (per `testing.md`)

At minimum:

- Shell renders header, sidebar region, main region, and navigates between workspace and Settings (header button and "Quay lại Workspace").
- Header status pill for each credential status, never showing key-derived text.
- Settings key card states (not configured, configured with `updatedAt`, secure storage unavailable), add/replace flow via the F1 form, clear with confirmation, and an explicit assertion that no key material is rendered.
- Theme: default Light, switching updates the document theme attribute/class, radio group keyboard operability.
- Empty states: no key configured leads to Settings; key configured shows the neutral empty state; no dead action buttons are rendered.
- Existing F0/F1 tests still pass, unweakened.

## Step 10: Verification (run and report actual results)

1. `tsc --noEmit`
2. Lint
3. Full test suite
4. Build (if a build script exists)
5. Visual comparison with the design for the shell and Settings in both themes (screenshots if possible, otherwise a manual checklist for me)
6. Walkthrough of the Step 3 map confirming no later feature requires restructuring the shell
7. Self-review of the diff against `.agent/workflows/code-review.md`

## Step 11: Final report (format per `AGENT.md`)

1. Summary of what was implemented.
2. Files changed (NEW / MODIFY) with one-line purposes.
3. Feature-to-UI map as implemented, with the slot/component for each F-number and any row that might need shell changes later.
4. Design-to-implementation mapping: each design element marked implemented, adapted (with reason), or not built (with reason), including decisions D1-D7.
5. Design elements not in the plan, each with a proposed feature slot, awaiting my decision.
6. Design-system token gaps or hardcoded values, if any.
7. Checks performed with actual results; anything not run, with the reason.
8. Security confirmation: no key or key-derived value in the Renderer; no new IPC/preload surface; Electron settings untouched.
9. Known limitations and deviations from the design.
10. Open questions, at minimum: confirm D2, confirm the final product name, font packages needing approval, theme persistence mechanism, illegible Vietnamese strings needing review.
11. Manual verification steps for me.

## Stop condition

After the final report, STOP. Do not build sessions, chat, streaming, generation settings, the first-run popup, or any design element outside the plan. Wait for my review and approval.
