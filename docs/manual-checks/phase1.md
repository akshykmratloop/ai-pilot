# Phase 1a — checks a headless test cannot make

Things that need a real browser, real audio, or a human. Each has a procedure, a pass bar, and a
place to record the result. **An unrecorded check is an unmade check** — write the numbers down even
when they pass.

Owned by task 1.13; created early by 1.0c because the Devanagari check below could not wait.

---

## 1. Devanagari in the sandbox board (§3.2, requirement C3)

**Status: OWED — needs the Playwright that task 1.0b is adding.**

### Why it is not automated yet

The picture frame is a `srcdoc` iframe with an opaque origin and `font-src 'none'`, so its text is
set in whatever the platform supplies via `--board-font`
(`'Nirmala UI','Noto Sans Devanagari','Kohinoor Devanagari',system-ui,sans-serif`). Verifying that
Devanagari renders _correctly_ there means measuring shaped glyphs, and:

- **jsdom cannot do it.** It performs no layout, `vitest.config.ts` does no CSS processing, and
  `measureText` is unavailable (axe already trips the "getContext() is not implemented" warning).
- **Node cannot do it either.** Measuring whether a reph clips needs Indic shaping (GSUB/GPOS).
  `opentype.js` does not shape Devanagari; `fontkit` does, but adding a shaping engine to measure
  what the shipping renderer measures for free is the wrong trade.

So it runs in real Chromium, where the answer is the one that matters.

### Procedure (run under `apps/web/e2e/` once 1.0b lands Playwright)

Render each string at **22 px and 36 px** inside the real sandbox document, for **three** faces:
Kalam, Baloo 2, and the platform stack.

| String   | Why it is in the set                                               |
| -------- | ------------------------------------------------------------------ |
| `कृषि`    | `क` + `ृ` below-base vowel, then `षि` — tests below-base attachment |
| `ऊर्जा`   | the **reph** (`र्`) riding above `जा` — this is the one that clips  |
| `क्षत्रिय` | `क्ष` and `त्र` conjuncts — the hardest common ligatures             |

1. Load the face with `new FontFace(...)` from a **local** file. Kalam and Baloo 2 are not in the app
   (see the chalk-face deferral in `TASKS.md`), so the fixture supplies them from committed or
   scratchpad copies. **Never fetch from the Google Fonts API in CI** — a test that needs the network
   fails on a cold runner. The platform stack needs no loading.
2. `await document.fonts.load()` before measuring; a measurement taken before the face is ready
   silently measures the fallback.
3. **Tofu test:** `measureText(string).width` must differ from the width of the same count of
   `.notdef` glyphs. Equal widths mean the glyphs are missing and you are measuring boxes.
4. **Clipping test:** the ink bounding box (`actualBoundingBoxAscent` / `-Descent`, or
   `getBoundingClientRect` on an SVG `<text>`) must sit inside the line box. The reph is above the
   headline, so `ascent` is where it fails.
5. Record every number below, plus a screenshot per face per size.

### Pass bar

No tofu at either size, for all three strings, on the platform stack (the Phase-1 target is desktop
Chrome and Edge, decision L3, both of which ship Nirmala UI). Ink inside the line box at both sizes.
Kalam vs Baloo 2 decides which face the chalk look uses at 1.8a.

### Results

| Face           | Size  | `कृषि` | `ऊर्जा` | `क्षत्रिय` | Tofu? | Clipped? |
| -------------- | ----- | ----- | ------ | -------- | ----- | -------- |
| platform stack | 22 px | —     | —      | —        | —     | —        |
| platform stack | 36 px | —     | —      | —        | —     | —        |
| Kalam          | 22 px | —     | —      | —        | —     | —        |
| Kalam          | 36 px | —     | —      | —        | —     | —        |
| Baloo 2        | 22 px | —     | —      | —        | —     | —        |
| Baloo 2        | 36 px | —     | —      | —        | —     | —        |

**Interim position:** the board uses the platform Devanagari stack, which satisfies C3 — browsers
fall back per glyph, and before 1.0c the frame's stack was a bare `system-ui,sans-serif`, so
Devanagari was already rendering in _some_ unspecified face. 1.0c's change is that the faces are now
named rather than left to chance. The chalk _handwriting_ look is deferred to 1.8a with its measured
byte cost; see the deferral row in `TASKS.md`.

---

## 2. Contrast under a real browser

**Status: OWED — booked to task 1.0b.**

