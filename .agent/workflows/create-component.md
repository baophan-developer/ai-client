---
description: Step by step workflow to create a new React component (styled parts + documentation comments)
---

# Workflow: Create a Component

Read first: `skills/component-development/SKILL.md`, `skills/design-system/SKILL.md`.

1. **Search for reuse**: check `components/ui`, `components/common` and the feature folder. Reuse or extend before creating.
2. **Decide the location**: shared UI primitive, layout, common (2+ features) or feature-specific.
3. **Read the sticker sheet** in `skills/design-system/components/` if a matching type exists (button, card, input, modal, typography).
4. **Define the contract**: props interface (each prop documented), variants, states (loading, empty, error), accessibility needs.
5. **Plan the logic**: if the component has state, effects, handlers, a form, store access or service calls, create `use<ComponentName>` (or `use<Name>Form` with `Controlled*` fields for forms) **first**. See `component-development` section 6 and `react-development` section 6. The component only calls the hook.
6. **Split into styled parts**: list the elements (Container, Avatar, Bubble...) that carry classes. Each becomes a small named part above the main component.
7. **Implement**, in this order inside the file:
    1. imports
    2. `interface <Name>Props` with `/** */` per prop
    3. `// Styled parts` (one-line comment each, `cn()` + design tokens, `cva` for variants)
    4. JSDoc block (chức năng chính, tính năng, cách dùng `@example`)
    5. main component: calls the hook + composes parts, **no class strings, no logic**
8. **Export** from the feature's `index.ts` only if it is part of the feature's public API.
9. **Test**: render, interaction, states.
10. **Verify**: `tsc --noEmit`, lint, tests.
11. **Report**: files created/modified, decisions, checks run, limitations.

## Quick template

````tsx
import type { ComponentProps } from 'react'
import { cn } from '@/shared/utils/cn'

interface ExampleProps {
    /** Mô tả prop. */
    title: string
    /** Class bổ sung cho phần tử ngoài cùng. */
    className?: string
}

// ─────────────────────────── Styled parts ───────────────────────────

/** Khung ngoài của Example. */
const Container = ({ className, ...props }: ComponentProps<'div'>) => (
    <div
        className={cn(
            'flex items-center gap-2 rounded-card border border-outline-variant p-4',
            className
        )}
        {...props}
    />
)

/** Tiêu đề. */
const Title = (props: ComponentProps<'h3'>) => (
    <h3 className="text-title-md text-on-surface" {...props} />
)

// ─────────────────────────── Component ───────────────────────────

/**
 * Example
 *
 * Chức năng chính: <mô tả>.
 *
 * Tính năng:
 * - <tính năng>
 *
 * Cách dùng:
 * @example
 * ```tsx
 * <Example title="Xin chào" />
 * ```
 */
export function Example({ title, className }: ExampleProps) {
    return (
        <Container className={className}>
            <Title>{title}</Title>
        </Container>
    )
}
````
