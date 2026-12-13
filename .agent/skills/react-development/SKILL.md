---
name: react-development
description: How to create hooks, Zustand stores, services, utilities, Zod validators, forms and routes in the Renderer. Use when writing any non-visual React/TypeScript code in src/renderer.
---

# React Development Skill

General rules: functional components and hooks, small focused units, business logic out of presentation components, no unnecessary state or re-renders, follow the Rules of Hooks.

Where things go:

| Thing       | Location                                          | File name              |
| ----------- | ------------------------------------------------- | ---------------------- |
| Hook        | `features/<f>/hooks/` or `shared/hooks/`          | `useChat.ts`, `use<Component>.ts`, `use<Name>Form.ts` |
| Store       | `features/<f>/store/`                             | `chat.store.ts`        |
| Service     | `features/<f>/services/`                          | `chat.service.ts`      |
| Utility     | `shared/utils/`                                   | `formatDate.ts`        |
| Validator   | `shared/validators/` or `features/<f>/schemas/`   | `settings.schema.ts`   |
| Types       | `features/<f>/types/` or `shared/types/`          | `chat.types.ts`        |
| Constants   | `shared/constants/`                               | `chat.constants.ts`    |

# 1. Utility

Pure, generic, no side effects, no feature knowledge.

```ts
// src/renderer/shared/utils/cn.ts
import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'

export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs))
}
```

```ts
// src/renderer/shared/utils/id.ts  (centralized ID generation)
import { v4 as uuid } from 'uuid'

export const createId = (): string => uuid()
```

```ts
// src/renderer/shared/utils/formatDate.ts
export function formatDate(timestamp: number, locale = 'vi-VN'): string {
  return new Intl.DateTimeFormat(locale, {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(timestamp)
}
```

# 2. Validator (Zod)

Define the schema once, infer the type from it.

```ts
// src/renderer/features/settings/schemas/apiKey.schema.ts
import { z } from 'zod'

export const apiKeySchema = z.object({
  apiKey: z
    .string()
    .trim()
    .min(1, 'API key is required')
    .startsWith('nvapi-', 'NVIDIA API keys start with "nvapi-"'),
})

export type ApiKeyFormValues = z.infer<typeof apiKeySchema>
```

# 3. Service

Business operations of a feature. Talks to Main only through `infrastructure/` (never `window.api` scattered in components). Returns typed results.

```ts
// src/renderer/infrastructure/storage/session.repository.ts
import type { Session } from '@/shared/validators/session.schema'
import type { Result } from '@/shared/types/result'

export interface SessionRepository {
  list(): Promise<Result<Session[]>>
  get(id: string): Promise<Result<Session | null>>
  save(session: Session): Promise<Result<void>>
  remove(id: string): Promise<Result<void>>
}

// Implementation backed by the Preload API
export const sessionRepository: SessionRepository = {
  list: () => window.api.session.list(),
  get: (id) => window.api.session.get(id),
  save: (session) => window.api.session.save(session),
  remove: (id) => window.api.session.remove(id),
}
```

```ts
// src/renderer/features/sessions/services/session.service.ts
import { sessionRepository } from '@/infrastructure/storage/session.repository'
import { createId } from '@/shared/utils/id'
import { SESSION_SCHEMA_VERSION, type Session } from '@/shared/validators/session.schema'

export const sessionService = {
  create(modelId: string): Session {
    const now = Date.now()
    return {
      schemaVersion: SESSION_SCHEMA_VERSION,
      id: createId(),
      title: 'New chat',
      modelId,
      createdAt: now,
      updatedAt: now,
      messages: [],
    }
  },

  async rename(session: Session, title: string): Promise<Session> {
    const updated = { ...session, title: title.trim(), updatedAt: Date.now() }
    const result = await sessionRepository.save(updated)
    if (!result.ok) throw new Error(result.error.message)
    return updated
  },
}
```

# 4. Zustand Store

One responsibility per store. Hold state + simple actions; delegate side effects to services. Components subscribe with **selectors**.