`design/tokens.contrast.test.ts` asserts every meaningful pair as arithmetic over the token hexes,
which cannot be incomplete and runs in milliseconds. What it does **not** prove is that the computed
colour on a rendered element is the token — a wrong `color-mix`, an unintended opacity or a
specificity accident would pass it. `design/a11y.test.tsx` runs axe with `color-contrast` **disabled**
because jsdom resolves no colour at all and axe would report the rule _incomplete_, not _pass_.

Procedure once Playwright lands: axe with `color-contrast` **enabled**, over `/` and `/?topic=…`, in
both themes, at 375/768/1280. Pass bar: 0 serious or critical violations.

---

## 3. Audible narration and Hindi voice (K12)

**Status: OWED — Phase 1a exit criterion.**

One Hindi and one English lesson listened end to end on Chrome and Edge, with measured words-per-minute
within ±10 % of the `pacing.ts` target on three voices. Nothing automated can tell whether a voice is
pleasant or a rate is comfortable for a child.

---

## 4. The owner's own review (task 1.19)

Agenda items this phase has accumulated. These exist so the owner can overrule a deferral **on sight**
rather than discovering it later:

- **Board labels use the platform Devanagari face until 1.8a; chalk face chosen = \_____.** The chalk
  handwriting look inside the board is deferred with its measured byte cost (see `TASKS.md`). The
  owner may decide the look is worth paying for sooner.
- **Task 1.3b departed from the plan's §3.8 in six places (D1–D6), each recorded in `TASKS.md`.**
  Four of them contradict the approved text rather than merely extending it, so they are listed here
  for sight review:
  - **D1** — `board_item_delta` and `SceneSchema`/`scene.ts` were NOT built, though the 1.3b row lists
    them. Nothing can emit a delta until the engine lands in 1.8a.
  - **D4** — the plan says "reducer keyed by `visualId`"; the client is still keyed by step index with
    the id carried on the slot, because the literal reading breaks two real index joins.
  - **D5** — `origin` was ADDED to `board_item_failed` and to the repair request, which §3.8 does not
    specify. Without it a failed answer-picture overwrites the good picture of the step it sits after.
  - **D6** — the magic index 20 left the wire but survives as a client-local perf-mark scope label
    until 1.9, because `usePlayer.ts` marks there deliberately to keep a mark pair closable.

  D1 and D4 are the two that would cost most to reverse later, so they are the ones worth a decision
  now rather than at 1.8a.

- **Task 1.0 wrote none of the four hook stubs its row lists** (`useTalkMode`, `useStageZoom`,
  `useDrawing`, `useUploads`) and gave `StageFrame` no overlay slot (D1, D2 in `TASKS.md`). Each hook
  and each overlay arrives with the task that first calls it — 2.3, 2.6, 3.3, 3.2 + 3.4 — because a
  hook nobody calls pre-commits a signature before its caller exists. The screen is decomposed and
  both halves are tested; what is absent is the empty scaffolding. The owner may want the stubs
  anyway, as a visible map of what is coming.

- **English speech is tagged `en-IN`, not `en-US` — confirm on your own microphone, on Chrome and
  on Edge.** Task 1.6 changed the English locale for both recognition and synthesis. The reasoning:
  a bare `en` leaves Chrome to pick a default and Edge's recogniser wants a full locale, and the
  students this is for are in India. The consequence is that an Indian English voice now outranks a
  US or UK one even when the US one is better named, and that English dictation is matched against
  Indian English. It is one registry value (`LANGUAGES.en.speechLang`) if you want it back.

- **The Hindi glossary is model knowledge only. No NCERT term has been verified.** Plan §3.4 asked
  for ≈ 120 terms transcribed from the NCERT Class 6–10 Hindi science glossaries; **network egress to
  the NCERT site failed in this environment**, so none of the 136 terms that shipped came from a
  textbook. Every entry is marked `provenance: "model_knowledge"` and a test asserts that no entry
  claims otherwise. What follows from it:
  - ship gate **AG6** ("≥ 95 % of Hindi terms match the glossary") is **not claimed and cannot be**,
    because matching this glossary would only measure the model against itself;
  - the honest statement about the product today is that **Hindi scientific terminology is
    unverified**, not that it matches a glossary;
  - the fix is the native Hindi science teacher's curation (plan §2.11), which is an owner decision
    with no date. **A date is the decision being asked for here.**

- **The Hindi number words (`hindiNumbers.ts`, 0–99 plus हज़ार/लाख/करोड़) were transcribed by the
  implementer and checked by nobody.** Same class of risk as the glossary and worth one pass by a
  native reader at the same sitting: a number a student hears wrongly is worse than one they read.

- Two English and two Hindi lessons on Chrome and Edge, the 35-style contact sheet, the language
  switch in both directions.
