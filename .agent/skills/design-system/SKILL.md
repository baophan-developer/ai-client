---
name: design-system
description: MintCode design system for NVIDIA AI Agent (Navy Blue + Mint Green, Manrope + Geist Mono). Defines color/typography/spacing/shape/motion tokens, Tailwind + shadcn/ui setup, Vietnamese UI copy rules and how to use the HTML component sticker sheets. Use for any styling, theming or UI primitive work.
---

# Design System Skill: MintCode

MintCode is a calm, high-clarity developer workspace: **Modern Technical Minimalism** with **Tonal Layering**.

- **Navy Blue**: authority and structure (headers, primary buttons, code/terminal panels).
- **Mint Green**: active agent presence, approved actions, positive interactive accents.
- **Cool slate-white surfaces**: keep dense chat, file trees and forms airy. Never pure black.
- **Status colors** (`success`, `warning`, `error`): ONLY for command execution state, validation feedback and destructive actions.

Rules: do not invent tokens, do not use raw hex/arbitrary values, do not add another UI framework. If a token is missing, ask.

# 1. One-time Setup

> New dependencies below need user approval (see `AGENT.md`). Fonts are bundled locally (no Google Fonts CDN) so the app works offline and under a strict CSP.

```bash
npm i @fontsource-variable/manrope @fontsource-variable/geist-mono
```

```ts
// src/renderer/main.tsx
import '@fontsource-variable/manrope'
import '@fontsource-variable/geist-mono'
import './app/globals.css'
```

## Tokens (Tailwind v4 `@theme`)

```css
/* src/renderer/app/globals.css */
@import 'tailwindcss';

@theme {
    /* ---------- Brand ---------- */
    --color-navy-blue: #102a43;
    --color-mint-green: #2dd4bf;
    --color-mint-tint: #e6fffa;

    /* ---------- Status ---------- */
    --color-success: #059669;
    --color-on-success: #1c1c1c;
    --color-warning: #d97706;
    --color-on-warning: #2a2a2a;
    --color-error: #ba1a1a;
    --color-on-error: #ffffff;
    --color-error-container: #ffdad6;
    --color-on-error-container: #410002;

    /* ---------- Roles ---------- */
    --color-primary: #00152a;
    --color-on-primary: #ffffff;
    --color-primary-container: #102a43;
    --color-on-primary-container: #d1e4ff;
    --color-secondary: #006b5f;
    --color-on-secondary: #ffffff;
    --color-secondary-container: #62fae3;
    --color-on-secondary-container: #00201c;
    --color-tertiary: #201100;
    --color-on-tertiary: #ffffff;
    --color-tertiary-container: #3b2400;
    --color-on-tertiary-container: #ffddb4;

    /* ---------- Surfaces ---------- */
    --color-background: #f8f9ff;
    --color-on-background: #0b1c30;
    --color-surface: #f8f9ff;
    --color-surface-dim: #cbdbf5;
    --color-surface-bright: #f8f9ff;
    --color-surface-container-lowest: #ffffff;
    --color-surface-container-low: #eff4ff;
    --color-surface-container: #e5eeff;
    --color-surface-container-high: #dce9ff;
    --color-surface-container-highest: #d3e4fe;
    --color-on-surface: #0b1c30;
    --color-surface-variant: #e0e2ea;
    --color-on-surface-variant: #43474d;
    --color-outline: #74777e;
    --color-outline-variant: #c3c6ce;
    --color-inverse-surface: #102a43;
    --color-inverse-on-surface: #eaf1ff;
    --color-inverse-primary: #b0c9e8;
    --color-scrim: #000000;

    /* ---------- shadcn/ui aliases (so generated components inherit MintCode) ---------- */
    --color-foreground: var(--color-on-background);
    --color-card: var(--color-surface-container-lowest);
    --color-card-foreground: var(--color-on-surface);
    --color-popover: var(--color-surface-container-lowest);
    --color-popover-foreground: var(--color-on-surface);
    --color-primary-foreground: var(--color-on-primary);
    --color-secondary-foreground: var(--color-on-secondary);
    --color-muted: var(--color-surface-container);
    --color-muted-foreground: var(--color-on-surface-variant);
    --color-accent: var(--color-surface-container-high);
    --color-accent-foreground: var(--color-on-surface);
    --color-destructive: var(--color-error);
    --color-destructive-foreground: var(--color-on-error);
    --color-border: var(--color-outline-variant);
    --color-input: var(--color-outline-variant);
    --color-ring: var(--color-secondary);

    /* ---------- Fonts ---------- */
    --font-sans: 'Manrope Variable', 'Manrope', system-ui, sans-serif;
    --font-mono: 'Geist Mono Variable', 'Geist Mono', ui-monospace, monospace;

    /* ---------- Typography (class = text-<name>) ---------- */
    --text-display-lg: 36px;
    --text-display-lg--line-height: 44px;
    --text-display-lg--font-weight: 700;
    --text-display-lg--letter-spacing: -0.5px;
    --text-display-lg-mobile: 28px;
    --text-display-lg-mobile--line-height: 34px;
    --text-display-lg-mobile--font-weight: 700;
    --text-display-lg-mobile--letter-spacing: -0.25px;
    --text-headline-lg: 24px;
    --text-headline-lg--line-height: 32px;
    --text-headline-lg--font-weight: 700;
    --text-headline-lg--letter-spacing: -0.25px;
    --text-headline-md: 20px;
    --text-headline-md--line-height: 28px;
    --text-headline-md--font-weight: 600;
    --text-headline-md--letter-spacing: -0.15px;
    --text-title-md: 16px;
    --text-title-md--line-height: 24px;
    --text-title-md--font-weight: 600;
    --text-body-lg: 15px;
    --text-body-lg--line-height: 24px;
    --text-body-lg--font-weight: 400;
    --text-body-md: 14px;
    --text-body-md--line-height: 20px;
    --text-body-md--font-weight: 400;
    --text-label-lg: 13px;
    --text-label-lg--line-height: 18px;
    --text-label-lg--font-weight: 600;
    --text-label-lg--letter-spacing: 0.1px;
    --text-label-sm: 11px;
    --text-label-sm--line-height: 16px;
    --text-label-sm--font-weight: 600;
    --text-label-sm--letter-spacing: 0.25px;
    --text-mono-md: 13px;
    --text-mono-md--line-height: 20px;
    --text-mono-sm: 12px;
    --text-mono-sm--line-height: 18px;

    /* ---------- Shapes (class = rounded-<name>) ---------- */
    --radius-control: 8px; /* buttons, inputs, file-tree rows */
    --radius-card: 12px; /* chat cards, command prompts, code blocks */
    --radius-modal: 16px; /* modals, settings panels */
    /* status pills and avatars: rounded-full */

    /* ---------- Elevation: ONLY floating overlays ---------- */
    --shadow-overlay: 0 8px 32px rgb(16 42 67 / 0.18);

    /* ---------- Motion ---------- */
    --ease-surface-enter: cubic-bezier(0.2, 0, 0, 1);
    --ease-surface-exit: cubic-bezier(0.3, 0, 1, 1);
}

@layer base {
    body {
        @apply bg-background font-sans text-body-md text-on-background antialiased;
    }
}
```

