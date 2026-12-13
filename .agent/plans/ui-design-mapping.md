# UI Design Mapping — Feature Map as Implemented

> **Status:** This file was referenced by the UI-shell and F5 plans but did not exist before F5.
> It is created here with the authoritative F5 mapping. Rows for earlier/later features will be
> added by their own feature tasks; do not treat any missing row as a removed feature.

Source of truth for _what_ exists: `AGENT.md`, `.agent/rules/*`, `.agent/plans/plan.md`.
Source of truth for _how it looks_: `.agent/skills/design-system/SKILL.md`.
This file records which component/slot implements each planned UI element.

## Shell (built before F5)

| Region                                                      | Component                             | File                                                     |
| ----------------------------------------------------------- | ------------------------------------- | -------------------------------------------------------- |
| Global header (brand, status pill, Settings/back)           | `AppHeader`, `HeaderStatusPill`       | `src/renderer/src/components/layout/AppHeader.tsx`       |
| App shell + reserved recovery notice slot                   | `AppLayout` (`#recovery-notice-slot`) | `src/renderer/src/components/layout/AppLayout.tsx`       |
| Workspace columns (sidebar + main)                          | `WorkspaceLayout`                     | `src/renderer/src/components/layout/WorkspaceLayout.tsx` |
| Chat panel frame (title bar, message region, composer slot) | `ChatPanelFrame`                      | `src/renderer/src/components/layout/ChatPanelFrame.tsx`  |

## F5 — Session management (implemented)

Sidebar frame: `src/renderer/src/components/layout/SessionSidebar.tsx` (`<aside>`, header, scroll region).

| UI element                                              | Implementation                                                                        | Notes                                                                          |
| ------------------------------------------------------- | ------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| "Sessions Chat" header title                            | `SessionSidebar` → `Title`                                                            | `SIDEBAR_MESSAGES.title`                                                       |
| "Session mới" button                                    | `features/sessions/components/NewSessionButton.tsx`                                   | D3 reuse-if-empty; disabled + tooltip on read-only / write-failing (D9)        |
| Session list                                            | `features/sessions/components/SessionList.tsx`                                        | `<ul aria-label="Danh sách session">`, one shared 60 s relative-time tick      |
| Session row (title, relative time, active highlight)    | `features/sessions/components/SessionListItem.tsx`                                    | `aria-current="true"` on active; `title` = full title + absolute updated time  |
| Row actions menu                                        | `features/sessions/components/SessionActionsDialog.tsx`                               | Dialog-based menu (no dropdown primitive installed; no new dependency allowed) |
| Inline rename                                           | `features/sessions/components/SessionRenameInput.tsx`                                 | Enter saves, Escape cancels, blur **cancels**, IME-safe; inline error          |
| Delete confirmation                                     | `features/sessions/components/DeleteSessionDialog.tsx`                                | `AlertDialog`, destructive confirm, title rendered as plain text               |
| Loading / empty / error / retry states                  | `features/sessions/components/SessionListStatus.tsx`                                  | Static skeleton (no looping animation)                                         |
| Read-only / write-failing notice                        | `SessionList` → `Notice` + F4 `RecoveryNoticeBanner`                                  | Global message stays with F4; row actions and New Session disabled             |
| Main region: active session title + neutral empty state | `ChatPanelFrame` uses `useActiveSession()`                                            | No composer/messages (F6)                                                      |
| Composer focus extension point                          | `#chat-composer-slot` on `ChatPanelFrame`; `features/sessions/utils/focusComposer.ts` | F6 adds `[data-composer-input]`; F5 is a safe no-op                            |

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

## F6 extension points (unchanged by F5)

1. `useActiveSessionId()` / `useActiveSession()` from `features/sessions` for the open session.
2. `sessions.get({ id })` (preload) / `sessionClient.get` (Renderer) to load messages — add the
   message-loading hook inside F6.
3. `#chat-composer-slot` + `[data-composer-input]` for composer focus.
4. `maybeAutoTitle(sessionId, firstUserMessageText)` in Main session service: call **before**
   appending the first user message (session must still have 0 messages).
5. REQUIRED F6: bind `requestId` ↔ `sessionId`, abort a session's stream before delete, define
   switch-while-streaming policy, and persist streamed messages from Main.
