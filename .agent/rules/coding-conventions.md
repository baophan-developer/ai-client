# Coding Conventions

# 1. General

- Clean, readable, maintainable code. Prefer simple over clever.
- One responsibility per function. Keep components small.
- No premature optimization or abstraction.
- Remove unused imports and variables. No duplicated logic.
- No new dependency without a clear reason.
- Follow existing repository conventions when they differ from this file.

# 2. TypeScript

- No `any`. Use `unknown` when the type is not known, then narrow.
- Explicit return types on important service functions.
- Discriminated unions for complex states.
- Avoid unsafe `as` assertions. Validate external data with Zod.

```ts
// Bad
function parse(data: any) {
    return data.choices[0].message as Message
}

// Good
const responseSchema = z.object({
    choices: z.array(z.object({ message: messageSchema })).min(1)
})

function parse(data: unknown): Message {
    return responseSchema.parse(data).choices[0].message
}
```

```ts
// Discriminated union for async state
type StreamState =
    | { status: 'idle' }
    | { status: 'streaming'; messageId: string; content: string }
    | { status: 'error'; message: string }
    | { status: 'done'; messageId: string }
```

# 3. Naming

| Element    | Convention              | File example        | Code example         |
| ---------- | ----------------------- | ------------------- | -------------------- |
| Components | PascalCase              | `ChatMessage.tsx`   | `ChatMessage`        |
| Hooks      | camelCase, `use` prefix | `useChat.ts`        | `useChat`            |
| Services   | camelCase               | `chat.service.ts`   | `chatService`        |
| Stores     | camelCase               | `chat.store.ts`     | `useChatStore`       |
| Schemas    | camelCase + `Schema`    | `session.schema.ts` | `sessionSchema`      |
| Types      | PascalCase              | `chat.types.ts`     | `ChatMessage`        |
| Constants  | UPPER_SNAKE_CASE        | `chat.constants.ts` | `MAX_MESSAGE_LENGTH` |
| Utilities  | camelCase               | `formatDate.ts`     | `formatDate`         |
| IPC files  | `<domain>.ipc.ts`       | `session.ipc.ts`    | `registerSessionIpc` |

IPC channel names: `domain:action` (for example `session:list`, `ai:stream:start`) defined in one constants file.

# 4. Imports

- Use the path alias (`@/` → `src/renderer/`) in the Renderer.
- Order: external packages, aliases, relative imports.
- Import a feature through its `index.ts`, not its internals, from outside the feature.

# 5. Error Handling and Logging

- Handle errors at architectural boundaries (service, IPC handler, hook). Never swallow silently.
- Return **structured** errors across IPC, never raw `Error` objects or stack traces.
- Never log API keys or sensitive user data.
- User-facing messages must be meaningful (use `toast.error` from sonner in the UI layer).

```ts
// src/renderer/shared/types/result.ts
export type AppError = {
    code: 'NETWORK' | 'UNAUTHORIZED' | 'RATE_LIMITED' | 'VALIDATION' | 'STORAGE' | 'UNKNOWN'
    message: string // safe to show to the user
}

export type Result<T> = { ok: true; data: T } | { ok: false; error: AppError }
```

```ts
// Usage in a Renderer service
const result = await window.api.session.list()
if (!result.ok) {
    toast.error(result.error.message)
    return []
}
return result.data
```

# 6. Comments and Documentation

- Comments are written in **Vietnamese**; identifiers, file names and commit messages stay English.
- **React components**: mandatory JSDoc with chức năng chính, tính năng, cách dùng (`@example`), plus `/** */` on every prop and a one-line comment on every styled part. Template: `skills/component-development/SKILL.md`.
- **Hooks, services, utilities, store actions**: a short JSDoc on each exported function (what it does, params, return value, and an `@example` when usage is not obvious).
- Inside functions: comment only the **why** of non-obvious logic. Prefer descriptive names over comments.
- No commented-out code.