> Tailwind v3 project? Put the same values in `tailwind.config` under `theme.extend` (colors, fontSize tuples, borderRadius, boxShadow, transitionTimingFunction). Keep the token names identical.

# 2. Color Usage

| Purpose                          | Classes                                                                                |
| -------------------------------- | -------------------------------------------------------------------------------------- |
| App background                   | `bg-background text-on-background`                                                     |
| Chat / forms surface             | `bg-surface-container-lowest`, `bg-surface-container-low`                              |
| Panel stepping (low → lowest)    | `bg-surface-container-low` → `bg-surface-container-lowest`                             |
| Hairline                         | `border border-outline-variant`                                                        |
| Secondary text                   | `text-on-surface-variant`                                                              |
| Primary button, headers          | `bg-primary text-on-primary` / `bg-primary-container text-on-primary-container`        |
| Agent presence, approved, accent | `bg-secondary-container text-on-secondary-container`, `text-secondary`, `bg-mint-tint` |
| Code / terminal panel            | `bg-primary-container text-inverse-on-surface font-mono`                               |
| Destructive / validation error   | `bg-error text-on-error`, `text-error`, `bg-error-container text-on-error-container`   |
| Command success / warning        | `bg-success text-on-success`, `bg-warning text-on-warning`                             |
| Focus ring                       | `focus-visible:ring-2 focus-visible:ring-ring`                                         |

Do not use status colors for decoration. The design defines only a light theme: do not invent dark mode, ask first.

# 3. Typography

Manrope for everything in the UI. Geist Mono for inline code, terminal commands, API keys, file paths, code blocks.

| Token               | Class                                               | Use                          |
| ------------------- | --------------------------------------------------- | ---------------------------- |
| display-lg          | `text-display-lg`                                   | Hero / empty state title     |
| display-lg-mobile   | `text-display-lg-mobile`                            | Narrow windows               |
| headline-lg / md    | `text-headline-lg` / `text-headline-md`             | Panel and modal titles       |
| title-md            | `text-title-md`                                     | Card titles, section headers |
| body-lg             | `text-body-lg`                                      | Chat prose                   |
| body-md             | `text-body-md`                                      | Default UI text              |
| label-lg / label-sm | `text-label-lg` / `text-label-sm`                   | Buttons, badges, captions    |
| mono-md / mono-sm   | `font-mono text-mono-md` / `font-mono text-mono-sm` | Code, paths, keys            |

Numbers (line numbers, token counts, timestamps): add `tabular-nums`.

# 4. Layout and Spacing

Desktop multi-pane split: **sessions/files sidebar | agent chat stream | code/diff inspector**. Strict 4px/8px grid (Tailwind default scale).

