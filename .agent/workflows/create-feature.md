---
description: Step by step workflow to implement a new feature end to end across Main, Preload and Renderer
---

# Workflow: Create a Feature

Read first: `rules/architecture.md`, `rules/security.md`, `rules/coding-conventions.md`. Add `skills/ai-integration/SKILL.md` if the feature touches AI or IPC.

## 1. Understand and Analyze

- Restate the requirement. Ask if anything affecting architecture or security is unclear.
- Decide which process owns each operation (Main / Preload / Renderer).
- Search the codebase for existing code to reuse.
- Identify new dependencies (avoid), data persisted, and security risks.

## 2. Plan (short)

List: files to create/modify, new IPC channels, schemas, stores, tests. Get confirmation for anything architectural.

## 3. Implement in this order (inside → out)

1. **Schemas and types** (Zod, inferred types, schema version if persisted).
2. **Main service** (`main/services/...`): privileged logic, typed errors.
3. **IPC handler** (`main/ipc/<domain>.ipc.ts`): validate sender and payload, return `Result<T>`. Add channel names to `channels.ts` and register in main entry.
4. **Preload**: add one explicit typed method to `AppApi` (`preload/types.ts`, `preload/index.ts`). Never a generic invoke.
5. **Renderer infrastructure**: repository/client wrapper around `window.api`.
6. **Feature service, store, hook** (`features/<f>/...`).
7. **Components and page** (`features/<f>/components`, route in `app/router.tsx`).
8. **Index export** (`features/<f>/index.ts`).

## 4. Feature Skeleton

```text
src/main/services/<domain>/<domain>.service.ts
src/main/ipc/<domain>.ipc.ts
src/preload/{index.ts,types.ts}                  (modified)
src/renderer/infrastructure/<area>/<domain>.repository.ts
src/renderer/features/<feature>/
├── components/
├── hooks/use<Feature>.ts
├── services/<feature>.service.ts
├── store/<feature>.store.ts
├── schemas/<feature>.schema.ts
├── types/<feature>.types.ts
└── index.ts
tests/{unit,integration}/<feature>.*.test.ts
```

## 5. Verify

- [ ] Unit + integration tests written and **run**
- [ ] IPC payload validation tested (valid + invalid)
- [ ] Error and edge states tested (failure, corrupted data, cancellation)
- [ ] `tsc --noEmit` and lint pass
- [ ] Security checklist in `rules/security.md` passes
- [ ] No unrelated changes

## 6. Report

Summary of changes, files created/modified, key decisions, checks run (and not run), known limitations.
