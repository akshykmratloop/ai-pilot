# Aria — an AI teacher that draws while it explains

Aria takes any topic and teaches it as a live blackboard class: it plans the lesson, narrates it aloud,
and draws a fresh 2D or 3D picture for every step while it talks. It is built for children and students,
so the explanations are short, the pictures carry the meaning, and the student can interrupt and ask.

This is work in progress. See [Current state](#current-state) for what actually works today.

## How it works

```
topic ──▶ planner model ──▶ lesson plan (ordered steps, each with narration + a brief for its picture)
                                 │
                                 ├──▶ visual model, one call per step ──▶ HTML/SVG/canvas/three.js
                                 │                                        drawn in a sandboxed iframe
                                 └──▶ tutor model ───────────────────────▶ answers to raised hands
```

The browser receives the whole class as one Server-Sent Events stream, so the board starts filling in
before the lesson has finished being planned. Generated pictures only ever run inside
`<iframe sandbox="allow-scripts">` with a Content-Security-Policy and never `allow-same-origin`, so a
model-written script cannot reach the page, the network, or cookies.

## Stack

| Package             | What it is                                                                     |
| ------------------- | ------------------------------------------------------------------------------ |
| `packages/protocol` | Zod schemas shared by both ends — the single source of truth for every payload |
| `apps/api`          | Fastify 5, SSE streaming, the model provider seam                              |
| `apps/web`          | Next.js App Router, React 19, Tailwind v4, the blackboard and its sandbox      |

Model roles are configuration, never hardcoded: `PLANNER_MODEL` plans and answers hard follow-ups,
`VISUAL_MODEL` draws, `TUTOR_MODEL` answers quick questions.

## Running it

Requires Node 22+ and pnpm 12.

```bash
pnpm install

cp .env.example apps/api/.env          # then add your ANTHROPIC_API_KEY
cp apps/web/.env.example apps/web/.env # defaults are fine for local work

pnpm dev:api                           # http://localhost:4000
pnpm dev:web                           # http://localhost:3000
```

Without an API key the server still starts: the provider registers as unavailable and lesson routes
answer `503` instead of crashing. To run the UI with no key and no spend, set `LLM_PROVIDER=fake`.

```bash
pnpm typecheck && pnpm lint && pnpm test && pnpm format:check
```

### Keeping lessons across a restart

A lesson lives in the API's memory. Set `LESSON_STORE_PATH` and it is written to disk as well, so a
restart does not end a class that is under way and a browser reload does not buy a second one.

```bash
LESSON_STORE_PATH=/var/lib/aria/lessons   # or D:\aria-lessons on Windows
```

- **Unset is the default, and nothing is written.** The directory holds lesson text, and the topic is
  the student's own words, so no clone of this repository starts storing it without being asked.
- **Point it outside a synced folder.** Under OneDrive or Dropbox a rename over an existing file can
  fail while the sync client holds it. The store warns and carries on, but the class then has no copy
  on disk. If you do keep it in the repository during development, use `.lessons/`, which is ignored.
- **Memory grows either way.** A lesson now keeps its pictures so a reload can put them back, and a
  picture is an HTML document of up to 120,000 characters. Worst case is about 1.4 MB per lesson
  against about 10 KB before, so the `MAX_LESSONS` default of 500 is roughly 700 MB of resident memory
  in the worst case and about 480 MB at a realistic eight pictures. Lower `MAX_LESSONS` if that is
  more than the deployment has; it is deliberately unchanged here.

## Current state

Measured over 9 real lessons and 41 steps, then partly fixed. Honest numbers, not targets:

|                              | Then                             | Now                                          |
| ---------------------------- | -------------------------------- | -------------------------------------------- |
| Board shows anything         | after the first picture, 45–70 s | first frame, before any model call           |
| Narration starts             | up to 10 s after the step        | as soon as the step has words                |
| Lessons that died mid-stream | 2 of 9                           | 0 — typed retry, backoff, model fallback     |
| Steps with a blank board     | ~7 %                             | lint false positive fixed; being re-measured |
| A stalled stream             | shimmered forever                | heartbeat + idle watchdog, ends honestly     |

Still being worked on, in order: a measurement harness so these numbers stop being anecdotes, a
streaming planner so the first picture arrives in seconds, Hindi and English end to end, 35 selectable
visual styles, live voice conversation, hand-drawn and uploaded input, and a new interface.

Known gaps: picture quality is weak at small sizes, the three.js path has never run end to end against a
real model, and narration has not been verified by ear on every voice.

## Documentation

| File                                 | What is in it                                               |
| ------------------------------------ | ----------------------------------------------------------- |
| [`REQUIREMENTS.md`](REQUIREMENTS.md) | Every requirement, numbered, in the owner's own words       |
| [`PLAN.md`](PLAN.md)                 | Architecture and the decisions log                          |
| [`TASKS.md`](TASKS.md)               | The task ledger: status and the commit that closed each one |
| [`CLAUDE.md`](CLAUDE.md)             | Working rules for this repo                                 |
| [`.claude/rules/`](.claude/rules)    | The rules in detail, one file per area                      |

## License

No license yet — all rights reserved.