| Token       | Value | Tailwind |
| ----------- | ----- | -------- |
| gutter-xs   | 4px   | `1`      |
| gutter-sm   | 8px   | `2`      |
| gutter-md   | 12px  | `3`      |
| gutter-lg   | 16px  | `4`      |
| gutter-xl   | 24px  | `6`      |
| section     | 32px  | `8`      |
| page-margin | 24px  | `6`      |

- Dense panels (file tree, inspector): padding `2`–`3`.
- Modals, settings cards, chat message groups: padding `4`–`6`.
- Each scrollable pane scrolls itself (`overflow-y-auto` on the pane), never the window.

# 5. Elevation

Hierarchy comes from **tonal stepping + 1px `border-outline-variant`**, not shadows. Only floating overlays (for example the first-visit API key modal) use `shadow-overlay` with a `bg-scrim/…` backdrop.

# 6. Shapes

| Element                                   | Class                   |
| ----------------------------------------- | ----------------------- |
| Buttons, inputs, file-tree rows           | `rounded-control` (8px) |
| Chat cards, command-approval, code blocks | `rounded-card` (12px)   |
| Modals, settings panels                   | `rounded-modal` (16px)  |
| Status pills, avatars                     | `rounded-full`          |

# 7. Motion

- Hover/active state change: `transition-colors duration-100 ease-out`.
- Modal / drawer enter: `duration-220 ease-surface-enter`; exit: `duration-150 ease-surface-exit`.
- Nothing loops or pulses unless an agent response is actively streaming.

```tsx
// Streaming cursor: the only allowed looping animation
<span className="animate-pulse text-secondary" aria-label="Đang tạo phản hồi">
    ▍
</span>
```

# 8. Components and Sticker Sheets

Canonical HTML for each component lives in `.agent/skills/design-system/components/`. **Read the matching file before building or restyling a component of that type.**

| Sticker sheet      | Variants                                                                 | Build with (React)                         |
| ------------------ | ------------------------------------------------------------------------ | ------------------------------------------ |
| `button.html`      | `button-primary`, `button-icon`, `button-with-icon`                      | `components/ui/button.tsx` (cva variants)  |
| `card.html`        | `card-elevated`, `card-action`, `card-interactive`, `card-interactive-2` | `components/ui/card.tsx`                   |
| `input-field.html` | `input-field-text`, `input-field-icon`                                   | `components/ui/input.tsx`                  |
| `modal.html`       | `modal-standard`, `modal-alert`, `modal-drawer`                          | `dialog`, `alert-dialog`, `sheet` (shadcn) |
| `typography.html`  | `typography-display`, `typography-body`, `typography-label`              | Typography tokens (section 3)              |

Converting a sticker sheet to a component:

1. Read the HTML and find the `<!-- COMPONENT: name -->` block.
2. Map every style to the tokens in this file (no raw values).
3. Implement in `components/ui/` as a **styled part** + `cva` variants (see `component-development` skill).
4. After `npx shadcn@latest add <name>`, **always** review the generated file against the sticker sheet and replace shadcn defaults (for example shadcn `secondary` is teal here, use `secondary-container` / `on-secondary-container` for mint accents).
5. Reuse existing variants before adding new ones.

# 9. Voice and Content

- Tone: concise, technical, reassuring, like a capable pair-programmer.
- Interface copy is **Vietnamese**, keeping standard English developer terms: `Session`, `Workspace`, `API Key`, `Approve`, `Diff`, `Terminal`.
- Action labels are specific verb phrases: `Lưu API Key`, `Chấp nhận lệnh`, `Từ chối`, `Tạo Session mới`. Never generic `OK` / `Submit`.
- Error messages say what happened and what to do next: `Không kết nối được NVIDIA API. Kiểm tra mạng rồi thử lại.`
- Keep UI strings in one place per feature (`<feature>.constants.ts`) so they stay consistent and translatable.

# 10. Icons and Toasts

- Icons: `lucide-react`, `size-4` inline, `size-5` in headers. Decorative: `aria-hidden`. Icon-only buttons need `aria-label` (Vietnamese).
- Toasts: `sonner`, mounted once in `app/providers`. Success and error toasts only for real outcomes.

```tsx
// app/providers/AppProviders.tsx
import { Toaster } from 'sonner'

export function AppProviders({ children }: { children: React.ReactNode }) {
    return (
        <>
            {children}
            <Toaster position="bottom-right" />
        </>
    )
}
```

# 11. Checklist

- [ ] Only MintCode tokens (no hex, no arbitrary values like `w-[137px]` without reason)
- [ ] Manrope for UI, Geist Mono for code/paths/keys, `tabular-nums` on numbers
- [ ] Correct radius per element type
- [ ] Depth via tonal stepping + hairline, shadow only on floating overlays
- [ ] Status colors used only for status
- [ ] Hover/active 100ms, surfaces 220ms/150ms, no decorative animation
- [ ] Read the matching sticker sheet first
- [ ] Vietnamese copy with specific action labels
- [ ] Visible focus state, `aria-label` on icon-only buttons
