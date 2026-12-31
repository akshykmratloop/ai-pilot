# TASKS.md — Ledger

| Status  | Task                                                                             | Commit  |
| ------- | -------------------------------------------------------------------------------- | ------- |
| ✅ DONE | Register session in SHARED_PLAN.md                                               | b139429 |
| ✅ DONE | M0 Bootstrap: workspace config, docs, rules, husky, lint-staged                  | 79821ed |
| ✅ DONE | M1 `packages/protocol`: Zod lesson + SSE schemas                                 | 812b118 |
| ✅ DONE | M2a/b API: config, LLM provider seam, Anthropic + fake providers, contract tests | edbf315 |
| ✅ DONE | M2c API: planner, visual generator + lint, tutor reply, moderation, lesson store | 81b9033 |
| ✅ DONE | M3-0 Web workspace scaffold + voice/classroom/blackboard contracts               | c6900a0 |
| ✅ DONE | Workspace dependency install + lockfile                                          | 7180b91 |
| ✅ DONE | M2d API: routes (`/v1/lessons`, questions, `/health`, `/ready`), SSE, rate limit | 5b98262 |
| ✅ DONE | M3b Web: Blackboard sandbox iframe + visual runtime                              | 78bcbdc |
| ✅ DONE | M3c Web: TTS/STT provider seam (Web Speech default)                              | 549aea7 |
| ✅ DONE | M3a Web: design system, app shell, topic launcher UI                             | 5ee9a0e |
| ✅ DONE | M3d Web: SSE client, API errors, classroom state machine + hook                  | a50c18c |
| ✅ DONE | M3e Web: classroom screen (teacher panel, step rail, chat, controls, player)     | aea32f1 |
| ✅ DONE | Viewport containment: app shell never scrolls the window                         | 6039fb1 |
| ✅ DONE | Boneyard skeleton: `bones` is a manual script (needs live server), not prebuild  | 27a6069 |
| ✅ DONE | Refactor: split oversized tests/provider to stay under 200 lines                 | c6eb9eb |
| ✅ DONE | M4a API: `POST /v1/lessons/:id/steps/:index/repair` runtime visual repair        | 6aa068a |
| ✅ DONE | M4b Web: redraw a crashed picture once, then fall back to narration              | 1cbb31a |
| ✅ DONE | Style: chat dock room in the classroom layout                                    | c32a6fb |
| ✅ DONE | M4c Hardening: prod build green, react-doctor 88/100 (0 errors), home a11y/perf  | 92e3dad |

---

## Aria v2 — `REQUIREMENTS.md` is the contract

Plan approved 2026-12-31 (requirement book + Fable plan scored 92.5% by four adversarial
scorers and a completeness critic, residual gaps closed in Part 4 of the plan file).
Legend: **F** a fast model implements from the spec · **A** architect designs/reviews.

### Phase 1a — infrastructure, measurement, no-engine speed wins, language, pacing, quality floor

