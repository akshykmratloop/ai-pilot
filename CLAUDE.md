# AI Pilot — project instructions

Extends `~/.claude/CLAUDE.md` (global discipline system). Read `SHARED_PLAN.md`, `TASKS.md`, `PLAN.md` at session start.

**Product:** an AI teacher that explains any topic with live 2D/3D visuals, narrated and interactive, for children and students.

**Stack:** pnpm monorepo · `packages/protocol` (Zod, shared) · `apps/api` (Fastify + Zod, SSE) · `apps/web` (Next.js App Router, Tailwind).

**Model roles (env config, never hardcoded):** `PLANNER_MODEL` = Fable (lesson plans, hard follow-ups) · `VISUAL_MODEL` / `TUTOR_MODEL` = Haiku (fast visuals, quick answers).

**Hard rules for this repo**

- LLM and TTS vendors live only in `providers/<capability>/<vendor>/`; core imports `base` + `registry` only.
- LLM-generated HTML runs only in `<iframe sandbox="allow-scripts" srcdoc>` with a CSP; never `allow-same-origin`.
- Secrets live only in `apps/api/.env` (gitignored). Never print or commit them.
- Loading skeletons via `boneyard-js` only. App shell never scrolls the window.
- Rules detail: `.claude/rules/*.md`.
