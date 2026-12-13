# Task: Implement F7 - Message Rendering (Safe Markdown, GFM, Math, Syntax-Highlighted Code, Streaming-Friendly)

## Role

You are a senior frontend/security-minded engineer on the "NVIDIA AI Agent" project (Electron, React.js, TypeScript). Your job is to IMPLEMENT feature F7 exactly as scoped below, following the project's rules and the approved plan. Do not implement anything outside F7.

All model output (answers AND reasoning) is UNTRUSTED input. The renderer must never let it execute code, load remote resources, navigate the app window, or reach privileged APIs.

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
    - `.agent/plans/plan.md` (F7 and F8 sections)
    - `.agent/plans/ui-design-mapping.md` (message region, assistant message component, Thinking section)
    - `.agent/plans/implement-f7.md` (the detailed F7 plan)
    - The F6 final report section "Contract for F7" (the exact `MessageContent` API and its call sites)
      If the detailed F7 plan does not exist, STOP and tell me. Do not improvise a plan.
4. If any other listed file does not exist, say so explicitly and continue with what is available. Do not invent its content.
5. Inspect the repository and verify the current state. Do not assume:
    - F0-F6 and the UI shell task are done and their tests pass.
    - `MessageContent` exists as a plain-text component, where it is used (assistant answer, reasoning, anything else), and its tests.
    - The Electron setup from F0: `contextIsolation`, `sandbox`, `nodeIntegration: false`, the CSP (read the exact policy: `script-src`, `style-src`, `font-src`, `img-src`, `connect-src`, `worker-src`), `setWindowOpenHandler` (must deny), `will-navigate`/`will-redirect` prevention, and permission handlers. If link/navigation hardening is missing, STOP and report it before doing link work; do not silently change F0 security settings.
    - Installed versions of: react-markdown, remark-gfm, remark-math, rehype-sanitize, rehype-katex, katex, shiki (and whether `katex` is a direct dependency). Read their documentation/changelogs for THOSE versions before relying on any option or behavior listed in this prompt; where this prompt says "verify", record the finding.
    - The build tool config (Vite/Webpack): how assets, fonts and dynamic imports are emitted and loaded in the packaged Electron app.
      If a prerequisite is missing in a way that blocks F7, STOP and report exactly what is missing. Do not rebuild earlier features inside F7.

## Step 2: Feature scope

### Goal

Assistant answers (and reasoning) render as rich, readable, SAFE content: Markdown with GitHub-flavored extensions, math, and syntax-highlighted code blocks with a copy button, with smooth rendering while text is streaming, in both themes, without weakening any Electron security setting.

### In scope

1. Replace the internals of `MessageContent` with a markdown rendering pipeline while keeping its public props backward compatible (additive changes only).
2. Safe pipeline: react-markdown + remark-gfm + remark-math + rehype-sanitize (mandatory) + rehype-katex, configured per Step 5.
3. Code blocks: language label, copy button, syntax highlighting with shiki, horizontal scroll, lazy loading, size limits.
4. Math: inline and display, safe KaTeX configuration, graceful failure display.
5. Links with a confirmation step and a narrow validated IPC to open them externally (decision D4).
6. Images are NOT loaded (decision D3).
7. Streaming-friendly rendering: block splitting, memoization, partial-markdown handling, throttled work (decision D7).
8. A reasoning variant of the renderer (decision D9).
9. A local error boundary around rendered content that falls back to plain text (so one bad message never crashes the chat).
10. Local, bundled KaTeX CSS and fonts (no CDN), compatible with the existing CSP.
11. Tests per `testing.md`, including a dedicated XSS/abuse corpus; update `.agent/plans/ui-design-mapping.md`.

### Out of scope (DO NOT do)

