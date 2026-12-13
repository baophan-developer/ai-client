# AI Agent Project Instructions

> AI Agents MUST read this file first, then read the specific files in `.agent/` relevant to the task.

# 1. Project Overview

**NVIDIA AI Agent** is a desktop AI chat application built with Electron, React.js and TypeScript.

- Integrates NVIDIA AI models through the NVIDIA API (users provide their own API key).
- Streaming chat responses, multiple chat sessions, local JSON persistence.
- Modular architecture, prepared for future AI Agent capabilities.

## Goals

- Cross-platform desktop AI chat application.
- Secure NVIDIA API credential management.
- Streaming responses, multi-session management, local JSON persistence.
- Clean, consistent UI and a maintainable codebase.

## Future goals (DO NOT implement unless explicitly requested)

AI Agent Runtime, Tool Calling, Tool Registry, Multi-Agent workflows, Multiple AI Providers, MCP, RAG, Project Context Management, Reusable Agent Skills.

# 2. Technology Stack

| Area              | Technology                                                                      |
| ----------------- | ------------------------------------------------------------------------------- |
| Runtime           | Electron                                                                        |
| UI                | React.js, TypeScript, Tailwind CSS                                              |
| HTTP              | Axios (Main Process only)                                                       |
| State / Routing   | Zustand, React Router DOM                                                       |
| Forms             | React Hook Form, Zod, @hookform/resolvers                                       |
| Design system     | shadcn/ui, lucide-react, sonner, clsx, tailwind-merge, class-variance-authority |
| Message rendering | react-markdown, remark-gfm, rehype-sanitize, shiki, remark-math, rehype-katex   |
| Utilities         | uuid                                                                            |

# 3. Instruction Index

Read the files relevant to your task **before** writing code.

| File                                           | Read when                                                             |
| ---------------------------------------------- | --------------------------------------------------------------------- |
| `.agent/rules/architecture.md`                 | Always. Layers, directories, dependency direction.                    |
| `.agent/rules/coding-conventions.md`           | Always. Naming, TypeScript, error handling.                           |
| `.agent/rules/security.md`                     | Touching Electron, IPC, preload, credentials.                         |
| `.agent/rules/testing.md`                      | Adding or changing any logic.                                         |
| `.agent/skills/react-development/SKILL.md`     | Hooks, stores, services, utils, validators, forms.                    |
| `.agent/skills/component-development/SKILL.md` | Creating or changing React components (styled parts + JSDoc).         |
| `.agent/skills/design-system/SKILL.md`         | Styling: MintCode tokens, typography, shapes, motion, sticker sheets. |
| `.agent/skills/ai-integration/SKILL.md`        | NVIDIA API, streaming, IPC, preload, providers.                       |
| `.agent/workflows/create-feature.md`           | Building a new feature end to end.                                    |
| `.agent/workflows/create-component.md`         | Building a new component.                                             |
| `.agent/workflows/code-review.md`              | Reviewing code or self-reviewing before reporting.                    |

# 4. Development Workflow

1. **Understand**: read this file and the relevant instruction files; inspect the existing code.
2. **Analyze**: find files to change, reusable code, side effects, security concerns, and which Electron process owns the operation.
3. **Plan**: concise plan, list of files to create/modify, new dependencies (if any).
4. **Implement**: follow architecture and conventions, keep changes focused.
5. **Verify**: run tests, `tsc --noEmit`, lint. Report what could not be run.
6. **Report**: summary, files changed, key decisions, checks performed, known limitations.

# 5. Important Constraints

AI Agents MUST NOT:

- Rewrite the architecture or change the tech stack without approval.
- Install unnecessary dependencies or duplicate existing components/services.
- Move files across architectural boundaries without a clear reason.
- Store API credentials in plain text or expose them to the Renderer.
- Expose Node.js APIs to the Renderer, bypass IPC validation, or weaken Electron security settings.
- Introduce unrelated changes while implementing a feature.
- Claim a feature exists when it is not implemented, or claim tests passed without running them.

When requirements are unclear, ask for clarification instead of assuming anything that affects architecture or security.

# 6. Source of Truth (priority)

1. Explicit user instructions in the current task.
2. Specific instruction files in `.agent/` relevant to the task.
3. This `AGENT.md`.
4. Existing implementation and repository conventions.
5. General engineering best practices.

If two instructions conflict, or existing code conflicts with the documented architecture, explain the conflict and propose a safe resolution. Do not silently rewrite.
