# Testing Standards

Recommended tooling (confirm with the user before installing): **Vitest** (unit/integration), **React Testing Library** (UI), **Playwright** (e2e for Electron).

```text
tests/
├── unit/          # pure logic: utils, services, stores, schemas
├── integration/   # modules working together: IPC + services, hooks + stores
└── e2e/           # critical user workflows in the real app
```

# 1. What to Test

- Unit tests for important business logic.
- Integration tests for module interactions.
- UI tests for critical workflows (send message, create session, save API key).
- IPC communication and payload validation.
- API failures and streaming interruptions/cancellation.
- Persistence and session restoration (including corrupted files).
- Invalid input and error states.

# 2. Rules

- Never claim tests passed if they were not executed. Report what was and was not run.
- Mock external systems (NVIDIA API, filesystem, Electron) at the boundary, not internals.
- Tests must not need a real API key or network.
- One behavior per test. Name tests by behavior: `it('returns null when the session file is corrupted')`.

# 3. Examples

## Utility (unit)

```ts
// tests/unit/formatDate.test.ts
import { describe, expect, it } from 'vitest'
import { formatDate } from '@/shared/utils/formatDate'

describe('formatDate', () => {
    it('formats a timestamp as dd/MM/yyyy', () => {
        expect(formatDate(new Date('2026-01-05T00:00:00Z').getTime())).toBe('05/01/2026')
    })
})
```

## Zustand store (unit)

```ts
// tests/unit/session.store.test.ts
import { beforeEach, describe, expect, it } from 'vitest'
import { useSessionStore } from '@/features/sessions/store/session.store'

describe('session store', () => {
    beforeEach(() => useSessionStore.setState({ sessions: [], activeSessionId: null }))

    it('selects the active session', () => {
        useSessionStore.getState().setActiveSession('abc')
        expect(useSessionStore.getState().activeSessionId).toBe('abc')
    })
})
```

## Persisted data validation (unit)

```ts
// tests/unit/session.schema.test.ts
import { expect, it } from 'vitest'
import { sessionSchema } from '@/shared/validators/session.schema'

it('rejects a session with an unknown schema version', () => {
    const result = sessionSchema.safeParse({ schemaVersion: 99 })
    expect(result.success).toBe(false)
})
```

## IPC handler validation (integration)

```ts
// tests/integration/session.ipc.test.ts
import { expect, it, vi } from 'vitest'

vi.mock('electron', () => ({ ipcMain: { handle: vi.fn() } }))

it('rejects a non-UUID session id', async () => {
    const { handleGetSession } = await import('@/../main/ipc/session.ipc')
    const result = await handleGetSession(
        { senderFrame: { url: 'file://app' } } as never,
        'not-a-uuid'
    )
    expect(result).toMatchObject({ ok: false, error: { code: 'VALIDATION' } })
})
```

## Component (UI)

```tsx
// tests/unit/ChatInput.test.tsx
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it, vi } from 'vitest'
import { ChatInput } from '@/features/chat/components/ChatInput'

it('submits the message and clears the input', async () => {
    const onSend = vi.fn()
    render(<ChatInput onSend={onSend} />)

    await userEvent.type(screen.getByRole('textbox'), 'Hello')
    await userEvent.click(screen.getByRole('button', { name: /gửi/i }))

    expect(onSend).toHaveBeenCalledWith('Hello')
    expect(screen.getByRole('textbox')).toHaveValue('')
})
```

## Hook (unit)

```ts
// tests/unit/useChatInput.test.ts
import { act, renderHook } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { useChatInput } from '@/features/chat/hooks/useChatInput'

it('does not send an empty message', () => {
    const onSend = vi.fn()
    const { result } = renderHook(() => useChatInput({ onSend }))

    act(() => result.current.submit())

    expect(onSend).not.toHaveBeenCalled()
})
```

## Form hook (unit)

```ts
// tests/unit/useApiKeyForm.test.ts
import { renderHook } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { credentialService } from '@/features/settings/services/credential.service'
import { useApiKeyForm } from '@/features/settings/hooks/useApiKeyForm'

it('does not call the service when the key is invalid', async () => {
    const spy = vi.spyOn(credentialService, 'saveApiKey')
    const { result } = renderHook(() => useApiKeyForm())

    await result.current.onSubmit() // defaultValues.apiKey is empty → Zod rejects

    expect(spy).not.toHaveBeenCalled()
})
```

# 4. Before Reporting

Run, and report results of: unit/integration tests, `tsc --noEmit`, lint. If a check could not run, say so explicitly.
