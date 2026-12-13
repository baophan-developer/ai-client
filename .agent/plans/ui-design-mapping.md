# UI Design Mapping — Feature Map as Implemented

> **Status:** This file was referenced by the UI-shell and F5 plans but did not exist before F5.
> It is created here with the authoritative F5 mapping. Rows for earlier/later features will be
> added by their own feature tasks; do not treat any missing row as a removed feature.

Source of truth for _what_ exists: `AGENT.md`, `.agent/rules/*`, `.agent/plans/plan.md`.
Source of truth for _how it looks_: `.agent/skills/design-system/SKILL.md`.
This file records which component/slot implements each planned UI element.

## Shell (built before F5)

| Region                                            | Component                             | File                                                      |
| ------------------------------------------------- | ------------------------------------- | --------------------------------------------------------- |
| Global header (brand, status pill, Settings/back) | `AppHeader`, `HeaderStatusPill`       | `src/renderer/src/components/layout/AppHeader.tsx`        |
| App shell + reserved recovery notice slot         | `AppLayout` (`#recovery-notice-slot`) | `src/renderer/src/components/layout/AppLayout.tsx`        |
| Workspace columns (sidebar + main)                | `WorkspaceLayout`                     | `src/renderer/src/components/layout/WorkspaceLayout.tsx`  |
| Chat panel (title bar, message list, composer)    | `ChatPanel` (F6)                      | `src/renderer/src/features/chat/components/ChatPanel.tsx` |

## F5 — Session management (implemented)

Sidebar frame: `src/renderer/src/components/layout/SessionSidebar.tsx` (`<aside>`, header, scroll region).

| UI element                                              | Implementation                                                                      | Notes                                                                          |
| ------------------------------------------------------- | ----------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| "Sessions Chat" header title                            | `SessionSidebar` → `Title`                                                          | `SIDEBAR_MESSAGES.title`                                                       |
| "Session mới" button                                    | `features/sessions/components/NewSessionButton.tsx`                                 | D3 reuse-if-empty; disabled + tooltip on read-only / write-failing (D9)        |
| Session list                                            | `features/sessions/components/SessionList.tsx`                                      | `<ul aria-label="Danh sách session">`, one shared 60 s relative-time tick      |
| Session row (title, relative time, active highlight)    | `features/sessions/components/SessionListItem.tsx`                                  | `aria-current="true"` on active; `title` = full title + absolute updated time  |
| Row actions menu                                        | `features/sessions/components/SessionActionsDialog.tsx`                             | Dialog-based menu (no dropdown primitive installed; no new dependency allowed) |
| Inline rename                                           | `features/sessions/components/SessionRenameInput.tsx`                               | Enter saves, Escape cancels, blur **cancels**, IME-safe; inline error          |
| Delete confirmation                                     | `features/sessions/components/DeleteSessionDialog.tsx`                              | `AlertDialog`, destructive confirm, title rendered as plain text               |
| Loading / empty / error / retry states                  | `features/sessions/components/SessionListStatus.tsx`                                | Static skeleton (no looping animation)                                         |
| Read-only / write-failing notice                        | `SessionList` → `Notice` + F4 `RecoveryNoticeBanner`                                | Global message stays with F4; row actions and New Session disabled             |
| Main region: active session title + neutral empty state | F6 `ChatPanel` uses `useActiveSession()`                                            | F6 owns title bar, message list and composer                                   |
| Composer focus extension point                          | `#chat-composer-slot` on `ChatComposer`; `features/sessions/utils/focusComposer.ts` | F6 provides `[data-composer-input]`; focus request is now effective            |

### Keyboard contract (only while a session row has focus)

| Key                     | Action                                   |
| ----------------------- | ---------------------------------------- |
| `Enter` / `Space`       | Select session (native button behaviour) |
| `ArrowDown` / `ArrowUp` | Move focus to next/previous row          |
| `F2`                    | Start inline rename                      |
| `Delete`                | Open delete confirmation                 |
| `Escape` (in rename)    | Cancel rename                            |

### Deliberately not built in F5

