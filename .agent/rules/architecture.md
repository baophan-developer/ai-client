# Architecture Rules

The app uses a layered Electron architecture with feature-based organization in the Renderer.

# 1. Execution Environments

| Process  | Location        | Trust     | Responsibilities                                                                                   |
| -------- | --------------- | --------- | -------------------------------------------------------------------------------------------------- |
| Main     | `src/main/`     | Trusted   | Windows, lifecycle, NVIDIA API calls, credentials, filesystem, persistence, IPC handlers, logging. |
| Preload  | `src/preload/`  | Boundary  | Typed `contextBridge` API, minimal surface, wraps approved IPC channels only.                      |
| Renderer | `src/renderer/` | Untrusted | React UI, interaction, UI state, forms, rendering AI responses. No Node/filesystem/raw Electron.   |

Sensitive operations MUST be handled in Main.

# 2. Directory Structure

```text
src/
├── main/
│   ├── ipc/            # ai.ipc.ts, session.ipc.ts, settings.ipc.ts, credential.ipc.ts
│   ├── services/
│   │   ├── ai/         # NVIDIA API integration
│   │   ├── storage/    # session persistence (JSON)
│   │   ├── security/   # credential management (safeStorage)
│   │   └── logger/
│   └── utils/
├── preload/
│   ├── index.ts        # contextBridge exposure
│   └── types.ts        # shape of the exposed API
└── renderer/
    ├── app/            # App.tsx, router.tsx, providers/
    ├── components/     # ui/ (shadcn), layout/, common/
    ├── features/       # chat/, sessions/, models/, settings/
    ├── infrastructure/ # ai/, storage/
    ├── shared/         # constants/, types/, utils/, validators/
    └── main.tsx
```

## Feature folder layout

```text
features/<feature>/
├── components/   # feature-specific components
├── hooks/        # use<Feature>*.ts
├── services/     # <feature>.service.ts
├── store/        # <feature>.store.ts
├── types/        # <feature>.types.ts
├── schemas/      # <feature>.schema.ts (Zod)
└── index.ts      # public exports of the feature
```

Only create the subfolders you need.

# 3. Directory Responsibilities

- **`app/`**: root component, routes, global providers. No feature business logic.
- **`components/`**: reusable components shared by multiple features. Feature-specific components stay in their feature.
- **`features/chat`**: chat UI, message input, user/AI messages, streaming presentation, message actions, Markdown rendering.
- **`features/sessions`**: create, rename, delete, list, select, load and restore sessions.
- **`features/models`**: model registry, metadata, selection, configuration, availability.
- **`features/settings`**: settings UI, NVIDIA API configuration UI, preferences, generation settings, validation.
- **`infrastructure/ai`**: AI provider interfaces and shared AI types. No credentials, no raw HTTP clients.
- **`infrastructure/storage`**: repository interfaces and schemas that talk to Main through the Preload API. No filesystem access.
- **`shared/`**: app-wide constants, types, utils, validators. Do not turn it into a dumping ground.

# 4. Core Principles

## Separation of concerns

- UI components: presentation and interaction.
- Hooks: reusable UI behavior and coordination.
- Zustand stores: client-side state.
- Services: business operations.
- Main services: privileged operations.
- IPC handlers: coordination and validation only.
- Repositories: persistence.
- Schemas: validation.

Do not mix all of these inside one component.

## Dependency direction

```text
Renderer UI
  → Feature hooks / services / stores
    → Renderer infrastructure
      → Preload API
        → Main IPC handlers
          → Main services
            → External systems / filesystem
```

- No circular dependencies.
- Main modules MUST NOT import Renderer UI.
- Features avoid depending on each other. Share via `shared/` or `components/`.

## Type safety

- No `any`. Use `unknown` and narrow.
- Infer types from Zod schemas.
- IPC contracts are typed identically on both sides (see `ai-integration` skill).

# 5. State Management

- Zustand, one store per responsibility. Do not create one global store.
- Separate UI state from persisted business data.
- Avoid duplicated or derivable state (compute with selectors).
- Streaming state is separate from persisted session data.
- Stores do not call Electron APIs directly. They go through services/infrastructure.

# 6. Data Persistence

- Local JSON files, handled only in Main. Renderer goes through Preload.
- One file per session where appropriate.
- Zod schemas for sessions and messages, with a `schemaVersion` field.
- Validate on load. Handle missing or corrupted files gracefully.
- Write atomically: write to a temp file, then rename.
- Credentials are NEVER stored in session files.
- Do not introduce SQLite unless explicitly requested.

## Example: session schema

```ts
// src/renderer/shared/validators/session.schema.ts
import { z } from 'zod'

export const SESSION_SCHEMA_VERSION = 1

export const messageSchema = z.object({
    id: z.string().uuid(),
    role: z.enum(['user', 'assistant', 'system']),
    content: z.string(),
    createdAt: z.number().int()
})

export const sessionSchema = z.object({
    schemaVersion: z.literal(SESSION_SCHEMA_VERSION),
    id: z.string().uuid(),
    title: z.string().min(1).max(200),
    modelId: z.string(),
    createdAt: z.number().int(),
    updatedAt: z.number().int(),
    messages: z.array(messageSchema)
})

export type Message = z.infer<typeof messageSchema>
export type Session = z.infer<typeof sessionSchema>
```

## Example: atomic write in Main

```ts
// src/main/services/storage/session.storage.ts
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { app } from 'electron'
import { sessionSchema, type Session } from '../../../renderer/shared/validators/session.schema'

const sessionsDir = (): string => path.join(app.getPath('userData'), 'sessions')

export async function saveSession(session: Session): Promise<void> {
    const parsed = sessionSchema.parse(session)
    const dir = sessionsDir()
    await fs.mkdir(dir, { recursive: true })
    const target = path.join(dir, `${parsed.id}.json`)
    const tmp = `${target}.tmp`
    await fs.writeFile(tmp, JSON.stringify(parsed, null, 2), 'utf-8')
    await fs.rename(tmp, target)
}

export async function loadSession(id: string): Promise<Session | null> {
    try {
        const raw = await fs.readFile(path.join(sessionsDir(), `${id}.json`), 'utf-8')
        const result = sessionSchema.safeParse(JSON.parse(raw))
        return result.success ? result.data : null // corrupted or outdated file
    } catch (error: unknown) {
        if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null
        throw error
    }
}
```

> Tip: move shared schemas to a location both Main and Renderer can import (for example `src/shared/`) if you want to avoid Main importing from `renderer/`. Explain and get approval before adding a new top-level folder.
