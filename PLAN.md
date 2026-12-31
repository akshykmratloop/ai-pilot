# PLAN.md — Architecture & Decisions

Full approved plan: see the Context/Architecture sections below (condensed from the planning session).

## Architecture

```
Web (Next.js) ◀──SSE──▶ API (Fastify + Zod)
  Blackboard iframe        Planner (Fable)  → LessonPlan{steps[]}
  Teacher panel + TTS      VisualGen (Haiku) → per-step HTML, parallel
  Chat / raise-hand        Tutor reply (Haiku; "explain deeper" → Fable)
  @aipilot/protocol        LLM provider seam (Anthropic | Fake)
```

Flow: `POST /v1/lessons` → SSE `plan` → `step_visual`×N (as Haiku jobs finish) → `done`.
`POST /v1/lessons/:id/questions` → SSE `answer` (+ optional new `step_visual`).

## Decisions log

| Date       | Decision                                                             | Why                                                            |
| ---------- | -------------------------------------------------------------------- | -------------------------------------------------------------- |
| 2026-12-31 | Stream a JSON lesson protocol; player renders it                     | Pattern proven by whiteboard-ai-tutor; vendor-agnostic         |
| 2026-12-31 | Visuals = LLM-written HTML (SVG/Canvas/three.js) in sandboxed iframe | Real-time (seconds) vs Manim video (minutes)                   |
| 2026-12-31 | Web Speech API for TTS/STT in MVP, vendor adapters stubbed           | Zero keys, zero cost; Cartesia/Deepgram keys exist for Phase 2 |
| 2026-12-31 | No DB in MVP                                                         | Smallest coherent unit; persistence + lesson cache deferred    |

## Open questions

- GitHub remote for push (none yet).
- Target age bands and curriculum (CBSE/ICSE/US) — affects prompts only.
