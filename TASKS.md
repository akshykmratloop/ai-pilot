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

| Status  | Task                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | Reqs               | Commit           |
| ------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------ | ---------------- |
| 🔄 WIP  | Baseline measurement lab (paid, capped): TTFT/tok-s, Hindi token ratio, HTML tokens                                                                                                                                                                                                                                                                                                                                                                                                           | B2, B3, K2         | —                |
| ✅ DONE | 1.0 ClassroomScreen decomposition: typed `StartLessonOptions`/`AskOptions`, `useLessonControls`, `StageFrame` + `ClassroomAside`. Hook stubs **not** written — see D1 below                                                                                                                                                                                                                                                                                                                   | J5, I5             | c1e341a          |
| 🔄 WIP  | 1.0b Execution infra: remote + CI (`b891eca`), traceability gate (`3ac3589`), Playwright L3 + the reload-resume case, the gate reading browser output, axe contrast enabled, V13's live language switch in both directions — which found and fixed a C4 defect (below). **Still owed:** Devanagari fixture (needs 1.8a's chalk face), V3's ordering half (**re-pointed to 1.8a** — unsatisfiable by today's per-visual board, see below), V3's fps half, V6 (35 fixtures, gated on 1.7b/1.8a) | J4, J5, K10        | 13 commits below |
| ✅ DONE | 1.0c Tokens single source + closed-set drift guard, Devanagari faces, a11y baseline, `RoomShell` single route, step-rail bone. Board persistence **not** claimed — owed to 1.3b + 1.8a (§3.2 ¶3).                                                                                                                                                                                                                                                                                             | I1, I4, C3         | a5fa8aa          |
| ✅ DONE | 1.1 Harness: counting, budget guard, server timing, client marks, scripted provider, bench                                                                                                                                                                                                                                                                                                                                                                                                    | B2, B3, K2         | 8a674cd          |
| ✅ DONE | 1.1c `LLM_PROVIDER=fake` serves a real lesson (canned answers, not `{}`)                                                                                                                                                                                                                                                                                                                                                                                                                      | K2                 | d3114c2          |
| ✅ DONE | 1.2a Retry/re-ask policy, lint false positive, empty-key crash                                                                                                                                                                                                                                                                                                                                                                                                                                | G5, K1, K3, K6     | 26b6463          |
| ✅ DONE | 1.2b SSE heartbeat, idle watchdog, ended-without-done, parser double-emit fix                                                                                                                                                                                                                                                                                                                                                                                                                 | K7                 | 562637d          |
| ✅ DONE | 1.2c Model swap (Haiku 5.5 / Fable 5.2), reasoning effort, concurrency, per-route limiter                                                                                                                                                                                                                                                                                                                                                                                                     | B2                 | 95632ca          |
| ✅ DONE | 1.3 Deterministic instant board (`plan_started`, title card, drop the 10 s gate)                                                                                                                                                                                                                                                                                                                                                                                                              | B1, B6             | dad8717          |
| ✅ DONE | 1.3b Board-item data model + event migration (`visualId`, `board_item*`), `origin` replaces the magic index 20 on the wire                                                                                                                                                                                                                                                                                                                                                                    | B6, G5, K5, K8     | 2ebf84f          |
| ✅ DONE | 1.4a `stream()` on the provider seam (9 impls), retried only before the first delta                                                                                                                                                                                                                                                                                                                                                                                                           | B3, G5             | 5d1474f          |
| ✅ DONE | 1.4b Opener tier owns step 0, emitted as `plan_step` with its picture raced ahead of plan                                                                                                                                                                                                                                                                                                                                                                                                     | B2, B4, K2         | dc6641e          |
| ✅ DONE | 1.4c NDJSON planner, interleaved picture start, reduced plan, step-0 hedge, timing redefined                                                                                                                                                                                                                                                                                                                                                                                                  | B2, B3, G5, K1, K2 | 6d12f3f          |
| ✅ DONE | 1.4d `MODEL_FALLBACK`: `attempt` on the seam, one extra hop after the retries, no backoff                                                                                                                                                                                                                                                                                                                                                                                                     | G5, K1             | 03c7814          |
| ✅ DONE | 1.5 Sanitizer: invisible classes, grapheme bounds, brackets kept as text (no tag strip)                                                                                                                                                                                                                                                                                                                                                                                                       | C2, C3, G1         | 9ae2c1b          |
| ✅ DONE | 1.6 Language end to end: registries, Hindi prompts, i18n, mid-class switch, glossary                                                                                                                                                                                                                                                                                                                                                                                                          | C1–C5, A6, G4      | 9 commits below  |
| ✅ DONE | 1.7 Style catalog, picker, planner Auto, per-step style, live restyle (7 commits below)                                                                                                                                                                                                                                                                                                                                                                                                       | E1–E3, E5          | 7 commits below  |
| 🔄 WIP  | 1.7b 35 thumbnails + `/style-sheet` built; acceptance is the owner reviewing the sheet                                                                                                                                                                                                                                                                                                                                                                                                        | E1, I5             | 5fd5d8d          |
| ✅ DONE | 1.7c Picture-quality floor, per-kind budgets, in-frame audit (commits 6–7 below)                                                                                                                                                                                                                                                                                                                                                                                                              | K4, B2, C3         | b87e7d9 b10f520  |
| ✅ DONE | 1.10 Pacing, sequential TTS, word-anchored cues, tiered captions, audio unlock, `pacingCheck`                                                                                                                                                                                                                                                                                                                                                                                                 | D1–D6, B6          | 7 commits below  |
| ✅ DONE | 1.12 Persistence + resume: the store keeps pictures, `GET /v1/lessons/:id` replays, an opt-in file store, the browser resumes (3 commits below)                                                                                                                                                                                                                                                                                                                                               | K8, B2             | 3 commits below  |
| ✅ DONE | 1.13 Repo hygiene: README, `.env.example`, `REQUIREMENTS.md`, **react-doctor 100/100**, plan scores, manual checks                                                                                                                                                                                                                                                                                                                                                                            | K9, K10, J1, J4    | 4 commits below  |
| ⬜ TODO | 1.19 Owner review 1a (2 en + 2 hi lessons, contact sheet, language switch)                                                                                                                                                                                                                                                                                                                                                                                                                    | L1, J4             | —                |

### Task 1.3b — the six deviations from §3.8, and what 1.9 inherits

plan-review 64 → 87 → **92 PASS**; owner-proxy **91**. Commits `124d036` `568d4f3` `35740a9`
`2ebf84f`, CI green on each. Tests 822 → 860 (protocol 72 · api 362 · web 426).

