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
vitest → traceability → bench → react-doctor, Node 22); a red run blocks nothing automatically yet, but do
not push over one. **Since task 1.0b there is a second job, `e2e` (`needs: verify`)**: Playwright 1.66.1
drives `apps/web/e2e/*.spec.ts` in headless Chromium against servers it starts itself on ports **4100/3100**
with `LLM_PROVIDER=fake` and `reuseExistingServer: false` — never the development ports, so a suite run can
never reach a real-keyed provider. Run it with `pnpm test:e2e`; it rebuilds `apps/web/.next` pointed at
:4100, so run an ordinary `pnpm build` afterwards before using a dev server.
Because the remote is public, **nothing secret may enter the tree or the history** — the history was verified
clean before publication and must stay that way. pnpm workspaces; LLM, voice and content-safety vendors live behind provider seams (`providers/<capability>/<vendor>/`, core imports `base`+`registry` only — this now includes a **web-side** seam at `apps/web/src/providers/{stt,tts}/`). `REQUIREMENTS.md` is the requirement contract and is owned by this session's Phase-1a task 1.13. Phase 1a introduces `VISUAL_FORMAT` and `EVENTS_LEGACY` kill switches; `step_visual*` and `ANSWER_VISUAL_INDEX` are deprecated in favour of `board_item` keyed by `visualId` and are retired in Phase 1b.

**Task 1.7 (in progress, seven commits) changes two things that will look like a regression from
outside.** (1) `BoardItemSchema.style` and `LessonStepSchema.style` become **required on output**,
so every hand-built `LessonStep` literal in the tree must carry one — that is 37 literals across 26
files, including `apps/api/src/test/fixtures.ts`, `providers/llm/fake/cannedTeacher.ts` and several
route and SSE tests. Typecheck forces all of them; the change is mechanical and lands as **one green
commit**, never a red intermediate. (2) A new route `POST /v1/lessons/:id/steps/:index/restyle`
redraws a picture in a different style. It deliberately emits the **source** origin (`plan`/`talk`)
and a **freshly minted `visualId`**, not `origin:"restyle"` — `reducer.board.ts:5-8,31-40` files every
non-`talk` origin onto `visuals[stepIndex]`, so an emitted `restyle` would blank a step's good
picture, and `reducer.board.ts:16-19` would set `repaired:true` and burn the one repair budget. Do
not "fix" that by emitting `restyle`; the reason is in `scratchpad/PLAN-1.7.md` §2.2b.

**Will look like a regression but is not (`9ae2c1b`, task 1.5):** `cleanText` no longer strips HTML. `<` and
`>` now survive validation as ordinary text, so a topic, caption or narration can contain `<script>` and it
will be rendered — as inert text in a React text node. This is deliberate: no tag-name regex can both keep
`x<y और y>z` and remove `<x onmouseover=…>`, and the repeated strip it replaced _manufactured_ a working
`<img onerror>` out of harmless bracket noise by its fifth pass. Markup is neutralised at the prompt boundary
instead, by `plain()`/`fence()` in `apps/api/src/services/teacher/prompts/shared.ts`, enforced over every
builder and field by `prompts/fencing.test.ts` — which also fails on a **new** unwrapped `${…}` in that
directory, so add one and the suite will tell you. **Do not re-add a strip to `cleanText`**; see
`.claude/rules/validation.md`. Two related changes: bounds are counted in graphemes (`Intl.Segmenter`), not
code points, and `boundedText` uses `superRefine` so length errors keep reporting `too_small`/`too_big`
rather than Zod's generic `custom`.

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
