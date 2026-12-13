---
description: Checklist for reviewing code, also used for self-review before reporting a task as done
---

# Workflow: Code Review

Review in this order. Report findings grouped by severity: **Blocker**, **Should fix**, **Nit**. Quote the file and line, explain why, and suggest a fix.

## 1. Correctness and Scope

- [ ] Does what the task asked, nothing unrelated (no drive-by refactors)
- [ ] Edge cases: empty, error, cancelled, offline, corrupted data
- [ ] No claimed feature that is not implemented

## 2. Security (Blockers)

- [ ] `contextIsolation`, `nodeIntegration`, `sandbox` unchanged
- [ ] No Node/Electron API exposed to the Renderer; no generic `ipcRenderer` exposure
- [ ] IPC validates sender and payload (Zod); channel names are constants
- [ ] No API key in Renderer, logs, errors, JSON files or `localStorage`
- [ ] AI content sanitized; no `dangerouslySetInnerHTML` / `rehype-raw` on untrusted input
- [ ] Errors returned over IPC are structured and safe

## 3. Architecture

- [ ] Correct process and folder; dependency direction respected
- [ ] NVIDIA code only in `main/services/ai`
- [ ] Feature code stays in its feature; no cross-feature imports of internals
- [ ] No duplicate of an existing component/service/util
- [ ] No circular dependencies
- [ ] Streaming state separate from persisted data

## 4. TypeScript and Quality

- [ ] No `any`, no unsafe `as`; external data validated
- [ ] Explicit return types on important service functions
- [ ] Naming follows `rules/coding-conventions.md`
- [ ] No unused code, dead code or commented-out code
- [ ] No new dependency without justification

## 5. React and UI

- [ ] Logic in hooks/services, components presentational and small
- [ ] Effects clean up; correct dependency arrays; no needless state
- [ ] Zustand selectors used; no derived state stored
- [ ] shadcn/ui + Tailwind + `cn()` + `cva`; semantic tokens
- [ ] Accessible (labels, `aria-label` on icon buttons, keyboard)
- [ ] Loading / empty / error states present

## 6. Tests

- [ ] Tests added for new logic, IPC validation, failure paths
- [ ] Tests were actually **run**; results reported honestly
- [ ] `tsc --noEmit` and lint results reported

## 7. Review Output Template

```markdown
### Summary

<1-2 sentences>

### Blockers

- `path/file.ts:42` ...

### Should fix

- ...

### Nits

- ...

### Checks

- Tests: ran / not run (why)
- Type check: ...
- Lint: ...
```