- Raw HTML rendering (`rehype-raw` or equivalents), embedded iframes, SVG/inline media, remote images, video/audio, Mermaid or other diagram renderers, interactive widgets.
- A per-message "copy whole message" button, regenerate/edit/feedback buttons, message search, export, print styles.
- Changes to stored data: messages remain raw markdown strings; no changes to F4 schemas, F3 events, F2/F6 contracts.
- Changing Electron security settings or loosening the CSP in any way. If the CSP blocks something you need, STOP and ask me.
- New dependencies beyond the approved stack (see Step 8). No `rehype-raw`, `dompurify`, `marked`, `@shikijs/rehype`, or similar without my approval.
- Unrelated refactors.

## Step 3: Behavior decisions (apply; list each in the final report)

- **D1 Pipeline and sanitization order**: model text -> remark parse (+GFM, +math) -> mdast to hast -> sanitize -> KaTeX (math nodes only) -> React elements. KaTeX and syntax-highlight output are generated by trusted libraries from ALREADY-sanitized structure; nothing model-controlled may reach the DOM except through the sanitized tree or as React-escaped text. Verify the correct placement against the installed `rehype-sanitize` and `rehype-katex` documentation (including which class names the math nodes carry) and write the allowed class list explicitly. If the verified docs require a different order, follow the docs and explain why it is equally safe.
- **D2 No raw HTML**: do not enable raw HTML. HTML-looking text typed by the model must appear as literal text. Verify the exact installed react-markdown behavior for HTML nodes and `skipHtml` and test it. Raw HTML must never be interpreted, even inside tables, lists, or links.
- **D3 Images**: markdown images are never loaded and never produce `<img>` elements (no `src`, no data URIs). Render a non-interactive placeholder showing the alt text (sanitized plain text) and, if present, the URL as inert plain text with an "image not loaded" label (Vietnamese). Rationale: remote loading leaks the user's IP/usage and the CSP forbids it.
- **D4 Links**: allowed schemes `http`, `https`, `mailto` ONLY (case-insensitive, after trimming and removing ASCII control/whitespace characters; reject `javascript:`, `data:`, `vbscript:`, `file:`, `blob:`, `tel:`, relative URLs and anything that fails `new URL()`). Links render as buttons-styled-as-links (no navigation by default: the click handler always `preventDefault`s). Clicking opens a confirmation dialog (design-system) that shows the link text, the FULL normalized URL, and the punycode/hostname clearly (to expose homograph/IDN tricks), with bidi override/isolate and zero-width characters stripped or escaped for display, and buttons "Mở trong trình duyệt", "Sao chép liên kết", "Hủy". Opening goes through ONE new narrow IPC method (`external:open`, name per conventions): Main re-validates with Zod and `new URL()`, enforces the same scheme allowlist, a max length, rejects URLs with embedded credentials (`user:pass@`), uses Electron's `shell.openExternal` only after validation, and returns a normalized result; no other capability is added. Also verify (do not change) that `setWindowOpenHandler` denies and that in-window navigation is blocked, so even a bypassed click cannot navigate the app window. Add this to the preload as exactly one new method. If you judge the IPC too risky for the project, STOP and propose "copy-only" links instead.
- **D5 Syntax highlighting**: use shiki WITHOUT `innerHTML`: obtain tokens (for example `codeToTokens`/the equivalent in the installed version) and render them as React elements so all text is escaped by React. Use the JavaScript regex engine if the installed shiki version offers it, so the CSP does not need `wasm-unsafe-eval`; if the default WASM engine would require loosening the CSP, do NOT loosen it: use the JS engine or fall back to unhighlighted code, and report. Load shiki, languages and themes lazily (dynamic import, one cached highlighter), with only a bounded, curated language set (constants: for example javascript, typescript, tsx, jsx, json, yaml, html, css, bash/shell, python, sql, markdown, diff, c, cpp, csharp, go, rust, java, kotlin, php, ruby, powershell, dockerfile) and a normalized alias map. Unknown or failing languages render as plain monospace. Support light and dark themes without re-highlighting on theme switch (for example dual themes emitted as CSS variables, if the installed version supports it); pick themes consistent with `design-system/SKILL.md` tokens, or report the choice. Verify under the real CSP that no violations occur (including `style` handling).
- **D6 Math**: `$...$` and `$$...$$` enabled via remark-math; ALSO convert `\( ... \)` and `\[ ... \]` delimiters ONLY outside code fences and inline code, using a small, well-tested pure preprocessing function (if you cannot make it robust, skip it and report). KaTeX options: `trust: false` (so `\href`, `\url`, `\includegraphics`, `\htmlClass`, `\htmlStyle`, `\htmlId`, `\htmlData` stay disabled), `throwOnError: false`, bounded `maxSize` and `maxExpand` (macro-expansion/DoS protection), a per-message cap on the number of math nodes and on the length of each expression (above the caps, show the source as code-styled text), `output: 'htmlAndMathml'` for accessibility (verify option names for the installed version). A math error must not break the message: show the original source in a muted, code-like style with a short Vietnamese note. Currency ambiguity ("giá 100$ và 200$") is a known weakness of `$` delimiters: add test cases, document the observed behavior, and do not add heuristics beyond what the installed remark-math offers unless tests show real breakage.
- **D7 Streaming strategy**: render a streaming message as a list of top-level BLOCKS. Implement a pure, tested `splitMarkdownBlocks(text)` that splits on blank lines at the top level while correctly tracking fenced code blocks (``` and ~~~, with length rules and info strings), `$$` display-math blocks, and indented code, so that blank lines inside them never split a block. Completed blocks (all but the last) are memoized by their text (`React.memo` with stable keys by index) and are NOT re-parsed while later text streams in; only the last block re-renders. Handle incomplete constructs gracefully while streaming: an unclosed code fence renders as an (open) code block until the end; an unclosed `$$` or `$` renders as text until closed (no error flashes); a half-typed table, link, or emphasis renders as text without throwing. Do NOT syntax-highlight a code block until it is closed (or, if you highlight open blocks, throttle it and show it only after the highlighter is ready); never highlight on every delta. Work happens inside F6's throttled updates; add no extra timers beyond what you need and clean them up. If block-splitting reveals a case where it changes the rendered result versus parsing the whole text at once (for example reference-style links defined later, footnotes), document it and provide a final "full re-render of the whole message once on completion" pass that corrects any difference; test that final output equals the full-parse output.
- **D8 Limits and fallbacks** (constants module, with comments): maximum characters rendered with the full pipeline per message (above it, render plain text with a Vietnamese note and a way to expand if cheap and safe), maximum number of blocks, maximum code block length for highlighting (above: plain monospace), maximum line length for highlighting, maximum table size, maximum nesting depth, maximum math nodes. Limits must never truncate stored data, only the rendering.
- **D9 Reasoning variant**: `MessageContent` accepts a `variant` (default `answer`; `reasoning` for the Thinking section). The reasoning variant uses the SAME safe pipeline, smaller muted typography, no syntax highlighting (plain monospace code), no code-block header chrome beyond the copy button, and lower limits. Keep the F6 Thinking section behavior intact.
- **D10 Typography and structure**: use design-system tokens only (no hardcoded colors). Demote headings so the message never creates a competing document outline: render markdown `h1`-`h6` as `h3`-`h6` elements (with visual sizes appropriate to the chat) while preserving a sensible hierarchy. Paragraph, list, blockquote, hr, strong/em/del, inline code styles; nested lists; ordered list start numbers; task-list checkboxes rendered disabled and non-interactive; tables in an `overflow-x: auto` container with proper `th scope`, zebra/border per tokens, and a keyboard-focusable scroll container; long unbroken strings wrap or scroll inside the block; RTL/mixed-script text must not break the layout.
- **D11 Copy button**: copies the RAW code text (not highlighted markup, no line numbers). Prefer `navigator.clipboard.writeText` and verify it works under the app's Electron configuration; fall back to a hidden-textarea `execCommand('copy')` only if needed. Do NOT add a clipboard IPC. Feedback "Đã sao chép" appears for about 2 seconds with `aria-live="polite"` (and an error state if copy fails), resets correctly on unmount (clear timers), and works with keyboard. The button has an accessible name including the language.
- **D12 Footnotes and ids**: footnote and heading ids from the sanitizer are prefixed with a per-message-instance prefix so ids never collide across messages (verify the installed `rehype-sanitize` clobber behavior); a footnote id like `__proto__` or `constructor` must not cause errors.
- **D13 GFM features**: enable strikethrough, tables, task lists, autolink literals (`www.` and bare URLs and emails; their hrefs follow D4), and footnotes. Autolinks pass through the same link handler and validation.
- **D14 Error isolation**: wrap each message's rendered content in an error boundary that falls back to plain text (and logs only an error code/kind, never message text). A highlighter or KaTeX failure degrades locally (plain code, source text) without affecting other blocks.

## Step 4: Contracts (adapt names to repository conventions)

```ts
// MessageContent keeps its F6 props; additive only.
type MessageContentProps = {
    text: string // raw markdown string, as stored
    variant?: 'answer' | 'reasoning' // default 'answer'
    isStreaming?: boolean // enables partial-markdown handling and defers highlighting of the open block
    messageId?: string // used to namespace ids (D12)
}

// The one new IPC (Renderer -> Main), Zod-validated, sender-validated per security.md:
type ExternalOpenRequest = { url: string } // <= max length constant
type ExternalOpenResponse = Result<{ opened: boolean }> // stable errors: INVALID_URL, URL_SCHEME_NOT_ALLOWED, EXTERNAL_OPEN_FAILED
```

Hard rules:

- The Renderer never gains the ability to open arbitrary URLs without Main-side validation, to read files, or to execute anything. Preload gains exactly ONE new method (`external.open`), nothing else.
- No logs, errors or events contain message text, reasoning, code, URLs from messages, or file paths. Logs may contain kinds, counts and durations only.
- New error codes and all Vietnamese UI strings go through the shared codes and strings module; list strings you wrote for my review.

## Step 5: Implementation requirements

### Sanitize schema (explicit and tested)

- Start from the library's default schema and TIGHTEN it. Allowed tags: only those needed for the supported markdown (p, br, strong, em, del, code, pre, blockquote, ul, ol, li, hr, table/thead/tbody/tr/th/td, a (rendered via the custom component), headings, sup/sub as needed for footnotes, input for task lists (disabled checkbox only), and the minimal math marker elements/classes required by D1). Strip everything else.
- Allowed attributes: explicit per-tag allowlist. NO `style`, NO `id` except namespaced footnote/heading ids, NO `on*`, NO `data-*` from model content, NO `srcset`/`src` (no images), `href` only through the validated link component. `className` restricted to `language-*` (validated against a safe pattern) and the math marker classes.
- `clobber`/`clobberPrefix` set per D12. Unknown nodes are removed (their text content is kept only when safe).
- Write the schema in one module with comments explaining each allowance, and unit-test it against the abuse corpus (Step 7).

### Components

- `MessageContent` (public), `MarkdownRenderer` (pipeline), `CodeBlock` (header: language label, copy button; `pre` is keyboard-focusable for scrolling, `tabIndex=0`, with `aria-label` like "Mã nguồn <language>"), `InlineCode`, `MarkdownLink` + `LinkConfirmDialog`, `ImagePlaceholder`, `MathFallback`, `MarkdownTable`, and the error boundary. Follow `component-development/SKILL.md` (JSDoc on all) and design-system tokens; reuse existing components (dialog, button, tooltip). Keep files small and focused.
- Syntax highlighter module: singleton lazy loader, language registry/alias map, size guards, token-to-React renderer; no `dangerouslySetInnerHTML` anywhere in F7. Add a lint/test guard that fails if `dangerouslySetInnerHTML` appears in the rendering modules.
- KaTeX CSS and fonts: import from the installed package so the bundler emits local files. Verify in the BUILT and PACKAGED-LIKE app (not just the dev server) that fonts load under the CSP (`font-src`) and that nothing is inlined as a `data:` URI that the CSP would block; adjust the bundler asset settings if needed, WITHOUT changing the CSP. Only include the font formats needed (for example woff2) if the bundler config allows it, to limit size.
- Message list integration: F6's auto-scroll must keep working as content height changes asynchronously (lazy highlighting, KaTeX layout, font loading). Verify the "stick to bottom" behavior with late layout shifts; reserve reasonable placeholder height for code blocks while the highlighter loads to reduce jumps.

### Main process change (only this)

- The `external:open` handler and its preload method, in the locations defined by `architecture.md`, following the validation rules in D4. Nothing else in Main changes.

### Performance

- Render cost per streamed delta must be proportional to the LAST block only. Provide a test/benchmark harness (render counters or React Profiler) proving that completed blocks do not re-render while the last block grows, on a message of at least 30k characters with many blocks and several code blocks.
- Highlighting happens off the critical path (idle callback or microtask after first plain render), never on every delta, with a cache keyed by (language, code) for completed blocks.
- Memoize heavy per-block work; avoid recreating plugin arrays/option objects per render (module-level constants).

## Step 6: Security checklist (verify each item before reporting)

- [ ] `rehype-raw` (or any raw-HTML path) is absent; HTML in model text appears as literal text.
- [ ] `rehype-sanitize` is applied with an explicit, tightened schema; the order relative to KaTeX follows the verified docs (D1).
- [ ] No `dangerouslySetInnerHTML` (or `innerHTML`, `insertAdjacentHTML`, `document.write`) in any rendering code; a test/lint guard enforces it.
- [ ] No `<img>`, `<iframe>`, `<script>`, `<style>`, `<svg>`, `<object>`, `<embed>`, `<form>`, `<link>`, `<meta>`, `<base>` elements can be produced from model text.
- [ ] No attribute outside the allowlist can be produced; no `style` attribute from model text; no `on*` handlers.
- [ ] Links: only `http/https/mailto` after normalization; every click is intercepted; confirmation dialog shows the full normalized URL and hostname with bidi/zero-width characters neutralized; `external:open` re-validates in Main; credentials-in-URL rejected; in-window navigation and `window.open` remain blocked (verified, not modified).
- [ ] KaTeX `trust: false`; size/expansion limits set; per-message math caps enforced; macro-bomb input does not freeze the UI (test with a time budget).
- [ ] Syntax highlighting renders tokens as React text nodes; the info string/language token is validated against a safe pattern and never used as raw attribute/HTML.
- [ ] The CSP is unchanged; no new CSP violations appear in the console during manual testing (including WASM, workers, inline style, fonts); no remote requests are made by the renderer.
- [ ] Preload surface grew by exactly one method (`external.open`); the IPC is Zod-validated and sender-validated.
- [ ] Logs contain no message text, URLs, code, or reasoning.
- [ ] Electron hardening, TLS settings, and credential handling are untouched.

## Step 7: Tests (per `testing.md`)

Use jsdom/testing-library for components and pure unit tests for splitters/preprocessors. Use fake timers for copy feedback and streaming.

- **Abuse/XSS corpus** (render each as an assistant answer AND as reasoning, then scan the resulting DOM with a helper that asserts: only allowlisted tags, only allowlisted attributes, no `on*`, no `style` from model text, no `src`/`srcset`, no `javascript:`/`data:`/`vbscript:` hrefs): `<script>`, `<img src=x onerror=...>`, `<svg onload=...>`, `<iframe>`, `<a href="javascript:...">`, markdown links with mixed-case/encoded/whitespace-or-control-character-obfuscated schemes, `data:text/html`, `file:`, `//evil.com`, `<form>`, `<style>`, `<base>`, `<meta http-equiv=refresh>`, nested HTML in tables/lists/blockquotes, markdown images with `javascript:`/`data:`/remote URLs (must render as the inert placeholder), autolink literals, reference-style links, link titles with quotes, code-fence info strings like `js"><script>`, footnote labels `__proto__`/`constructor`/`prototype`, heading text producing duplicate/clobbering ids (`name`, `id`, `location`, `document`), bidi override characters in link text and URLs, and zero-width characters in schemes.
- **KaTeX abuse**: `\href{javascript:...}{x}`, `\url{...}`, `\includegraphics{...}`, `\htmlClass`, `\htmlStyle`, `\htmlId`, `\htmlData` (all must NOT produce active output), deeply nested fractions/roots, huge exponents, macro-expansion loops (`\def\a{\a\a}\a`), extremely long expressions (hit caps and fall back to source), invalid syntax (graceful fallback, no throw), many small expressions (per-message cap), and a timing assertion that none of these blocks the test beyond a defined budget.
- **Markdown conformance** (snapshot-free structural assertions): headings demoted to h3-h6, emphasis, strong, strikethrough, nested lists and ordered-list start numbers, task lists (disabled), blockquotes, hr, tables (alignment, inline formatting inside cells, wide tables scroll container), autolinks, footnotes (ids namespaced per message; two messages with the same footnote label do not collide), hard line breaks, escaped characters, Vietnamese diacritics (precomposed and combining), CJK, emoji (ZWJ sequences), RTL text, very long unbroken strings.
- **Currency/dollar cases**: "giá 100$ và 200$", "$5", "US$ 20", prices in lists, a sentence with two separate dollar amounts, valid inline math next to currency; record actual behavior and assert it, documenting known weaknesses. `\( \)` and `\[ \]` conversion works outside code and is untouched inside fences and inline code.
- **`splitMarkdownBlocks`**: blank lines inside fences/`$$` blocks/indented code do not split; ``` and ~~~ with varying lengths; fence inside a list item; unclosed fence at end; unclosed `$$`; trailing partial block; Windows line endings; empty input; property-style test: for a corpus of realistic answers, rendering by blocks and rendering the full text at once give the SAME final DOM (after the completion pass), and every prefix of the corpus renders without throwing.
- **Streaming behavior**: feed a long answer token-by-token (and in random-size slices) and assert: never throws; completed blocks do not re-render (render counters); unclosed fence/math/table/link states look sane; open code blocks are not highlighted until closed (or are throttled); final DOM equals the full-parse DOM.
- **Code blocks**: language normalization and aliases; unknown language -> plain; oversized code/line -> plain; highlighter load failure -> plain with no console error spam and the rest of the message intact; copy button copies the exact raw text (including trailing newlines handling per your documented rule, tabs, Unicode) and not markup; copy success/error feedback and timer cleanup; keyboard operability; theme switch does not re-highlight (assert highlighter call counts) and uses both themes' variables.
- **Links**: click always intercepted and never navigates; dialog content (full URL, hostname/punycode, bidi neutralized); open/copy/cancel flows; `external:open` handler: valid http/https/mailto, invalid schemes, malformed URLs, over-length, credentials in URL, extra keys, sender validation, error mapping, and that `shell.openExternal` is called only after validation (mock it).
- **IPC/preload**: exactly one new preload method; no other surface change.
- **Limits and fallbacks**: oversized message uses the plain fallback with the note; limits never alter stored text; error boundary falls back to plain text and does not leak text into logs.
- **Integration with F6**: auto-scroll remains pinned during streaming with late layout shifts (simulated height changes), Thinking section renders the reasoning variant, error/interrupted states unchanged, F6 tests still pass.
- **Guards**: a test or lint rule asserts no `dangerouslySetInnerHTML`/`innerHTML` use in the F7 modules and that `rehype-raw` is not in the dependency tree of the renderer.
- Existing F0-F6 and shell tests still pass, unweakened.
  Run the tests. Do not claim tests passed unless you ran them.

## Step 8: Process and constraints

- Work in this order: verify installed library versions and CSP/navigation hardening (Step 1) -> constants and shared codes/strings -> sanitize schema with the abuse corpus tests -> `splitMarkdownBlocks` and the delimiter preprocessor with tests -> markdown pipeline with tests -> code block and highlighter with tests -> math handling with tests -> link component, dialog, and `external:open` IPC with tests -> images placeholder -> streaming/memoization and performance harness -> reasoning variant, error boundary, F6 integration -> UI mapping doc update -> full verification. Verify each step before moving on.
- Follow dependency direction and directory rules from `architecture.md`. Do not move files across architectural boundaries without a stated reason.
- Dependencies: only the approved stack from `AGENT.md` (react-markdown, remark-gfm, rehype-sanitize, shiki, remark-math, rehype-katex). If any is missing from `package.json`, add it with an exact pinned version and report it; if `katex` is needed as a direct dependency, report it. STOP and ask me before adding anything else (for example `rehype-raw`, a sanitizer library, a markdown lexer, a virtualization library, or `unified` plugins not already installed).
- Do not rewrite the architecture, change the tech stack, loosen the CSP, change F2-F6 contracts, or make unrelated changes.
- Follow the source-of-truth priority in `AGENT.md` section 6. If instructions, the plan, library documentation and existing code conflict, explain the conflict and propose a safe resolution; do not silently choose one.
- If a requirement is unclear and it affects architecture or security, ask instead of assuming.
- Do not claim safety or visual fidelity you did not test. If you cannot run the packaged app, list the packaged-build checks (fonts under CSP, dynamic imports, clipboard) as manual steps.

## Step 9: Verification (run and report actual results)

1. `tsc --noEmit`
2. Lint (including the `dangerouslySetInnerHTML` guard)
3. Full test suite
4. Build; then report the bundle impact (size of the main chunk and lazy chunks for shiki/languages/KaTeX) and confirm lazy chunks load in the built app under the real CSP
5. Open the app (dev and built) and check the DevTools console during manual scenarios: report any CSP violations (there must be none) and any remote network requests (there must be none)
6. Performance report: streaming a 30k+ character answer with several code blocks and math; commits per frame; confirm completed blocks do not re-render; report the practical limits and the 300+ message conversation behavior
7. Leak check: timers (copy feedback, throttling), observers and event listeners after mount/unmount and after switching sessions during a stream
8. Manual verification steps for me: ask the model for a long answer with headings, lists, tables, code in several languages, math, links and an image; check both themes against the design; switch theme mid-conversation (no re-highlight flash); copy code blocks; click links (confirmation, open, copy, cancel); paste the abuse corpus into a user message and have a test assistant answer (or seed stored messages) to confirm nothing executes; check Vietnamese text and an IME; keyboard-only and screen reader pass (code block focus, table scroll, math MathML, link dialog); packaged build checks (fonts, lazy chunks, clipboard). Note that NVIDIA does not list Vietnamese among the model's officially supported languages, so judge Vietnamese answer quality yourself.
9. Self-review the diff against `.agent/workflows/code-review.md`

## Step 10: Final report (format per `AGENT.md`)

1. **Summary** of what was implemented.
2. **Files changed** (NEW / MODIFY) with one-line purposes.
3. **Decisions D1-D14**: what you implemented for each, any deviation with the reason, and the final sanitize schema (allowed tags, attributes, classes).
4. **Library verification table**: each "verify" item, the installed version, the finding, and the doc source.
5. **Checks performed** with actual results; anything not run, with the reason (including packaged-build checks).
6. **Security checklist** results (Step 6), item by item, plus the abuse-corpus results summary.
7. **Performance and size**: bundle impact, lazy loading behavior, render-count evidence, observed limits.
8. **Design-to-implementation mapping**: code block, table, quote and Thinking styling vs the design; token gaps; Vietnamese strings you wrote that need my review.
9. **Contract for F8**: the error-boundary relationship (local boundary here vs a global one), global shortcuts touching the message area, print/PDF considerations, packaging notes (fonts, lazy chunks, `external:open`), removal candidates (unused `stream:*` preload surface from F3), and window minimum size.
10. **Known limitations** and deviations from the plan (for example `$` currency ambiguity, no images, no diagrams, partial-markdown edge cases, highlighter language coverage).
11. **Open questions**, at minimum: whether links should open at all (vs copy-only), whether images should ever be allowed (with a user opt-in), whether Mermaid/diagrams are wanted later, whether a "copy whole message" button is wanted, and any UNVERIFIED library behavior.
12. **Manual verification steps** for me.

## Stop condition

After the final report, STOP. Do not start F8 or any other feature. Wait for my review and approval.