| Design/plan element                                                                                    | Reason                                                            | Proposal                                                                                                                                                                                                                                                                                |
| ------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Message preview line in each row                                                                       | F4 index has no preview field; F5 must not change F4 schema       | Add `preview?: string` + `previewUpdatedAt` to `sessions/index.json` **v2** with a migration: on `appendMessage` (F6) update preview from the last message (truncate ~80 graphemes, plain text). Renderer shows one muted line under the title. Requires F4 schema bump + F5/F6 wiring. |
| Search/filter, pinning, folders/tags, date groups, drag/drop, export/import, multi-select, undo delete | Explicitly out of F5 scope                                        | Candidate later features.                                                                                                                                                                                                                                                               |
| Session preview/loading messages in sidebar                                                            | F6 owns message loading (`sessions:get`); sidebar must stay cheap | F6 hook loads active session messages; sidebar never calls `sessions:get`.                                                                                                                                                                                                              |

### F5 decisions visible in the UI

- **D1** ordering: newest `updatedAt` first; renaming bumps `updatedAt` (F4 rule) so the row moves to top.
- **D2** first run: exactly one session is created and opened automatically.
- **D3**: "Session mới" reuses the open session when it has no messages.
- **D4**: rows whose title equals `Cuộc trò chuyện mới` render muted.
- **D6**: deleting the active session opens the next row below (above if last; a new session if none).
- **D10**: relative labels in `vi-VN`, refreshed by one interval per list; absolute time in tooltip.
- **D11**: selection lives in Zustand only, not in the route.

## F6 — Chat UI (implemented)

Feature root: `src/renderer/src/features/chat/`. Main orchestration: `src/main/services/chat/`.

| UI element / slot                                | Implementation                                                           | Notes                                                                                                                   |
| ------------------------------------------------ | ------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------- |
| Chat panel + title bar + status pill             | `features/chat/components/ChatPanel.tsx`                                 | Session title from F5 store; live status while streaming                                                                |
| Loading / empty / no-key / secure / error states | `features/chat/components/ChatPanelState.tsx`                            | CTA to `/settings`; retry for load errors                                                                               |
| Message list (scroll, auto-pin, jump-to-latest)  | `features/chat/components/MessageList.tsx`                               | `role="log"`, `aria-busy`, hidden start/done announcements                                                              |
| User / assistant row, error, interrupted, notes  | `features/chat/components/ChatMessage.tsx`                               | Memoized; timestamps `vi-VN` with absolute tooltip                                                                      |
| Answer + thinking                                | `MessageContent.tsx` (`MarkdownContent.tsx`), `ThinkingSection.tsx`      | AI answers render sanitized GFM Markdown; user text and reasoning stay plain text                                       |
| Composer                                         | `ChatComposer.tsx` + `hooks/useComposer.ts`                              | Enter/Shift+Enter, IME-safe, 8-row grow, Send↔Stop, per-session draft                                                   |
| Composer focus slot                              | `#chat-composer-slot` + `[data-composer-input]`                          | F5 `focusComposer()` now focuses the real textarea                                                                      |
| Sidebar generating indicator                     | `SessionListItem` + `shared/stores/sessionActivity.store.ts`             | Dot + screen-reader text from chat activity; no cross-feature import                                                    |
| Chat store + subscription                        | `features/chat/store/chat.store.ts`, `services/chat.subscription.ts`     | Per-session cache (5), live buffers, seq filtering, 16 ms coalescing; subscription held by `AppLayout` for app lifetime |
| Main orchestrator + IPC + preload                | `main/services/chat/*`, `main/ipc/chat.ipc.ts`, `preload/chat.bridge.ts` | Five new methods: submit/abort/retry/getActive/onEvent                                                                  |
| Delete hook                                      | `main/services/storage/session-deletion.hooks.ts`                        | F5 delete runs abort + persists `interrupted` before removing                                                           |

### F6 decisions visible in the UI

- **D8**: only user + complete assistant content is sent; truncated history shows a dismissible note.
- **D9**: retry reuses the same assistant id/position; only the last `error`/`interrupted` answer.
- **D10**: first-message auto-title runs **before** persisting the user message (F5 requires 0
  messages); failures never block sending. This is the documented deviation from the step order in
  `implement-f6.md`.
- **D12/D13**: empty answers show a dismissible hint; composer never silently truncates text.
- **D14**: draft and scroll position live per session; switching does not lose prepared text.
- **D6**: events for non-visible sessions still update live buffers; switching back shows the same
  stream without a reload gap.

### F7 contract

`MessageContent` now renders sanitized GFM Markdown for assistant answers (`markdown` prop) and plain
text otherwise. Future work may extend it with math/syntax highlighting while keeping `ChatMessage`,
the Thinking section, notes, and composer unchanged. Assistant/user content stays untrusted; no raw
HTML, remote images, or unsafe links are rendered.