```ts
// src/renderer/features/sessions/store/session.store.ts
import { create } from 'zustand'
import type { Session } from '@/shared/validators/session.schema'

interface SessionState {
  sessions: Session[]
  activeSessionId: string | null
  setSessions: (sessions: Session[]) => void
  addSession: (session: Session) => void
  updateSession: (session: Session) => void
  removeSession: (id: string) => void
  setActiveSession: (id: string | null) => void
}

export const useSessionStore = create<SessionState>((set) => ({
  sessions: [],
  activeSessionId: null,
  setSessions: (sessions) => set({ sessions }),
  addSession: (session) =>
    set((s) => ({ sessions: [session, ...s.sessions], activeSessionId: session.id })),
  updateSession: (session) =>
    set((s) => ({ sessions: s.sessions.map((x) => (x.id === session.id ? session : x)) })),
  removeSession: (id) =>
    set((s) => ({
      sessions: s.sessions.filter((x) => x.id !== id),
      activeSessionId: s.activeSessionId === id ? null : s.activeSessionId,
    })),
  setActiveSession: (id) => set({ activeSessionId: id }),
}))

// Derived state: use a selector, do not store it
export const selectActiveSession = (s: SessionState): Session | undefined =>
  s.sessions.find((x) => x.id === s.activeSessionId)
```

```tsx
// In a component: subscribe only to what you need
const activeSession = useSessionStore(selectActiveSession)
const setActive = useSessionStore((s) => s.setActiveSession)
```

# 5. Hook

Coordinates store + service + UI behavior. Returns a small, stable API.

```ts
// src/renderer/features/sessions/hooks/useSessions.ts
import { useCallback, useEffect } from 'react'
import { toast } from 'sonner'
import { sessionRepository } from '@/infrastructure/storage/session.repository'
import { sessionService } from '../services/session.service'
import { selectActiveSession, useSessionStore } from '../store/session.store'

export function useSessions() {
  const sessions = useSessionStore((s) => s.sessions)
  const activeSession = useSessionStore(selectActiveSession)
  const { setSessions, addSession, removeSession, setActiveSession } = useSessionStore.getState()

  useEffect(() => {
    let cancelled = false
    void sessionRepository.list().then((result) => {
      if (cancelled) return
      if (result.ok) setSessions(result.data)
      else toast.error(result.error.message)
    })
    return () => {
      cancelled = true
    }
  }, [setSessions])

  const createSession = useCallback(
    async (modelId: string) => {
      const session = sessionService.create(modelId)
      const result = await sessionRepository.save(session)
      if (!result.ok) return toast.error(result.error.message)
      addSession(session)
    },
    [addSession],
  )

  const deleteSession = useCallback(
    async (id: string) => {
      const result = await sessionRepository.remove(id)
      if (!result.ok) return toast.error(result.error.message)
      removeSession(id)
    },
    [removeSession],
  )

  return { sessions, activeSession, createSession, deleteSession, selectSession: setActiveSession }
}
```

Generic reusable hook example:

```ts
// src/renderer/shared/hooks/useDebounce.ts
import { useEffect, useState } from 'react'

export function useDebounce<T>(value: T, delayMs = 300): T {
  const [debounced, setDebounced] = useState(value)
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), delayMs)
    return () => clearTimeout(t)
  }, [value, delayMs])
  return debounced
}
```

# 6. Form (React Hook Form + Zod + Controller)

Structure: **schema → service → `use<Name>Form` hook → reusable controlled field → form component**.

- All inputs are connected through `Controller`, wrapped once in reusable `Controlled*` components, so forms never repeat `Controller` boilerplate.
- `Controller` is required for controlled components (Select, Switch, Slider, Checkbox, custom inputs). Using it for text inputs as well keeps every field consistent.
- The component never calls `window.api` and never holds submit logic. The hook does.

## 6.1 Infrastructure client and service

```ts
// src/renderer/infrastructure/ai/credential.client.ts
import type { Result } from '@/shared/types/result'

/** Cầu nối tới Preload API cho credential. Renderer chỉ được lưu / kiểm tra / xóa key, không đọc lại key. */
export const credentialClient = {
  save: (apiKey: string): Promise<Result<void>> => window.api.credential.save(apiKey),
  status: (): Promise<Result<{ configured: boolean }>> => window.api.credential.status(),
  remove: (): Promise<Result<void>> => window.api.credential.remove(),
}
```

```ts
// src/renderer/features/settings/services/credential.service.ts
import { credentialClient } from '@/infrastructure/ai/credential.client'
import type { Result } from '@/shared/types/result'

export const credentialService = {
  /** Lưu NVIDIA API Key (đã trim). Key được mã hóa ở Main Process. */
  saveApiKey: (apiKey: string): Promise<Result<void>> => credentialClient.save(apiKey.trim()),
}
```