| Status  | Task                                                                                         | Reqs               | Commit  |
| ------- | -------------------------------------------------------------------------------------------- | ------------------ | ------- |
| 🔄 WIP  | Baseline measurement lab (paid, capped): TTFT/tok-s, Hindi token ratio, HTML tokens          | B2, B3, K2         | —       |
| ⬜ TODO | 1.0 ClassroomScreen decomposition into hooks + `StageFrame` (all ≤ 150 lines)                | J5, I5             | —       |
| 🔄 WIP  | 1.0b Execution infra: remote + CI done (`b891eca`); traceability gate + Playwright pending   | J4, J5, K10        | b891eca |
| ⬜ TODO | 1.0c Design tokens single source, fonts + Kalam check, `RoomShell` route, bones              | I1, I4, C3         | —       |
| ✅ DONE | 1.1 Harness: counting, budget guard, server timing, client marks, scripted provider, bench   | B2, B3, K2         | 8a674cd |
| ✅ DONE | 1.1c `LLM_PROVIDER=fake` serves a real lesson (canned answers, not `{}`)                     | K2                 | d3114c2 |
| ✅ DONE | 1.2a Retry/re-ask policy, lint false positive, empty-key crash                               | G5, K1, K3, K6     | 26b6463 |
| ✅ DONE | 1.2b SSE heartbeat, idle watchdog, ended-without-done, parser double-emit fix                | K7                 | 562637d |
| ✅ DONE | 1.2c Model swap (Haiku 5.5 / Fable 5.2), reasoning effort, concurrency, per-route limiter    | B2                 | 95632ca |
| ✅ DONE | 1.3 Deterministic instant board (`plan_started`, title card, drop the 10 s gate)             | B1, B6             | dad8717 |
| ⬜ TODO | 1.3b Board-item data model + event migration (`visualId`, `board_item*`)                     | B6, G5, K5, K8     | —       |
| ✅ DONE | 1.4a `stream()` on the provider seam (9 impls), retried only before the first delta          | B3, G5             | 5d1474f |
| ✅ DONE | 1.4b Opener tier owns step 0, emitted as `plan_step` with its picture raced ahead of plan    | B2, B4, K2         | dc6641e |
| ✅ DONE | 1.4c NDJSON planner, interleaved picture start, reduced plan, step-0 hedge, timing redefined | B2, B3, G5, K1, K2 | 6d12f3f |
| ✅ DONE | 1.4d `MODEL_FALLBACK`: `attempt` on the seam, one extra hop after the retries, no backoff    | G5, K1             | 03c7814 |
| ✅ DONE | 1.5 Sanitizer: invisible classes, grapheme bounds, brackets kept as text (no tag strip)      | C2, C3, G1         | 9ae2c1b |
| ⬜ TODO | 1.6 Language end to end: registries, Hindi prompts, i18n, mid-class switch, glossary         | C1–C5, A6, G4      | —       |
| 🔄 WIP  | 1.7 Style catalog done (`6673b6d`); picker UI + planner Auto wiring pending                  | E1–E3, E5          | 6673b6d |
| ⬜ TODO | 1.7b 35 static SVG thumbnails + `/style-sheet` contact route                                 | E1, I5             | —       |
| ⬜ TODO | 1.7c HTML-path picture-quality floor + prompt compaction                                     | K4, B2, C3         | —       |
| ⬜ TODO | 1.10 Pacing, sequential TTS, word-anchored cues, tiered captions, audio unlock               | D1–D6, B6          | —       |
| ⬜ TODO | 1.12 Persistence + resume (file-backed lesson store)                                         | K8, B2             | —       |
| 🔄 WIP  | 1.13 Repo hygiene: README + `.env.example` done (`04eabcf`); react-doctor 0 warn, scores     | K9, K10, J1, J4    | 04eabcf |
| ⬜ TODO | 1.19 Owner review 1a (2 en + 2 hi lessons, contact sheet, language switch)                   | L1, J4             | —       |

### Later phases (expanded when the phase starts)

| Status  | Phase                                                                   | Reqs       |
| ------- | ----------------------------------------------------------------------- | ---------- |
| ⬜ TODO | 1b SceneScript engine (gated) + layout families + accuracy layers L1–L4 | B3, E4, G1 |
| ⬜ TODO | 2a Talk mode: voice seam, talk route, duplex ladder, barge-in, vendors  | A1–A8      |
| ⬜ TODO | 2b Interaction: Board Kit 3D, command protocol, zoom ladder, golden set | F1–F6, B5  |
| ⬜ TODO | 3 Draw + file upload (vision seam, sketch route, uploads, safety)       | H1–H7, G2  |
| ⬜ TODO | 4 New UI "Slate & Spark" + retire the replaced UI                       | I1–I6      |

### Deferred with a reason, not forgotten

| Deferred to | What, and why it cannot land yet                                                                                                                                                                                |
| ----------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1.7         | **Prompt-cache pre-warm of the style-catalog prefix** (§3.3). The catalog is in no prompt until 1.7 wires it, so a pre-warm today would warm nothing.                                                           |
| 1.7c        | **"Fan-out awaits the opener-scene first token"** (§3.3). No `cache_control` exists anywhere in `apps/api/src` today, so there is no cache entry to protect and gating the fan-out would be pure added latency. |
| 1.11        | **A step-0 picture that fails FAST does not hedge.** The 1.4c hedge is a 6 s slowness race, so a quick failure gives a fallback card without a second attempt. Repair and fallback policy is 1.11's subject.    |

### Carried over from v1

| Status  | Task                                                                             | Commit     |
| ------- | -------------------------------------------------------------------------------- | ---------- |
| ⬜ TODO | react-doctor warnings: ClassroomScreen complexity, tts provider loop, Blackboard | → 1.0/1.13 |
| ⬜ TODO | Time-to-first-visual: playback starts when step 0 resolves; Fable plan dominates | → 1.1–1.4  |
| ✅ DONE | GitHub remote: public at `akshykmratloop/ai-pilot`, CI green on the runner       | b891eca    |
