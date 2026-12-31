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
| **Session No.** | S28                                               |
| **Branch**      | `main`                                            |
| **Worktree**    | `C:\Users\akshy\OneDrive\Desktop\Akshay\ai pilot` |
| **Base commit** | `(initial)`                                       |
| **Started**     | `2026-12-31`                                      |
| **Status**      | 🔄 In Progress                                    |

**Goal:** Aria v2 — talk mode, Hindi/English, 35 visual styles, interactive 3D and semantic zoom, hand-drawing and file input, accuracy layers, and a new immersive UI. Delivered in four phases against `REQUIREMENTS.md`. The v1 MVP (plan → visual → narrate → ask) is done and shipped on `main`.

**CLAIMED PATHS:**

```
apps/**
packages/**
.claude/rules/**
.husky/**
.github/**
scripts/**
docs/**
eval/**
```

**Things another session should know:** the repo now has a **public** remote at
`https://github.com/akshykmratloop/ai-pilot` (`origin`, branch `main`) — as of 2026-12-31 there was none, so
any session holding unpushed local commits should rebase onto `origin/main` rather than assume it is alone.
CI runs on every push (`.github/workflows/ci.yml`: frozen lockfile → typecheck → lint → format → build →
vitest → react-doctor, Node 22); a red run blocks nothing automatically yet, but do not push over one.
Because the remote is public, **nothing secret may enter the tree or the history** — the history was verified
clean before publication and must stay that way. pnpm workspaces; LLM, voice and content-safety vendors live behind provider seams (`providers/<capability>/<vendor>/`, core imports `base`+`registry` only — this now includes a **web-side** seam at `apps/web/src/providers/{stt,tts}/`). `REQUIREMENTS.md` is the requirement contract and is owned by this session's Phase-1a task 1.13. Phase 1a introduces `VISUAL_FORMAT` and `EVENTS_LEGACY` kill switches; `step_visual*` and `ANSWER_VISUAL_INDEX` are deprecated in favour of `board_item` keyed by `visualId` and are retired in Phase 1b.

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