## 6.2 Reusable controlled field (Input + Controller)

```tsx
// src/renderer/components/common/form/ControlledInput.tsx
import { useId, type ComponentProps } from 'react'
import { Controller, type Control, type FieldPath, type FieldValues } from 'react-hook-form'
import { Input } from '@/components/ui/input'
import { cn } from '@/shared/utils/cn'

interface ControlledInputProps<TValues extends FieldValues>
  extends Omit<ComponentProps<typeof Input>, 'name' | 'defaultValue' | 'value' | 'onChange'> {
  /** `control` lấy từ `useForm`. */
  control: Control<TValues>
  /** Tên field, được gợi ý và kiểm tra kiểu theo schema. */
  name: FieldPath<TValues>
  /** Nhãn hiển thị phía trên ô nhập. */
  label: string
  /** Mô tả ngắn phía dưới (ẩn khi có lỗi). */
  description?: string
}

// ─────────────────────────── Styled parts ───────────────────────────

/** Khối field: label, input, mô tả / lỗi xếp dọc. */
const Field = ({ className, ...props }: ComponentProps<'div'>) => (
  <div className={cn('flex flex-col gap-1.5', className)} {...props} />
)

/** Nhãn của field. */
const Label = (props: ComponentProps<'label'>) => (
  <label className="text-label-lg text-on-surface" {...props} />
)

/** Mô tả phụ. */
const Description = (props: ComponentProps<'p'>) => (
  <p className="text-label-sm text-on-surface-variant" {...props} />
)

/** Lỗi validation (status color `error`). */
const ErrorText = (props: ComponentProps<'p'>) => <p role="alert" className="text-label-lg text-error" {...props} />

// ─────────────────────────── Component ───────────────────────────

/**
 * ControlledInput
 *
 * Chức năng chính: ô nhập kết nối React Hook Form qua `Controller`, kèm label, mô tả và lỗi.
 *
 * Tính năng:
 * - Tự gắn `htmlFor` / `aria-invalid` / `aria-describedby` cho khả năng truy cập.
 * - Hiện lỗi từ Zod (`fieldState.error`) hoặc mô tả khi không có lỗi.
 * - Nhận mọi props của `Input` (type, placeholder, autoComplete...).
 *
 * Cách dùng:
 * @example
 * ```tsx
 * <ControlledInput control={control} name="apiKey" label="NVIDIA API Key" type="password" />
 * ```
 */
export function ControlledInput<TValues extends FieldValues>({
  control,
  name,
  label,
  description,
  className,
  ...inputProps
}: ControlledInputProps<TValues>) {
  const id = useId()
  const messageId = `${id}-message`

  return (
    <Controller
      control={control}
      name={name}
      render={({ field, fieldState }) => (
        <Field className={className}>
          <Label htmlFor={id}>{label}</Label>
          <Input
            {...inputProps}
            {...field} // value, onChange, onBlur, ref, name (đặt sau để field luôn thắng)
            id={id}
            aria-invalid={fieldState.invalid}
            aria-describedby={fieldState.error || description ? messageId : undefined}
          />
          {fieldState.error ? (
            <ErrorText id={messageId}>{fieldState.error.message}</ErrorText>
          ) : (
            description && <Description id={messageId}>{description}</Description>
          )}
        </Field>
      )}
    />
  )
}
```

Same pattern for other controls. Example with a value that is not a plain string (Slider uses `number[]`):

```tsx
// src/renderer/components/common/form/ControlledSlider.tsx (excerpt)
<Controller
  control={control}
  name={name}
  render={({ field }) => (
    <Slider min={min} max={max} step={step} value={[field.value]} onValueChange={([v]) => field.onChange(v)} />
  )}
/>
```

## 6.3 Form hook (logic)

