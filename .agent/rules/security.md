# Security Rules

Security is a core architectural requirement. Never weaken these settings to work around an implementation problem.

# 1. BrowserWindow

Required defaults:

- `contextIsolation: true`
- `nodeIntegration: false`
- `sandbox: true` (where compatible)

```ts
// src/main/window.ts
import { BrowserWindow } from 'electron'
import path from 'node:path'

export function createMainWindow(): BrowserWindow {
    const win = new BrowserWindow({
        width: 1200,
        height: 800,
        webPreferences: {
            preload: path.join(__dirname, '../preload/index.js'),
            contextIsolation: true,
            nodeIntegration: false,
            sandbox: true
        }
    })

    // Never open untrusted content inside the app
    win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
    win.webContents.on('will-navigate', (event) => event.preventDefault())
    return win
}
```

Apply a Content Security Policy (meta tag or response headers). Never load untrusted remote content with privileged access.

# 2. Preload

- Expose APIs only through `contextBridge`.
- NEVER expose the whole `ipcRenderer`, or a generic `invoke(channel, ...)`.
- One explicit function per approved operation. Channel names are constants, never from the Renderer.

```ts
// src/preload/index.ts
import { contextBridge, ipcRenderer } from 'electron'
import { IPC } from '../main/ipc/channels'
import type { AppApi } from './types'

const api: AppApi = {
    session: {
        list: () => ipcRenderer.invoke(IPC.SESSION_LIST),
        get: (id) => ipcRenderer.invoke(IPC.SESSION_GET, id)
    }
}

contextBridge.exposeInMainWorld('api', api)
```

# 3. IPC Validation

- Validate the **sender** and the **payload** of every handler.
- Validate with Zod. Reject unknown input with a structured error.

```ts
// src/main/ipc/session.ipc.ts
import { ipcMain, type IpcMainInvokeEvent } from 'electron'
import { z } from 'zod'
import { IPC } from './channels'
import { loadSession } from '../services/storage/session.storage'

function assertTrustedSender(event: IpcMainInvokeEvent): void {
    const url = event.senderFrame?.url ?? ''
    const trusted = url.startsWith('file://') || url.startsWith('http://localhost:')
    if (!trusted) throw new Error('Untrusted IPC sender')
}

const getSessionPayload = z.string().uuid()

export function registerSessionIpc(): void {
    ipcMain.handle(IPC.SESSION_GET, async (event, payload: unknown) => {
        try {
            assertTrustedSender(event)
            const id = getSessionPayload.parse(payload)
            return { ok: true, data: await loadSession(id) }
        } catch {
            return { ok: false, error: { code: 'VALIDATION', message: 'Invalid request' } }
        }
    })
}
```

# 4. API Credentials

- Never hardcode or commit API keys (`.env.example` contains placeholders only).
- Never expose keys to the Renderer, store them in session JSON, `localStorage`, `sessionStorage` or plain JSON, or print them in logs/errors.
- Store with Electron `safeStorage` (or an OS credential store). Credential access stays in Main.
- Handle unavailable secure storage explicitly (show an error, do not fall back to plain text).
- The Renderer can only: save a key, check if a key exists, delete a key. It can NEVER read the key back.

```ts
// src/main/services/security/credential.service.ts
import { app, safeStorage } from 'electron'
import { promises as fs } from 'node:fs'
import path from 'node:path'

const file = (): string => path.join(app.getPath('userData'), 'credentials.bin')

export async function saveApiKey(key: string): Promise<void> {
    if (!safeStorage.isEncryptionAvailable()) {
        throw new Error('Secure storage is not available on this system')
    }
    await fs.writeFile(file(), safeStorage.encryptString(key))
}

export async function getApiKey(): Promise<string | null> {
    try {
        const buf = await fs.readFile(file())
        return safeStorage.decryptString(buf)
    } catch (error: unknown) {
        if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null
        throw error
    }
}

export async function hasApiKey(): Promise<boolean> {
    return (await getApiKey()) !== null
}

export async function deleteApiKey(): Promise<void> {
    await fs.rm(file(), { force: true })
}
```

# 5. Rendering AI Content

- AI output is untrusted input. Sanitize with `rehype-sanitize`.
- Never use `dangerouslySetInnerHTML` or `rehype-raw` without an explicit security review.
- Links from AI messages open in the system browser through an approved IPC call, after validating the protocol (`https:` only).

# 6. Security Checklist

- [ ] Secure `webPreferences` unchanged
- [ ] No Node/Electron API reachable from Renderer
- [ ] Every IPC handler validates sender and payload
- [ ] No secrets in logs, errors, JSON files or Renderer
- [ ] Errors returned to Renderer are structured and safe
