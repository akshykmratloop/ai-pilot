# SHARED_PLAN.md — Multi-Session Coordination Brain

> Single source of truth for concurrent AI sessions and git branches in this repo.
> Protocol: read first → conflict-check → register before editing → update as you go → release on done.
> Companions: `TASKS.md` (ledger) · `PLAN.md` (architecture).

---

# Active Sessions

### 1. MVP bootstrap — AI teacher platform — `main`

| Field           | Value                                             |
| --------------- | ------------------------------------------------- |
| **Session ID**  | `8e25dfbe-809d-4fcc-b7f6-bcc7f01399ce`            |
| **Branch**      | `main`                                            |
| **Worktree**    | `C:\Users\akshy\OneDrive\Desktop\Akshay\ai pilot` |
| **Base commit** | `(initial)`                                       |
| **Started**     | `2026-12-31`                                      |
| **Status**      | 🔄 In Progress                                    |

**Goal:** Build the MVP of an AI teacher that explains any topic with live 2D/3D visuals (Next.js web + Fastify API + shared Zod protocol).

**CLAIMED PATHS:**

```
apps/**
packages/**
.claude/rules/**
.husky/**
```

**Things another session should know:** greenfield repo; pnpm workspaces; LLM and TTS vendors live behind provider seams.

---

# Path Ownership Map

| Path        | Owner     | Free to claim? |
| ----------- | --------- | -------------- |
| `apps/`     | session 1 | ❌ No          |
| `packages/` | session 1 | ❌ No          |

---

# Completed & Released

_None yet._

---

# Cross-Session Hard Rules

- Never run `prisma db push`; never skip hooks; never commit `.env*`.
- Vendor SDK imports (Anthropic, TTS, etc.) live only inside their `providers/<capability>/<vendor>/` folder.
- Source files ≤ 200 lines.