```ts
// src/renderer/features/settings/hooks/useApiKeyForm.ts
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { toast } from 'sonner'
import { apiKeySchema, type ApiKeyFormValues } from '../schemas/apiKey.schema'
import { credentialService } from '../services/credential.service'

/**
 * useApiKeyForm
 *
 * Chức năng chính: khởi tạo form nhập NVIDIA API Key và xử lý lưu key.
 *
 * - Validate bằng Zod (`apiKeySchema`).
 * - Lưu qua `credentialService`, báo kết quả bằng toast.
 * - Xóa form sau khi lưu để không giữ key trong bộ nhớ Renderer.
 *
 * @returns `control` (cho Controller), `onSubmit` (gắn vào `<form>`), `isSubmitting`
 */
export function useApiKeyForm() {
  const form = useForm<ApiKeyFormValues>({
    resolver: zodResolver(apiKeySchema),
    defaultValues: { apiKey: '' }, // bắt buộc có defaultValues khi dùng Controller (tránh uncontrolled → controlled)
  })

  const onSubmit = form.handleSubmit(async ({ apiKey }) => {
    const result = await credentialService.saveApiKey(apiKey)
    if (!result.ok) return toast.error(result.error.message)
    toast.success('Đã lưu API Key')
    form.reset()
  })

  return { control: form.control, onSubmit, isSubmitting: form.formState.isSubmitting }
}
```

## 6.4 Form component (presentation only)

```tsx
// src/renderer/features/settings/components/ApiKeyForm.tsx
import type { ComponentProps } from 'react'
import { Button } from '@/components/ui/button'
import { ControlledInput } from '@/components/common/form/ControlledInput'
import { cn } from '@/shared/utils/cn'
import { useApiKeyForm } from '../hooks/useApiKeyForm'

// ─────────────────────────── Styled parts ───────────────────────────

/** Khung form, các phần tử xếp dọc. */
const Form = ({ className, ...props }: ComponentProps<'form'>) => (
  <form className={cn('flex flex-col gap-4', className)} {...props} />
)

// ─────────────────────────── Component ───────────────────────────

/**
 * ApiKeyForm
 *
 * Chức năng chính: form nhập và lưu NVIDIA API Key. Logic nằm trong `useApiKeyForm`.
 *
 * Tính năng:
 * - Ô nhập dạng password, kết nối React Hook Form qua `ControlledInput`.
 * - Hiển thị lỗi validation từ Zod, khóa nút khi đang lưu.
 *
 * Cách dùng:
 * @example
 * ```tsx
 * <ApiKeyForm />
 * ```
 */
export function ApiKeyForm() {
  const { control, onSubmit, isSubmitting } = useApiKeyForm()

  return (
    <Form onSubmit={onSubmit}>
      <ControlledInput
        control={control}
        name="apiKey"
        label="NVIDIA API Key"
        description="Key được mã hóa và chỉ lưu ở Main Process."
        type="password"
        autoComplete="off"
        placeholder="nvapi-..."
      />
      <Button type="submit" disabled={isSubmitting}>
        Lưu API Key
      </Button>
    </Form>
  )
}
```

## 6.5 Form rules

- `defaultValues` is mandatory for every field used with `Controller`.
- Form types come from the Zod schema (`z.infer`), never hand-written.
- Submit logic, toasts and service calls live in the form hook, not in the component.
- Field components are generic over the form values (`Control<TValues>`, `FieldPath<TValues>`), so `name` is type-checked.
- Never put secrets in `defaultValues` or keep them after submit. Call `reset()`.
- Error text comes from the Zod schema (Vietnamese messages).

# 7. Routing

Routes live only in `app/router.tsx`. Pages are thin: compose feature components.

```tsx
// src/renderer/app/router.tsx
import { createHashRouter } from 'react-router-dom' // hash router works with file:// in Electron
import { AppLayout } from '@/components/layout/AppLayout'
import { ChatPage } from '@/features/chat'
import { SettingsPage } from '@/features/settings'

export const router = createHashRouter([
  {
    element: <AppLayout />,
    children: [
      { path: '/', element: <ChatPage /> },
      { path: '/settings', element: <SettingsPage /> },
    ],
  },
])
```

# 8. Checklist

- [ ] Right folder and file name
- [ ] No `any`, explicit types on public functions
- [ ] Store uses selectors, no derived state stored
- [ ] No `window.api` inside UI components (go through infrastructure/service)
- [ ] Effects clean up (cancel flags, unsubscribe)
- [ ] Exported functions have a short Vietnamese JSDoc
- [ ] Forms: schema + `use<Name>Form` hook + `Controlled*` fields, `defaultValues` set
- [ ] Components follow the styled-parts pattern (`skills/component-development`)
- [ ] Tests added (see `rules/testing.md`)