| #   | Deviation from the approved §3.8 text                                | Why                                                                                                                                                                                                                                                                                             |
| --- | -------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D1  | `board_item_delta` and `SceneSchema`/`scene.ts` deferred to **1.8a** | Nothing can emit a delta: `visualGenerator.ts` uses `generateText`, not `stream`, and deltas carry SceneScript lines that arrive with the engine. A schema with no producer, consumer or test is what 1.4c deleted `planLesson` to avoid.                                                       |
| D2  | `EVENTS_LEGACY: z.enum(["off","on"]).default("off")`, not `=1`       | No boolean env flag exists in this app; `MODEL_METRICS` is the precedent. Rollback is `git revert`, not the flag — after the switchover nothing reads the old names.                                                                                                                            |
| D3  | `MAX_STEP_INDEX` added now                                           | `marks.ts` derived its upper bound from the sentinel and 1.9's file list omits that file, so retiring the sentinel would have silently dropped the bound.                                                                                                                                       |
| D4  | Client state stays keyed by step index; `visualId` rides on the slot | "Reducer keyed by `visualId`" read literally breaks two real index joins (`ClassroomScreen` `visuals[currentStep]`, `StepRail`'s rail join). What the id is FOR — repair, hedging, persistence, patching — works carried on the slot.                                                           |
| D5  | `origin` added to `board_item_failed` **and** to the repair request  | §3.8 gives the failure only `{visualId, stepIndex, reason}`, which is not routable: a failed answer-picture could not be told from a failure of the step it sits after, and would have blanked that step's good picture. Also removes the last sentinel uses in `repairService.ts`.             |
| D6  | The answer's perf-mark scope keeps the sentinel, client-side         | `usePlayer.ts:56-58` marks under `step:20` on purpose ("or … a permanent half-pair"), and `markQuery.ts` pairs first-wins per scope — moving it into a plan step's scope would close THAT step's pair with a bogus delta. The magic number leaves the **wire**, which is the goal that matters. |

**Surviving `ANSWER_VISUAL_INDEX` importers — a 1.9 input, because the approved 1.9 file list omits
them:** `apps/api/src/services/legacyEvents.ts` (deliberate: the sentinel lives exactly where
backward compatibility is produced, and remaps a talk item's legacy twin back onto index 20 so an old
client still routes it) · `apps/api/src/services/questionService.ts` (an answer's `stepIndex` rides
the reserved index for one release so the legacy twin and the client's repair URL line up) ·
`apps/web/src/lib/perf/marks.ts` + `marks.test.ts` and `apps/web/src/components/classroom/usePlayer.ts`

- `ClassroomScreen.tsx` (D6's client-local scope label) · `packages/protocol/src/lesson.ts` (the
  definition). 1.9 deletes `legacyEvents.ts` and the flag together.

**Found during execution, not in the plan:** the repair request's new fields are NOT additive —
required `visualId`/`origin` 400 every existing repair call, so they shipped with the switchover, not
with the inert protocol commit. `MAX_STEP_INDEX` had to go at the TOP of `lesson.ts` (the schemas are
built at module load, so a constant below them is in the temporal dead zone). `repairVisualEvents`
was already 77 lines in one function, over the 40-line rule before this task touched it; split out
`stepToRedraw`. And `visual-runtime/Blackboard.tsx` and `components/classroom/StepRail.tsx` needed
**no edit** — both the plan and its reviewer predicted they would stop compiling, but the type flows
in through `BlackboardProps` and the call sites are unchanged.

**Still open, deliberately not taken here:** react-doctor's `no-pass-data-to-parent` warning at
`visual-runtime/Blackboard.tsx:85` was noted in the session ledger as 1.3b's to fix. It is not in the
approved 1.3b row and fixing it is a real refactor of the error-reporting path, so it stays with
**K10** (tasks 1.0b/1.13) rather than being smuggled into a reviewed commit. react-doctor exits 0;
the two warnings are unchanged from before this task.

### Task 1.0 — the two deviations, and what 4.8 now has to delete

plan-review 84 → **96 PASS**; owner-proxy **APPROVE at 92**. Commits `643d8ed` `1434ce6` `c1e341a`,
each independently green with react-doctor before its push. Tests 860 → **881**
(protocol 72 · api 362 · web 447). `c1e341a`'s commit message says "457 web / 891" — that figure is
wrong and the commit is pushed, so it is corrected here rather than amended away.

| #   | Deviation from the approved 1.0 row                                                                                                                                                                                                        | Why                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| D1  | **`useTalkMode`/`useStageZoom`/`useDrawing`/`useUploads` stubs not written.** Each hook arrives with the task that first calls it: `useTalkMode` → **2.3**, `useStageZoom` → **2.6**, `useDrawing` → **3.3**, `useUploads` → **3.2 + 3.4** | A hook nobody calls is dead code that still costs a file, a test and a review, and it pre-commits a signature before its caller exists — 1.4c deleted `planLesson` for exactly this, and 1.3b's D1 deferred `scene.ts` on the same ground. Writing four of them to satisfy a file list would be the same mistake four times. The decomposition the row is actually for — the screen under 150 lines with its halves tested — is delivered. |
| D2  | **No `children` / overlay slot on `StageFrame`.** Talk, zoom, draw and upload overlays are added by the tasks that build them                                                                                                              | Same argument as D1, applied to shape instead of code: an unfilled slot is untested JSX whose only consumer is a future task, and nothing today can prove the overlay stacks correctly over the board. `StageFrame`'s root is the grid cell itself, so an overlay task adds a positioned child, not a wrapper — the shell chain stays intact either way.                                                                                   |

**`StageFrame`'s and `ClassroomAside`'s roots ARE the grid cells.** No wrapper element, so the grid at
`ClassroomScreen.tsx` keeps exactly two direct children. The fixed-shell chain is `lg:min-h-0` on each
cell and `lg:min-h-0 lg:flex-1` on the box that shrinks inside it (board box, chat box); all four
classes are asserted in `StageFrame.test.tsx` and `ClassroomAside.test.tsx`. **Those assertions are on
classes, not behaviour** — jsdom performs no layout, so **task 4.7's Playwright
`scrollHeight === innerHeight` check is the real gate** and both test files say so in a comment.

**A 4.8 input, because the approved 4.8 delete list predates these files:** 4.8 removes
`components/classroom/{ClassroomScreen,ControlBar,TeacherPanel,ChatDock,FinishedBanner}.tsx`. It must
now also remove **`StageFrame.tsx`, `StageFrame.test.tsx`, `ClassroomAside.tsx`,
`ClassroomAside.test.tsx`, `useLessonControls.ts`, `useLessonControls.test.ts`,
`ClassroomScreen.effect.test.tsx`** and the `makePlayer` helper in `usePlayer.testkit.ts` — or migrate
them to the Phase-4 components, which is the better reading: `deriveLessonControls` is pure and its
nine tests pin lesson rules (the `!planComplete` clause, 1.3b's D6 mark scope, answer-over-step
precedence) that Phase 4 re-skins rather than repeals. The grep gate in 4.8 must cover the new paths.

**react-doctor, measured.** Before 1.0: score **89**, 2 warnings (`ClassroomScreen` complexity +
`Blackboard.tsx:85`). After commit 2 (`1434ce6`): score **93**, 1 warning. After commit 3 (`c1e341a`):
score **93**, 1 warning — `no-pass-data-to-parent` at `visual-runtime/Blackboard.tsx:85`, unchanged
and still K10's (1.0b/1.13). The complexity warning cleared at **commit 2**, before `StageFrame`
existed: extracting the derivation was the whole fix, and commit 3's justification is therefore the
≤ 95-line target and the 4.3b split, not the warning. **Honest limit:** react-doctor at this version
reports the rule hit, not a per-function cyclomatic/cognitive/nesting table — `--verbose` writes only
the same single diagnostic. The measurable figures are the score, the warning count and the line
counts: `ClassroomScreen.tsx` 156 → **90**, `StageFrame.tsx` **85**, `ClassroomAside.tsx` **81**,
`useLessonControls.ts` **75**, all inside the 150-line component rule.

**Found during execution, not in the plan:** the reviewer caught that a hand-written
`StartLessonOptions` would be typed on the wrong side — `boundedText` ends in `.transform(cleanText)`
and `level` carries `.default("primary")` — so it is `z.input<typeof CreateLessonRequestSchema>`, and
task 1.6's `lang` and 1.7's `style` now type-check every call site for free. The owner-proxy caught a
money risk nobody had named: with an options object, a fresh `{ topic, level }` literal in the start
effect's dependency array fires a **paid** lesson request per render, so the object is built inside the
effect, the deps stay primitives, and `ClassroomScreen.effect.test.tsx` asserts the request count
across re-renders. `useLessonControls` lives in `components/classroom/`, not `lib/`, because `lib/`
imports nothing from `components/` anywhere in the tree and this would have been the first such edge.
`ClassroomAside.test.tsx` matches the mic alert by role **and** content: the notebook's composer is a
`TextField` whose error slot renders an empty `role="alert"` at all times (`TextField.tsx:79`), so a
role-only query finds that one and passes whether or not the microphone ever spoke.

**A 1.0b input (CI, measured here):** `ClassroomScreen.test.tsx`'s repair case timed out **once in
seven** full runs — the first `pnpm -r test` after this task, where the api and web suites run
concurrently. Its 15 s deadline and `vitest.config.ts` already document the cause (a fresh jsdom per
file, now **50** files; `pool: "vmThreads"` breaks 11 SSE tests, `isolate: false` risks mock bleed).
The deadline was **not** nudged again — the file forbids it, and the assertion is duplicated by two
fast deterministic tests (`useClassroom.repair.test.ts:81-85` for the request body,
`StageFrame.test.tsx` for board-crash → `onRepair`). The test-pool fix belongs to **1.0b**.

### Task 1.7 — the seven commits, and the deviations they carry

Plan `PLAN-1.7.md` rev 4, **95/100** after four adversarial review rounds (63 → 79 → 88 → 95),
then one owner-proxy approval at **93** with nine conditions, all discharged below.

| Status | Commit | What                                                                                      | SHA       |
| ------ | ------ | ----------------------------------------------------------------------------------------- | --------- |
| ✅     | 0      | `SHARED_PLAN.md` scope registered alone, before the first edit                            | `10e728a` |
| ✅     | 1      | Catalog type + `direction`: a 35-member tuple, `StyleId`, 35 art-direction lines          | `4745670` |
| ✅     | 2      | `style` on the request, the step and the board item; `resolveStyle`                       | `aa19617` |
| ✅     | 3      | The catalog reaches planner, opener and re-planner; `direction` reaches the visual prompt | `9db0c4a` |
| ✅     | 4      | The launcher picker: 7 group chips opening a native `<dialog>` fan of all 35              | `ef8c397` |
| ✅     | 5      | Live restyle (amendment E4's click path): route, dispatch, header control                 | `dc939d7` |
| ✅     | 6      | The picture-quality floor: viewBox, font floor, closed label list, per-kind budgets       | `b87e7d9` |
| ✅     | 7      | The in-frame audit: R4, R9, R11, R13 measured where the picture renders                   | `b10f520` |

Tests **1077 → 1261** (protocol 141 / api 502 / web 618). Spend: **0** of the ~1 USD budget — no
real model call was made, and none was needed.

**Deviations from the approved plan, each with its reason.** None contradicts Part 1 or the
owner's L1–L4 decisions.

| #      | Plan text                                                                  | What shipped, and why                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| ------ | -------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **D1** | §2.3 and amendment E4: a look-level restyle is "< 50 ms, 0 calls"          | **A restyle regenerates the picture.** The only mechanism that could swap a look without a model call is the SceneScript engine's `S <preset>` header line, and the same plan places that in **1.8a** — while Part 3's own E4 row says the engine-off contingency _is_ regeneration. The owner's Part 1 words are "the picture is remade". A CSS tint would be the dummy code PART 1 forbids. Owner-proxy approved option A at **93**. The "< 50 ms" row is 1.8a's to satisfy. |
| **D2** | V6: "click and voice produce an identical board for the same target style" | **Not asserted.** There is no voice path until Phase **2a**, so half of the equality does not exist to compare against. Moved to 2a with V2.                                                                                                                                                                                                                                                                                                                                   |
| **D3** | §3.8: `origin` includes `"restyle"`                                        | **Never emitted.** A restyled picture carries its **source** origin, because the new item must land in the slot the old one occupies — and for an answer's picture that slot is `answer.visual`, reachable only through `origin: "talk"`. A `restyle` origin would drop a restyled answer onto the hidden step picture and blank the answer. The enum value stays unused rather than removed, for 1.8a.                                                                        |
| **D4** | §3.8: `labels` arrives with the other `LessonStepSchema` additions         | **Pulled forward into commit 2.** The floor's "labels only from the labels line" (commit 6) and R7/R9 (commit 7) are both unwritable without the field.                                                                                                                                                                                                                                                                                                                        |
| **D5** | §3.8: `StyleRecord` has no `direction` field                               | **Added, 35 hand-written lines.** Without it the 35 styles differ only by name and every one returns the same clean vector diagram — failing **E1** while appearing to satisfy it. `bestFor` alone is topic-matching data, not art direction.                                                                                                                                                                                                                                  |
| **D6** | §4: the Auto prefix is "≈ 300 cached tokens"                               | **≈ 760–900 tokens, and UNCACHED.** Measured from the built prompt, not estimated. `prompts/shared.ts:40-46` requires per-call blocks to sit in the **user** prompt precisely because the system prompt is the cached prefix, so a per-choice block cannot be cached without forking that prefix per style. The pre-warm stays deferred.                                                                                                                                       |
| **D7** | Commit 7: the frame posts `audit{violations}`                              | **The frame posts `audit{report}` — measurements, not verdicts.** Violations on the wire need a second copy of every threshold inside an untestable script string, which is how two copies of a rule drift apart. The parent already knows the level, the language and the planned labels, so it evaluates once in `audit.ts`. `useBoardAudit` still produces violations.                                                                                                      |

**Three bugs the review rounds caught before any code shipped,** each now pinned by a test: a
restyle emitting `origin:"restyle"` onto `visuals[stepIndex]` would have blanked an answer's picture;
reusing the request's `visualId` would have set `repaired: true` and burned the one automatic
redraw on a change the student asked for; and a failed restyle would have destroyed a working
picture.

**Two more found by reading the code rather than by review.** `runtimeErrorPrompt` never carried
`artDirection`, so every repaired picture has been carrying a style it was never told to draw
in — after a restyle the chosen look was lost on the first crash while the item went on claiming it
(fixed in commit 6). And `bridge.ts`'s `handleMessage` was "error, or else ready", so the new
`audit` message would have marked the picture ready and swallowed its own payload; it is now a
`switch` over the union (fixed in commit 7).

**Still open after 1.7.** The "< 50 ms, 0 calls" look-level restyle (**1.8a**); click-vs-voice
equality (**2a**); acting on an audit violation — autofit, or the one repair call — which is
**1.11**'s subject, since `useBoardAudit` only logs and counts; R11's loop-duration half, because
`READY_TIMEOUT_MS` is 8 s and a 12 s loop outlives it (**1.11**); and the 30/38/+5 prompt figures,
which are arithmetic over the shell's parts and are labelled unverified in the code until **1.0b**
measures the real stage box in Chrome.

**1.7b is BUILT but not done** (`5fd5d8d`): 35 thumbnails, the `/style-sheet` route, and tests for
everything checkable without eyes — all 35 present, no two the same drawing, no colour literal, every
one named for a screen reader, one shared frame. Its acceptance is "the owner reviews the contact
sheet", which cannot be self-certified, so it stays WIP and sits on the **1.19** agenda.

**A test-suite flake fixed rather than noted a third time** (same commit). The per-file jsdom was the
documented root cause, with both pool-level remedies already recorded as unavailable (`vmThreads`
breaks 11 SSE tests for want of `ReadableStream`; `isolate: false` risks mock bleed). A third option
neither had considered: **25 of the 67 web test files need no DOM** and now declare
`// @vitest-environment node`. Measured, not assumed: jsdom time 118.0 s → 82.3 s, environment share
58% → 48%, and the starved repair assertion went from failing about 1 run in 5 to passing three
consecutive full runs. Two files looked DOM-free and were not — `tokens.drift.test.ts` parses the
built sandbox document, webSpeech `chunking.test.ts` needs the speech globals — so the test run,
never a grep, decides which qualify.

### Task 1.0b — step 2: the gate learns to read the browser, and V12's contrast debt is paid

**The first draft of this step would have delivered nothing, and the review round is what caught it.**
A row is credited purely from the test files it names; `owes` entries never affect its state. No
verification row's subject is resume, so `ea782ae`'s three browser cases had no row to go in, and
teaching the gate to read browser output credited nothing by itself. It only becomes observable
paired with the first row that can name a browser test — V12's enabled-contrast entry, which names
this task word for word.

**The second hole was worse, and also came from the review.** As drafted, CI's `verify` job has no
browser report (it is a prerequisite of `e2e`), so browser rows would have passed on `existsSync`
alone: a spec emptied to `test.skip` passes the `e2e` job and would have been credited by the gate.
"No CI change" is therefore withdrawn — the three vitest reports now travel to the `e2e` job and the
gate runs a second time with both inputs present. Two documented traps in that plumbing, both
checked against the action's docs rather than guessed: `upload-artifact` has excluded **dotfiles** by
default since v4.4.0 and every vitest report is one, so `include-hidden-files: true` is mandatory;
and `download-artifact` extracts into `path` directly only while the run holds exactly one artifact,
so the name is given rather than relied upon. Confirmed in the run log, not inferred from a green
tick: `verify` reports "3 files uploaded" and `browser report: absent`, `e2e` reports `browser
report: present`.

**The axe run found a real defect on its first pass, which is the answer to "was this worth doing".**
`StyleSwitch` showed the style's own name while announcing the fixed "Drawing style" — WCAG 2.5.3
"Label in Name", Level A, and a serious axe violation. Nothing in the repo could have caught it:
`design/a11y.test.tsx` never renders the classroom, and the token arithmetic sees no colour change.
Fixed on its own terms in `4fded2b`, never excepted.

**Two `incomplete` findings, both diagnosed in the browser.** The slower button's **U+2212 MINUS
SIGN** is not "text" to axe, so it declined to measure — its neighbour's **U+002B ASCII PLUS** is,
and is never reported; excepted with that observed reason. A step-rail title at 1280 reported
"partially obscured", but `elementsFromPoint` returned only the node's own ancestors and the geometry
showed the row straddling the fold of a `max-h-40` scroll container — clipped, not covered. Rather
than except a positional selector, the spec now distinguishes the two mechanically, so anything
genuinely painted over text still fails. The bar went up, not down. Full record in
`docs/manual-checks/phase1.md` §2.

**Honest limits.** Only the two surfaces that exist today were run; the style fan sheet is closed by
default, so `StylePicker` and the 35 thumbnails are **not** covered. And the `verify` run alone still
credits a browser row on its file existing — it is the `e2e` run that checks for a passing test, and
`pnpm traceability` prints which mode produced its numbers so nobody has to guess.

### Task 1.0b — Playwright L3 (partial; the row stays WIP)

| Commit    | What                                                                                                                                                                                 |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `b891eca` | git remote + the `verify` CI job                                                                                                                                                     |
| `3ac3589` | the V1–V13 traceability gate                                                                                                                                                         |
| `78c585e` | `@playwright/test` pinned to 1.66.1, after the Chromium-reuse spike                                                                                                                  |
| `ea782ae` | `playwright.config.ts`, `e2e/lesson.ts`, `e2e/resume.spec.ts` (3 cases), the `e2e` CI job, and the scripts/ignore/tsconfig/lint/vitest changes that make a new directory first-class |
| `683b01a` | the gate reads Playwright's report (`traceability/playwright.mjs`), with `--self-check` fixtures                                                                                     |
| `fe0d03f` | CI carries the vitest reports into the `e2e` job so the gate runs once with both inputs present                                                                                      |
| `4fded2b` | **fix:** the style control announces the name it shows (WCAG 2.5.3, found by the axe run below)                                                                                      |
| `234c189` | `e2e/a11y.spec.ts` + `e2e/axe.ts`: axe with colour-contrast ENABLED, 2 surfaces × 2 themes × 3 widths                                                                                |

**What the browser layer proves that no unit test could.** `useClassroom.resume.test.ts` calls itself
"the substitute for an end-to-end reload until 1.0b's Playwright case exists"; this is that case.
A reload now demonstrably keeps the same lesson id and issues **zero** `POST /v1/lessons`, a stored
class the server has forgotten buys exactly one replacement and shows no error slate, and a different
topic buys exactly one class. Task 1.12's `2ccd1ce` was a resume defect that 824 unit tests missed.

**Two measurements in the task's own plan were wrong, and both were mine.**

| Claimed                                                                    | Actually                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| -------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| "the gesture gate appears on 8 of 8 loads, so every spec must press Start" | **A race.** `ClassroomScreen` decides it once in a mount effect from `navigator.userActivation.hasBeenActive`, and under automation Chromium sets that flag very early but not reliably before the effect runs. Re-measured over six fresh contexts: Start visible **1/6**, class already running **1/6**, page still mounting **4/6**, with the flag reading `true` in all six when sampled afterwards. Over five suite runs: **21 auto-start to 8 start-slate**, both branches inside single runs. The 8/8 was the same race sampled at a different moment in a differently-configured harness. `enterClass` now takes whichever branch arrives and annotates which one ran. |
| `role="alert"` count of 0 means "no error slate"                           | The classroom keeps **two empty `role="alert"` live regions** on a perfectly healthy page, so the count is 2 when nothing is wrong. The error slate is identified by the retry button only it renders.                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |

Neither needed a product change, and none was made: `apps/web/src/**` is untouched by this work.

**Three traps the specs are built around**, each of which produced a probe that passed while measuring
nothing: `<h1>` is `lesson?.title ?? topic`, so waiting on a heading returns before the lesson request
goes out (the step rail's first button is the earliest honest signal); the fake provider's title is
the constant "A placeholder class", so identity must come from the stored `lessonId` and an observed
`GET /v1/lessons/:id` → 200; and headless Chromium has no voices, so the narrator's reading clock
advances steps by itself and every position assertion must be taken paused and polled.

**The money guardrail in `playwright.config.ts`.** The suite always starts its own servers, on 4100
and 3100 rather than the development defaults, with `reuseExistingServer: false` and
`LLM_PROVIDER=fake`. A developer's API on the default port answers `/health` with `{status:"ok"}` and
nothing that identifies its provider, so attaching to it would have driven four lessons per run
through a possibly real-keyed provider. Two independent controls, because the cost of being wrong is
the owner's money.

**Still owed by 1.0b, and the first one blocks the rest.**

| Owed                                                                              | Why it is not here                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| --------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **The traceability gate reading Playwright output**                               | `scripts/traceability.mjs` reads each package's `.vitest-report.json` only, so a browser spec is invisible to it and **no L3 debt can be discharged by any spec** until the gate consumes the Playwright JSON report (already written, to `test-results/playwright-results.json`) from the `e2e` job. Next sub-step; it needs its own plan because the gate runs in `verify`, which precedes `e2e`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| ~~V12 axe with colour-contrast enabled~~ **done**                                 | **`apps/web/e2e/a11y.spec.ts`.** It needed **no** new package: `axe-core` was already a devDependency for the jsdom run and ships `axe.min.js` as an injectable browser bundle, so `@axe-core/playwright` was never required and §3.10's vendor rule never bit. It found a real serious defect on its first run — see the 1.0b section.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| V4 Devanagari tofu / clipped matras                                               | The board uses the platform Devanagari stack until 1.8a embeds a chalk face, so the assertion would measure the runner's fonts.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| V6 one fixture per style                                                          | 35 fixtures, gated on 1.7b and 1.8a.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| V3 step ordering (now owed to **1.8a**)                                           | **This row said "needs an L2 harness" and that was wrong — it is BLOCKED, not merely unwritten.** §2.3 defines felt-wait-0 as `visual-ready − step-text-shown ≤ 0`, but `visual-ready` is marked when the SANDBOX reports ready (`StageFrame.tsx:61` ← bridge ← `runtimeScript.ts`, after the first animation frame) and the stage only ever holds `visuals[currentStep]` (`useLessonControls.ts:56`), remounting per visual. Step k's frame therefore starts loading on the very commit that marks `step-text-shown(k)`, so the difference is positive **by construction**. The metric presupposes §3.2's persistent pre-rendered board, which 1.8a lands. There is also no L2 route at all: both marks are client-side, `scripted` is not env-selectable (`registry.ts` has only `anthropic` and `fake`), and `timing.ts`'s `msSinceStepText` is a wire-side measure clamped at 0, which cannot express "≤ 0".                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| V3 60 fps (still 1.0b) — **attempted, reverted, and the reason is a measurement** | The spec was written, passed locally and on its first CI run (`d7e85ea` / run `53140320230`), then **its self-check failed on the very next commit, which changed only this ledger** (`1e37f86` / run `53140823199`): _"a deliberate 250 ms block produced no long frame"_. Same spec, same runner, opposite result — so **`long-animation-frame` emission is NON-DETERMINISTIC in `chromium-headless-shell`**, and the earlier claim in this file that one green run had "settled" emission was wrong and is retracted. Both commits were reverted (`5ebf562`, and the ledger revert before it) rather than the assertion weakened: the proxy's condition forbade `test.skip`, retries or a relaxed budget, and `main` must not stay red. **What this cost and what it bought:** the layer is still owed, but the self-check did exactly its job — it refused to report a clean zero on a runner that cannot measure, which is the failure mode the whole design existed to prevent. **Fix direction for the next attempt, needing its own plan:** run the e2e job on full Chromium rather than the headless shell (plan §6 already contemplates `channel: 'chromium'` for timing work) — a runner change, not an assertion change. Facts that still hold: LoAF works in local Chromium 161 (2 entries under a 250 ms block); 0 long frames across 124 rail clicks in 10,344 ms locally; there is **no zoom control in the product today** (Phase 2b / V10), so the window must use rail, transport, speed, style, language and theme. **Open question for 1.19:** whether B6's "very smooth and fast" covers the board's OWN frame — LoAF sees the top document's main thread, and Chromium isolates sandboxed frames, so the picture's drawing may sit outside any such measurement; if it counts, it belongs to 1.8a, which owns the board runtime. |
| ~~V13 live language switch~~ **done**                                             | **`apps/web/e2e/language.spec.ts`.** The prerequisite was built first (`0558fac`: the fake teacher answers in the language it was asked in). The spec then found a real C4 defect on its first run, in both directions — see the V13 section below. The voice-driven switch stays owed to 2.9b.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| A browser test for C3                                                             | Impossible today: `RoomShell` renders `ClassroomScreen` only while a lesson is selected, so every topic change unmounts it and nothing can change the `topic` prop on a mounted screen. C3 stays covered by `useClassStart.test.ts`, which **was** verified against the reverted fix.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |

**One line for the 1.19 agenda (A5).** **Should the start gate become deterministic in the product?**
Today it is decided once, at mount, from a browser flag that can flip a moment later, so the same
build sometimes shows "Start class" and sometimes begins the class by itself. On a real device the
answer is almost always stable, which is why no student has met this; under automation it is a
coin-flip. Deliberately **not** changed here: the gate is what stops a lesson starting in silence
(requirement D1), its docblock explains that deciding during render would be a hydration mismatch,
and K12 — whether narration is audible at all — has still never been checked on a real device. The
owner decides whether a gate that is occasionally skipped is acceptable.

**A second line for the 1.19 agenda (A6), recorded because the proxy made it a condition.** **Ratify
which task owns the axe work.** Three sources in the approved plan disagree: `matrix.mjs` and this
ledger put the enabled-contrast run on **1.0b**, plan §3.10's Context7 ledger maps `axe-core` to
**2.9**, and the plan's own V12 row puts the axe matrix in **Phase 4**. It was resolved to 1.0b on
the authority of the repo's committed records, because "2.9" no longer exists as written — the plan
splits it into 2.9a (L3 for talk) and 2.9b (L3 for interaction), and neither mentions accessibility
— and because the Phase-4 matrix needs six screens that do not exist yet. Nothing in Part 1 or the
owner's L1–L4 decisions speaks to axe task numbers, so this is an implementer's reading of a Part 2
inconsistency and the owner should say whether it stands. **4.7 keeps its own `owes` entry** for the
6 × 2 × 3 screen matrix either way.

**A third line for the 1.19 agenda (A7), recorded because the proxy made it a condition.** **A C4
defect was found by V13's first browser run and fixed unattended (`ef7b5de`).** Pressing the
language button re-ran the class-start effect, which aborted the switch that press had just sent and
could buy a second paid lesson. The owner should confirm the fix at review, and note the behaviour
it changes on purpose: a language press during a streaming answer no longer aborts that answer, its
repairs or its restyles, and no longer clears the pending visuals.

### Task 1.0b — V13: the browser language switch, and the defect it found

| Commit    | What                                                                                                                                                                                |
| --------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `0558fac` | The fake teacher answers in the language it was asked in — a Hindi canned lesson AND Hindi structured answers, selected by a `languageOf` resolver injected at the composition root |
| `9fb6993` | The browser helpers take the language the screen is in, so a Hindi class can be started, paused and stepped at all                                                                  |
| `ef7b5de` | **The C4 defect the spec found:** a language press no longer aborts its own switch, re-resumes the class or buys a second lesson                                                    |
| (below)   | `language.spec.ts` itself, both directions, plus the matrix row                                                                                                                     |

**What the spec found, and why no unit test had.** Both directions failed at the same assertion: the
steps already taught carried no language chip. The chip was the symptom. `setUiLang` gives
`useStrings()` a new object, which rebuilt `run`, `startLesson`, `askQuestion` and `resumeLesson` —
all four listed in `useClassStart`'s effect dependencies. The effect therefore re-ran on every
press, and its cleanup called `reset()`, which aborted the in-flight
`POST /v1/lessons/:id/language` and cleared `langChip`. The screen then silently re-fetched and
replayed the class, which is why the switch appeared to work at all: the fake provider re-plans in
milliseconds, so the replacement plan was already stored before the replay asked for it. On a real
model the re-plan takes seconds, the abort wins, and the press does nothing.
`reducer.language.test.ts` passed throughout because it dispatches the replacement plan onto a state
that nothing had reset.

**The money finding, measured rather than argued.** With the defect present,
`useClassStart.language.test.ts` recorded **two `POST /v1/lessons` for one press** (`expected 2 to
be 1`) and `ClassroomScreen.effect.test.tsx` recorded the same through a real button click
(`expected [ '/v1/lessons', '/v1/lessons' ] to have a length of 1 but got 2`). A language press
could buy a second paid class whenever the stored one had expired.

**Residual, already on the agenda as A2:** the chip is still not restored after a reload following a
switch, because the replayed plan's `lang` equals the stored lesson's `lang`.

### Task 1.12 — complete

| Commit    | What                                                                                                                                                                                                                                            |
| --------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `8752a06` | The record opens at `plan_started` and keeps every `BoardItem`; `GET /v1/lessons/:id` replays a class as events; `findItem` + a 404 on an id the lesson does not hold; `stepToRedraw` stops guessing an answer's caption, brief, style and kind |
| `09de1f6` | `LESSON_STORE_PATH` — one directory per lesson, one file per picture, async writes behind a per-id queue, `drain()` awaited after `app.close()`, loaded back at boot with every bad record dropped loudly                                       |
| `3148279` | The browser remembers the class and resumes it: `resume.ts`, `useLessonResume`, `useClassStart`, `chat_restored`, `forgetLesson()` on the launcher's submit                                                                                     |
| `2ccd1ce` | **C3**, found by CI on `3148279`: the remembered point takes every field from the state, so it can no longer stamp a new topic onto the class being left; the web suite clears storage and refuses the network between tests                    |

**C3 — the runner caught what this machine could not.** `useRemember` read `topic` and `level` from
the screen's props while reading `lessonId` from the state, and for one render after a topic change
those disagree — `lessonId` still names the class being left. The point written in that window said
"this Volcanoes class is lesson \<the Photosynthesis one\>", and the next decision matched its own
mistake and resumed it: the old class under the new title. It was green here because
`fetchLessonSnapshot` falls back to the global `fetch` and this machine runs an API server on
localhost:4000, so the wrong resume got a real 404 — "that class has ended" — and a new lesson
started anyway. The runner, with no server, got a transport failure and started nothing. Two things
changed: every field of the point now comes from the state (which also makes `matchesLesson`'s
`cleanText` comparison true, since `state.topic` is the server's sanitized value and the prop is the
raw URL one), and `src/test/setup.ts` now clears `sessionStorage`/`localStorage` and installs a
`fetch` that throws by name before every web test. **The lesson for later phases: a green local web
suite means nothing while a dev server is up on 4000.** The same storage leak broke two further
screen tests and would have broken the next one added.

**The two defects the plan review caught before any code existed.** Both are regression tests now,
and both stay first in their files:

- **C1 — step 0's picture would never have been stored.** `store.save()` runs when the PLANNER
  closes; the opener draws step 0's picture and it reaches the store two to six seconds earlier. A
  `saveItem` that required a saved lesson would have dropped the first picture a student ever sees,
  silently, and a resumed class would have shown it as a skeleton for ever. `open()` at
  `plan_started` is the fix; `save()` filling the open record rather than replacing it is the other
  half. Pinned by `lessonStore.items.test.ts` and, end to end, by `lessons-resume.test.ts`, which
  holds the planner stream open until the picture is on the wire.
- **C2 — resume could never have fired.** `ClassroomScreen`'s start effect calls `reset()` from its
  cleanup, and that cleanup runs on every real browser load: `hasGesture()` is false, the gate flips
  `awaitingStart`, the effect re-runs. The first design had `reset()` forget the lesson, so the key
  was wiped before the Start press, every single load. `reset()` now touches nothing in `resume.ts`.

**Deviations from task row 1.12, each with its reason.**

| #   | Row / plan says                                       | Shipped                                                                                                                                                                                                                                                                         |
| --- | ----------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D1  | items stored "by `visualId`"                          | An **array**, not a `Record`. Order is part of the answer a replay gives, and `Object.values` order is a guarantee about JS objects rather than about our intent. `record.json` carries an ordered `itemIds` so the order survives a restart; lookup is `findItem`.             |
| D2  | `RedrawRequest` carries one id                        | It carries **`sourceVisualId`** as well. A restyle is emitted under a fresh id, so without the source id the picture being restyled is unreachable in the store and the redraw would go on inventing the technique it was drawn in.                                             |
| D3  | `replacePlan` pruning is commit 2                     | Ships in **commit 1**. The snapshot is served from memory, so the fault it prevents is already reachable: a failed replacement after a language switch leaves the English picture to replay as ready inside a class that is now in Hindi.                                       |
| D4  | each unusable entry on disk is deleted                | A **non-UUID entry is warned about and left alone.** The directory is the operator's choice and may hold things we never wrote; removing a path we did not create is a worse outcome than ignoring it. UUID-named directories are ours, and an unusable one is still deleted.   |
| D5  | `load()` reads the clock itself                       | It takes the **store's** clock. A store built with a fake clock must judge what it loads by the same clock it judges everything else by; the first version of the expiry test caught the disagreement.                                                                          |
| D6  | "everything loaded goes through `StoredLessonSchema`" | Parsed **in parts** — `StoredRecordSchema` for the header, `BoardItemSchema` per picture. Every byte is still validated by the schema that owns it, exactly once; re-parsing the assembled lesson would re-validate the plan and up to 1.4 MB of board HTML per lesson at boot. |
| D7  | same topic re-picked resumes (plan §6)                | **`forgetLesson()` on the launcher's submit**, the owner-proxy's override. Pressing Start class means a new class; resume covers only the cases where the student chose nothing. On the 1.19 agenda.                                                                            |
| D8  | `resumeLesson` returns a boolean                      | **Four outcomes.** `"aborted"` has to be told apart from `"gone"`, because the gesture-gate cleanup aborts the snapshot fetch and an abort read as "that lesson has ended" buys a paid lesson for a screen that has already moved on.                                           |

**`style` is deliberately not part of the resume match, and that is a money decision.** The
launcher's choice can be `auto` while the class was taught in a resolved style, so matching it would
mismatch on every reload and buy a paid lesson each time. Clearing the key on submit (D7) is
therefore what makes a newly picked style take effect.

**K8's residual, stated rather than claimed closed.** A reload in the window between the first
picture and the plan still buys a new class: the record is planless, the GET 404s, and there is no
plan to resume to. `lessons-resume.test.ts` pins both halves of that — it throws mid-flight and
resumes immediately afterwards. Also not restored: the answer being spoken, the in-flight answer's
own picture, and the `langChip`. And the GET returns a whole class to anyone holding its UUID, which
is already true of the four POST routes on the same id; there is no auth in the product yet (§10
puts it before public launch).

**Memory, which has no kill switch.** A stored lesson now keeps its pictures whether or not
`LESSON_STORE_PATH` is set, because the resume response is served from memory either way: up to
12 × 120 KB ≈ 1.4 MB per lesson against ~10 KB before, so the `MAX_LESSONS` default of 500 is
~700 MB worst case. The default is deliberately unchanged; the note is in `config.ts`, the README
and on the 1.19 agenda.

**Four lines for the 1.19 agenda, recorded here because the proxy made it a condition.**

| #      | What the owner is being asked                                                                                                                                                                                                                                                                  |
| ------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **A1** | **Re-picking the same topic buys a new class (D7).** The plan's §6 said it should resume. Shipped the other way: the launcher's submit calls `forgetLesson()`, so Start class always means a new class and resume only covers a reload or a deep link. Confirm, or the one line moves.         |
| **A2** | **A resumed class loses its `langChip`.** Steps taught before a mid-class language switch are marked with the language they were taught in; a replay rebuilds them from the stored plan, which is in the class's current language, so the marks are gone. Worth restoring, or acceptable?      |
| **A3** | **A lesson in memory now costs up to ~1.4 MB instead of ~10 KB**, in every deployment, with or without a file store — ~700 MB at the unchanged `MAX_LESSONS` of 500. A number only the owner can set against the machine this will run on.                                                     |
| **A4** | **`LESSON_STORE_PATH` is unset in this environment**, so lessons still die with the process. Deliberately not chosen for the owner: it must not be a synced folder (OneDrive, Dropbox) and the repo lives inside one. The owner names the path, or decides restart-survival is not wanted yet. |

### Task 1.13 — complete

| Commit    | What                                                                                                                       |
| --------- | -------------------------------------------------------------------------------------------------------------------------- |
| `04eabcf` | README, `.env.example` (every variable in §3.3 / §3.5 / §3.9, values never committed), `REQUIREMENTS.md` = Part 1 verbatim |
| `cd03d65` | `docs/manual-checks/phase1.md` §3: a runnable procedure for the K12 listening check, plus 1.10's three 1.19 agenda items   |
| `e9d44c7` | `docs/plan-scores.md`: the J4 review record                                                                                |
| `fc96cc3` | **react-doctor 90 → 100/100, 0 issues** (K10)                                                                              |

**K10 closed, and neither warning was a false positive.** Both named a real shape, which is the
reason they are recorded here rather than silently fixed:

- `StyleFanSheet` had a `onClick` on `<dialog>` for the backdrop click — a mouse-only affordance on a
  non-interactive element. The keyboard path exists twice over here (Escape, and the close button),
  so the rule's premise did not hold, but the honest fix is still to stop asking React to treat the
  dialog as clickable: the handler is now a native listener in the existing mount effect. The file's
  docblock rejects a listener-in-an-effect, and that reasoning is about `onClose` — a fresh closure
  every render — not about a handler that closes over the element alone.
- `Blackboard` reported an over-large visual to its parent from an effect. **The rule found a design
  fault, not a lint nit:** `onRuntimeError` exists for faults the SANDBOX reports over the bridge,
  which are events, while an oversized document is a synchronous property of the prop. The old shape
  showed the student an empty board for a frame and then asked for a repair that cannot help —
  `repairPrompt` quotes the previous HTML, so an over-long document overflows the repair too.
  `rejectionFor(visual)` is now pure and exported, and `BlackboardStage` reads it before mounting the
  board, showing the "couldn't draw this one" card it already had.

**Recorded because it changes how that guard should be read:** it is unreachable through the event
stream. `HtmlVisualSchema.html` caps at the same `MAX_VISUAL_HTML_CHARS` and `lib/sse/stream.ts`
validates every frame against `LessonEventSchema`, so an over-long document is refused at the wire
before it can become a `BoardItem`. A test pins the boundary, so if the two caps ever diverge the
guard is known to be live again — which is why it is kept rather than deleted.

The three **OWED** checks inside `docs/manual-checks/phase1.md` are not part of this task: they need
Playwright (1.0b) or a human with speakers (K12), and the file's job is to make them runnable, which
it now does.

### Task 1.10 — seven commits, all landed

The owner-proxy approved the plan at 91 with five conditions, all binding: the commits land strictly
in order, each independently green with react-doctor exit 0 before its push and pushed only over
green CI; the caption stays a single seam so D1 can be reverted in one place; and the three items
below reach this ledger and the **1.19** agenda.

| #   | Commit    | What                                                                                                 |
| --- | --------- | ---------------------------------------------------------------------------------------------------- |
| 1   | `5f4863d` | `pacing.ts`: the per-level, per-language table, `tempo()`, the rate floor absorbed by longer gaps    |
| 2   | `564ee03` | The synthesiser reports position: `onBoundary`, `onStart`, `prime()`, `prepared`                     |
| 3   | `7c407fc` | `sequencer.ts` — one sentence per utterance, gaps between them, the think pause after a question     |
| 4   | `d6e3a3b` | Tiered captions A/B/C, the announced/decorative split, the word clock                                |
| 5   | `dd5e861` | `narrationScript.ts`: `[[pause:ms]]`, `[[em:word]]`, `[[cue:name@word]]`, and what each drop records |
| 6   | `59b4b5e` | `SpeedControl`, the D4 semantics, `audioUnlock.ts` and the Start-class slate                         |
| 7   | `0ad2382` | `paceBlock` on all five tiers; `pacingCheck.ts` measures what was written against the same table     |

Tests 1309 → **1491** (protocol 166 · api 548 · web 777). react-doctor held at 90/100 with the same
two pre-existing warnings throughout; CI green on each of the seven.

**Three things this task carries to 1.19, recorded here because the proxy made it a condition.**

| ID     | What                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **D1** | Captions are built from the **spoken** strings, not from the narration as the model wrote it. A word boundary indexes the string the synthesiser was given, and the spoken-form transform changes word counts (1.6 L1 measured this), so mapping back would need an alignment map across a lossy transform. English is identity, so the difference is Hindi-only — where the spoken words are what a child should be reading anyway. Reverting it is one place: the array `useNarrator` hands `begin()`. **1.19 asks a Hindi reader whether the spoken form reads correctly on screen.**                                                         |
| **D7** | `SPEED_FACTORS` is `[0.7, 0.85, 1.0, 1.25]`. Part 4 names `1.0 → 0.85 → 0.7, floor 0.7` for "slower", which reads as the complete tuple and is how I first built it — deleting the speed-up rung. `REQUIREMENTS.md:53` carries **"'Slower' / 'faster'"** in the owner's own words, so the rung is restored. **1.19 confirms 1.25 is the right ceiling for a child.**                                                                                                                                                                                                                                                                             |
| **G**  | **An unrecorded gap in closed task 1.6**, found by running the code rather than reading it: `speechClean`'s tag strip (`/<[^>]+>/g`) deleted Hindi comparisons from spoken narration — `"यदि 3 < 5 और 7 > 4 और x ≤ 10"` was read aloud as `"यदि 3  4 और x ≤ 10"`. Narrowed to `/<\/?[a-zA-Z][a-zA-Z0-9]*\s*\/?>/g` in commit 2, with tests on the composed `speechText(...)` rather than only on `spokenForm`. Two limitations pinned in the tests: a real tag with attributes survives as text, and `"<b>"` in prose is still removed. `.claude/rules/validation.md`'s last line is the ground for fixing it here rather than in the sanitizer. |

**Deviations and defects, each found by execution rather than by review.**

- **The plan review cost three rounds (71 → 82 → 90) before any code was written**, and every HIGH
  it raised was true. Two of the five in round 1 were self-contradictions inside my own draft; two
  of the round-2 HIGHs were introduced by my fix to round 1. The regex above is the clearest case:
  I verified the narrowed form only against digit operands, where the space after `<` saves them,
  and it still turned the validation rule's own canonical example `"x<y और y>z"` into `"xz"`.
- **The real Web Speech provider had no test at all** (commit 2). `contract.test.ts:92` reads "Run
  contract against all implementations" above a list of two — Fake and Silent. `provider.test.ts`
  is new and runs the real one against a fake `SpeechSynthesis`.
- **`charLength` is not usable** (`/mdn/content`): the engine returns 0 when it cannot determine
  the length, so the word clock indexes from `charIndex` alone.
- **Two bugs in `usePlayer` fixed in commit 4**, both found by writing caption tests. The narration
  effect watched the identity of the `next` callback and the `lesson` object, so a caller that
  rebuilt its classroom on every render cancelled and restarted the narration forever — previously
  masked because `setSpeech(sameString)` made React bail out, which a caption object can never do.
  And a reading timer's duration was being recorded as the selected voice's measured pace, so
  muting mid-lesson taught the word clock a speed the voice never had.
- **The `[[em:word]]` grammar was wrong on the first pass** (commit 5). My parser removed the
  payload along with the marker, deleting the very word it was asking to stress — "Then we
  [[em:see]]." was spoken as "Then we .". Caught by an end-to-end test, not by reading the regex.
  The payload is now substituted back into the text where the marker stood.
- **Marker anchors are literal tokens, never offsets**, and the Hindi spoken form is what proves it
  has to be that way: `"यह [[em:340]] सेंटीमीटर है।"` has no word 340 left after the transform, so
  the marker is dropped with a recorded reason rather than fired at a guessed position.
- **Part 2 and Part 4 disagree on speed semantics** (commit 6). §3.8 says the new rate is heard
  "from the start of the current sentence"; Part 4 says "from the next sentence". Part 4 wins by its
  own precedence rule, and it is also the only one Web Speech can honour — an utterance that has
  started cannot be re-rated, and restarting it repeats words the student already heard. That choice
  drove the `sequencer.ts` refactor: `pauseAfter(index)` is asked at SCHEDULE time, which is what
  makes "every pause rescales at once" true rather than approximately true.
- **D7 (commit 6): the gesture gate reads `navigator.userActivation.hasBeenActive`**, sticky
  activation that survives the launcher's same-document soft navigation (`router.push`). Absent ⇒
  treated as active, so no existing auto-start test changed. Decided in an effect, not in initial
  state, to avoid a hydration mismatch, and deliberately NOT a new `ClassroomPhase` member.
- **`splitSentences` moved to `packages/protocol`** (commit 7). Two sides count sentences now — the
  voice speaks them, `pacingCheck.ts` measures them — and a second splitter on the server would
  measure something other than what the student hears, which is the drift the pacing table exists to
  prevent. Only `narrationScript.ts` imported it.
- **`pacingCheck` is non-blocking, and that is a decision, not an omission** (commit 7). A step that
  runs long is worse teaching, not unsafe teaching; `stepWords` reaches the model as "about 35 to 60
  words"; and no value in the table has been heard on a real voice yet. Blocking would trade B2 for a
  judgement this code is not entitled to make, so findings are logged for **1.19** instead.

### Task 1.6 — the nine commits, in the order they had to land

The owner-proxy's condition was that these land strictly in order, each independently green with
react-doctor exit 0 before its push, and that work stops at the first commit whose tests go red.
None did.

| #    | Commit     | What                                                                                                  |
| ---- | ---------- | ----------------------------------------------------------------------------------------------------- |
| 1    | `840bbb7`  | `language.ts` registry: `speechLang` split from `htmlLang`, `numerals` removed for want of a consumer |
| 2    | `64bee29`  | The Hindi LANGUAGE prompt block, threaded to every tier                                               |
| 3    | `b36fc55`  | The typed i18n catalog; the API's own copy localized                                                  |
| 4c   | `38542ae`  | The web reads the catalog (~25 components and functions)                                              |
| 4a   | `2edbfb6`  | Launcher picker, `aria_lang` cookie, pre-paint `<html lang>`                                          |
| 4b-i | `29c5582`  | Characterisation net for `selectVoice` and the chunker — committed green BEFORE the rewrite           |
| 4b   | `c8e8331`  | The voice rewrite: `lang` on both contracts, danda chunking, no-voice banner                          |
| 4d   | `37aa57d`  | Spoken form: Hindi numbers, units, comparisons; V5's negative assertion                               |
| 5a   | `43504ad`  | `POST /v1/lessons/:id/language`, `replanFrom.ts`, `lang` on `BoardItemSchema`                         |
| 5b   | `85f362a`  | `LanguageSwitch`, the `langChip` rule, `changeLanguage`                                               |
| 6    | (this one) | Glossary seed, provenance enum, this ledger, the 1.19 agenda                                          |

**Deviations from the approved plan, each with the reason.** Where Part 2 and reality disagreed,
the reason is written at the code rather than only here.

| #      | Plan text                                                                                                             | What shipped, and why                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| ------ | --------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **L1** | §3.4 (c): the spoken-form transform is "word-count-preserving so Tier-A/B caption indexes stay aligned"               | **Not preserved, because it cannot be.** Reading 340 correctly is three words where the source had one, so any transform that spells numerals changes the count. The alignment problem is real; the answer is a source-word index built in **1.10** where the caption tiers have a consumer for it. Building it in 1.6 would ship an array nothing reads. `spokenForm.test.ts` pins the count CHANGE so 1.10 starts from the measurement rather than the plan's claim. |
| **L2** | §3.4: the glossary is "≈ 120 terms transcribed by the implementer from the NCERT Class 6–10 Hindi science glossaries" | **136 terms, all `provenance: "model_knowledge"`. No NCERT term was verified: network egress to the NCERT site failed in this environment.** Marking them `ncert_textbook` anyway would have been the easiest lie in this task and the hardest to detect, because the words are plausible. AG6 is therefore not claimed. On the 1.19 agenda, with a request for a date for the teacher's curation.                                                                     |
| **L3** | §3.4: `LanguageCore` carries `numerals: 'latn'                                                                        | 'deva'`                                                                                                                                                                                                                                                                                                                                                                                                                                                                | **Removed in commit 1,** under Part 4's own C5 amendment ("a field earns its place or it goes"): both shipped languages would carry `latn` and nothing would read it. `dir` was kept because it HAS consumers — `<html dir>`, the sandbox document and the pre-paint script. |
| **L4** | §3.4: UI strings live in `i18n/{en,hi}.ts`                                                                            | **Five domain files per language** (`launcher`, `classroom`, `shell`, `voice`, `api`) behind `i18n/index.ts`, plus a seven-file type split. Two files would have been 400+ lines each against a 200-line limit. The plan's actual decision was "split by domain".                                                                                                                                                                                                      |
| **L5** | §2.3 / §3.9: English speech uses `LANGUAGES.en.htmlLang` (`"en"`)                                                     | **`en-IN`,** the owner-proxy's override: a bare `en` leaves Chrome to pick a default and Edge's recogniser wants a full locale. `<html lang>` stays `en`. On the 1.19 agenda for confirmation on a real microphone.                                                                                                                                                                                                                                                    |
| **L6** | Commit 5 is one commit                                                                                                | **Split 5a (API) / 5b (web)** and 4 into 4c/4a/4b-i/4b, the same way the order permits: each sub-commit is independently green, and 4b-i exists because the owner-proxy required the characterisation tests to be committed green before the rewrite they protect.                                                                                                                                                                                                     |

**Four strings the catalog deliberately does NOT hold**, each audited and excluded with the reason
written into `i18n/types/`: three board runtime diagnostics and `VoiceError.message` are never
rendered, and the 404 detail on the question and repair routes can never be Hindi — it is sent
only when no stored lesson exists whose language could be read. All four want a request-scoped
language source (the cookie, or `Accept-Language`); recorded for **1.13**.

**Defects found by measuring rather than reasoning,** each now pinned by a test: a zero remainder
was being spoken (`100` → "एक सौ शून्य"); `x²` read as "x का वर्ग का मान", duplicating the
postposition; `3 < 5` read as "तीन से छोटा पाँच", stating the comparison backwards, because `से`
attaches to the second operand; and two of the characterisation assertions in 4b-i were wrong about
the code rather than the reverse, which is exactly why that net was written first.

**Still open after 1.6:** the glossary has no code consumer yet — plan task **1.15** is the L1
check that reads it as a warning. The data, the lookup and the provenance assertion ship here
because 1.6's row owns the seed; the gate does not.

### Later phases (expanded when the phase starts)

| Status  | Phase                                                                   | Reqs       |
| ------- | ----------------------------------------------------------------------- | ---------- |
| ⬜ TODO | 1b SceneScript engine (gated) + layout families + accuracy layers L1–L4 | B3, E4, G1 |
| ⬜ TODO | 2a Talk mode: voice seam, talk route, duplex ladder, barge-in, vendors  | A1–A8      |
| ⬜ TODO | 2b Interaction: Board Kit 3D, command protocol, zoom ladder, golden set | F1–F6, B5  |
| ⬜ TODO | 3 Draw + file upload (vision seam, sketch route, uploads, safety)       | H1–H7, G2  |
| ⬜ TODO | 4 New UI "Slate & Spark" + retire the replaced UI                       | I1–I6      |

### Deferred with a reason, not forgotten

| Deferred to                  | What, and why it cannot land yet                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| ---------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1.7                          | **Prompt-cache pre-warm of the style-catalog prefix** (§3.3). The catalog is in no prompt until 1.7 wires it, so a pre-warm today would warm nothing.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| 1.7c                         | **"Fan-out awaits the opener-scene first token"** (§3.3). No `cache_control` exists anywhere in `apps/api/src` today, so there is no cache entry to protect and gating the fan-out would be pure added latency.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| **1.8a**                     | **`board_item_delta` and `SceneSchema`/`scene.ts`** (§3.8, listed in the 1.3b row). Nothing can emit a delta: `visualGenerator.ts` calls `llm.generateText`, not `stream`, and no `*_delta` event of any kind exists. A delta carries **SceneScript lines**, which arrive with the engine in 1.8a, and §3.9 keeps `VISUAL_FORMAT=html` the default until that gate passes. `BoardItemSchema.body` already ships as a discriminated union (verified against zod 4.6.7 that a one-member union parses and still rejects a wrong or missing discriminator, pinned by `board.test.ts`), so adding `SceneSchema` beside `HtmlVisualSchema` is a one-line change rather than a breaking reshape. §3.3's "the loser's `board_item_delta` lines are discarded by `visualId`" moves with it.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| ~~**1.12**~~ **closed**      | ~~**Resolving a client-supplied `visualId` against the store.**~~ **Done in `8752a06`:** the store keeps every `BoardItem`, `findItem` resolves the client's id, and the repair and restyle routes 404 an id the lesson does not hold — in the lesson's own language — before any model call. `redraw.ts`'s two "task 1.12 removes the guess" comments are gone with it: the caption and brief now come from the recorded exchange and the style and technique from the stored item.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| 1.11                         | **A step-0 picture that fails FAST does not hedge.** The 1.4c hedge is a 6 s slowness race, so a quick failure gives a fallback card without a second attempt. Repair and fallback policy is 1.11's subject.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| **1.8a** (fallback **1.10**) | **The chalk handwriting face inside the board** (§3.2). §3.2 estimated Kalam ≈ 48 KB + Baloo 2 ≈ 40 KB; **measured 2.3–2.9× that**: Kalam deva 400 = 109,320 B, Kalam latin 400 = 22,336 B, Kalam deva 700 = 108,500 B, Baloo 2 deva var = 115,148 B, Baloo 2 latin var = 33,188 B (Kalam ships only 400/700). Only the winner of §3.2's own Kalam-vs-Baloo 2 check needs embedding, so the real cost is one face: **131,656 B raw / 175,544 base64** (Kalam) or **148,336 / 197,784** (Baloo 2). §3.11:536 exempts board fonts from the +40 KB cap as a lazy `in srcdoc` asset — but 1.0c's single route plus the complete absence of `next/dynamic`/`React.lazy` in `apps/web/src` puts anything reachable from `sandboxDocument.ts` in the **eager** `/` bundle, 3–4× the cap, and the lazy boundary that would fix it does not exist yet (§3.2's Start-class gesture is **1.10**) and would delay the left board — exactly what **B1** forbids. **Mechanism for 1.8a:** the parent fetches the OFL woff2 from same-origin `public/` at the Start-class gesture and base64s it into the `srcdoc` under §3.2's already-decided `font-src data:` — 0 eager JS, no new CSP directive, no build-time network dependency. Until then the board uses an explicit platform Devanagari stack (`--board-font`), which satisfies C3; what is deferred is the _look_. **1.19 agenda line:** "board labels use the platform face until 1.8a; chalk face chosen = X." |

### Carried over from v1

| Status  | Task                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | Commit         |
| ------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------- |
| ✅ DONE | react-doctor: `ClassroomScreen` complexity cleared (`1434ce6`), then `Blackboard.tsx:85` — **100/100, 0 issues**, re-verified at `ea782ae` over 259 files                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | fc96cc3        |
| 🔄 WIP  | Time-to-first-visual: step 0 no longer waits for the whole Fable plan (opener owns it, `dc6641e`; NDJSON interleave, `6d12f3f`). The mechanism shipped; **the number is still unmeasured**                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | → baseline lab |
| ✅ DONE | GitHub remote: public at `akshykmratloop/ai-pilot`, CI green on the runner                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | b891eca        |
| ✅ DONE | **CI actions targeted the deprecated Node 20** — `pnpm/action-setup@v4`, `actions/cache@v4`, `actions/upload-artifact@v4` and `actions/download-artifact@v4`, all forced onto Node 24 with a warning annotation. Now `@v6`, `@v6`, `@v7` and `@v8`; each one's `action.yml` was read at the target tag and every one is `using: node24`. `checkout@v5` and `setup-node@v5` were already node24 and are untouched, which is why this is four bumps and not six. The defaults this workflow actually leans on were checked at the target version rather than assumed: `include-hidden-files` still defaults to false and `if-no-files-found` to `warn`, so both overrides here stay load-bearing; v7's new `archive` defaults to the old zipping behaviour; download-artifact v5's breaking path change applies to downloads **by id**, while this job downloads by name, which already extracted straight into `path`; v8 turns a digest mismatch into a failure, which is the right behaviour for an input the traceability gate reads; `cache` keeps `path`, `key` and the `cache-hit` output the browser-install split branches on; and `pnpm/action-setup@v6` still defaults `run_install` to no-install, so `pnpm install --frozen-lockfile` is not duplicated and the lockfile-drift check survives — its pnpm v11+ floor is cleared by this repo's `pnpm@12.31.0`. The comment defending the old v4 download inconsistency is rewritten, because a defence against a fixed footgun reads as a live constraint. **Verified by measurement, not by inspection:** run `53141473937` carried two Node 20 annotations naming exactly those four actions, and run `53175360422` carries **zero annotations**, green on both jobs. | `08bc07c`      |
