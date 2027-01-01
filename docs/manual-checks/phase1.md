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

**Status: DONE — `apps/web/e2e/a11y.spec.ts`, and it is automated, not manual.** The Phase-4 matrix
(6 screens × 2 themes × 3 widths, board identity across transitions) stays owed to task 4.7.

`design/tokens.contrast.test.ts` asserts every meaningful pair as arithmetic over the token hexes,
which cannot be incomplete and runs in milliseconds. What it does **not** prove is that the computed
colour on a rendered element is the token — a wrong `color-mix`, an unintended opacity or a
specificity accident would pass it. `design/a11y.test.tsx` runs axe with `color-contrast` **disabled**
because jsdom resolves no colour at all and axe would report the rule _incomplete_, not _pass_.

**What was run:** axe with `color-contrast` **enabled** and every other rule on, over the launcher
(`/`) and the classroom teaching state, in both themes, at 375/768/1280 — the widths booked here.
The procedure said `/?topic=…`; the spec uses `/classroom?topic=…`, which 1.0c made a redirect into
the same single-route shell, so the surface is the same one. Theme comes from
`emulateMedia({ colorScheme })` rather than seeded storage, because "system" means no `data-theme`
attribute and the CSS then follows `prefers-color-scheme` — so this exercises the path a visitor
with no stored preference actually gets.

**Result: 0 serious or critical violations on either surface, in either theme, at all three widths —
after fixing one real defect the run found.** Lower-impact violations are reported as annotations
rather than failures; none appeared.

**The defect, which is the reason this row was worth doing.** `StyleSwitch` showed the style's own
name ("Flat vector") while its accessible name was the fixed "Drawing style", which does not contain
it — a serious `label-content-name-mismatch`, i.e. **WCAG 2.5.3 "Label in Name", Level A**. A
sighted speech-control user says "click Flat vector", the only name they can see, and nothing
happens. Nothing already in the repo could have caught it: `design/a11y.test.tsx` never renders the
classroom, and the token arithmetic cannot see it because no colour changed. Fixed rather than
excepted — `styleSwitchLabel` now takes the shown text in both dictionaries, the component derives
the visible text and the label from one string so they cannot drift, and a three-branch unit test
pins containment for a style name, the busy text and the em dash.

**Two `incomplete` findings, which is why `resultTypes` collects them.** axe returns
`color-contrast` as _incomplete_ — neither pass nor violation — when it cannot determine the
effective background, so counting only violations would have made this run as blind as the jsdom
one. Both were diagnosed in the browser, not reasoned about:

1. `button[aria-label="Speak slower"]` — _"Element content contains only non-text characters"_. Its
   glyph is **U+2212 MINUS SIGN**, which axe does not count as text, while the faster button beside
   it — identical in every other respect — carries **U+002B ASCII PLUS**, which axe does count, and
   is never reported. So axe declined to measure; it found no fault. The pair (`--text-dim` on
   `--surface`) is arithmetic-proven in both themes and U+2212 is the correct minus to set beside a
   plus, so the glyph stays and the node is listed in `CONTRAST_INCOMPLETE_EXCEPTIONS` with that
   reason. Every entry there must carry a reason **observed in a run**, and a spec test fails if one
   does not.
2. A step-rail title at **1280 only** — _"partially obscured by another element"_. `elementsFromPoint`
   at the node's centre returned nothing but its own ancestors, and the geometry says why: the `<li>`
   spans y 417–457 while its `overflow-y-auto` container ends at 443, so the row straddles the fold
   of a `max-h-40` rail. It is **clipped, not covered** — a scroll region working. Rather than
   except a positional `li:nth-child(3)` selector that the next content change would invalidate, the
   spec now tells the two cases apart: an incomplete node carrying _that one message_ is annotated
   only when the page confirms nothing but its ancestors sits above it, and anything genuinely
   painted over text still fails. Every other reason axe can give still needs its own stated
   exception.

**The board iframe is out of scope, deliberately.** It is opaque-origin under
`sandbox="allow-scripts"`, so axe cannot reach into it; its six chalk colours are arithmetic-proven.

---

## 3. Audible narration and Hindi voice (K12)

**Status: OWED — Phase 1a exit criterion. Everything it measures now exists (task 1.10).**

One Hindi and one English lesson listened end to end on Chrome and Edge, with measured
words-per-minute within ±10 % of the `pacing.ts` target on three voices. Nothing automated can tell
whether a voice is pleasant or a rate is comfortable for a child.

**No value in the pacing table has ever been heard aloud.** The plan says so in `pacing.ts`'s own
docblock. This check is what turns four columns of estimates into measurements, so a number that
comes back wrong is a success for the check, not a failure of the product — the table is data and
changing it touches no code.

### Before you start

1. `LLM_PROVIDER=fake` is enough for the English half and costs nothing: the fake provider serves a
   real lesson with real narration. Use a real model only if you also want to judge the writing.
2. Turn the mute control **off** and press **Start class** when the slate asks — narration will not
   begin without that press (the gesture gate, task 1.10 commit 6).
3. Note which voice you are on. Chrome and Edge pick different defaults, and Edge's Hindi voices
   (Swara, Madhur) are **network** voices while Chrome's are a mix.

### Measuring the rate

The app already computes this internally — `pacedWpm(voiceURI)` in `lib/voice/voiceCalibration.ts`
keeps a per-voice running average fed by every sentence — but it is module state with no readout, so
measure it by hand. Exposing it on `window` in development is a one-line hook if you would rather
read a number than hold a stopwatch; it is not built today and this procedure does not assume it.

Per step, per voice:

1. Start timing on the **first** spoken word, stop on the **last**. The caption highlights the word
   being said, so the start and end are visible as well as audible.
2. Count the words of that step's narration. The announced caption region holds the exact spoken
   text; copy it out and count rather than estimating.
3. `wpm = words ÷ (seconds ÷ 60)`. Do **not** include the gaps between sentences — they are paced
   separately (`gapMs`, `thinkMs`) and including them measures the lesson's tempo, not the voice's
   rate. Time sentences individually and sum, or time one long sentence.
4. Three steps per voice is enough for an average; one step is noise.

### What to compare against

`PACING[level][lang]` in `packages/protocol/src/pacing.ts`. The two languages are **not** measured
the same way, and this is deliberate:

| Language | Target                                                                                            | How to judge it                                                                                                                                                           |
| -------- | ------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| English  | an absolute `wpmTarget` — 112 `early` · 128 `primary` · 142 `middle` · 152 `senior`               | measured wpm within **±10 %** of that number                                                                                                                              |
| Hindi    | a `band` as a **fraction of the voice's own native pace**, 0.80–0.89 `early` → 1.00–1.09 `senior` | there is no wpm to hit. Record the measured wpm, then judge by ear whether it is a teacher's pace, and compare it with the same voice reading the same text at `rate = 1` |

Hindi is a fraction because no measured native wpm exists for these voices; the rate the app asks for
is the **midpoint** of the band (`midRate`), and task 2.10c's per-voice calibration is what moves
within it. Recording the measured Hindi wpm here is what gives 2.10c a starting number.

### The coverage that satisfies the criterion

Six sittings. `primary` is the product default, so it carries both browsers; `early` and `senior` are
there to prove the table **adapts** rather than that any one row is right — if `early` does not sound
slower than `senior` to you, the adaptation is broken however close the numbers land.

| #   | Browser | Language | Level   | Voice                                    |
| --- | ------- | -------- | ------- | ---------------------------------------- |
| 1   | Chrome  | English  | primary | default                                  |
| 2   | Chrome  | English  | early   | default                                  |
| 3   | Chrome  | Hindi    | primary | default (Google हिन्दी)                   |
| 4   | Edge    | English  | primary | default                                  |
| 5   | Edge    | Hindi    | primary | Swara or Madhur                          |
| 6   | either  | English  | senior  | a third voice, whichever the list offers |

Enumerate what is available with `speechSynthesis.getVoices()` in the console. If a Hindi voice is
absent the app shows the no-voice banner (task 1.6) and reads the lesson on screen instead — that is
the designed fallback, and seeing it is itself a pass for that path.

### Also judge, while listening

These have no number and are the reason a human does this at all:

- **The gaps.** Does the pause after a question feel like time to think (`thinkMs`, 3–4 s) or like
  the app has hung? Does the gap between two ordinary sentences feel like breathing or like lag?
- **The speed control.** Press slower once mid-step: the **next** sentence should be slower and the
  **current** one must not restart. Every gap should lengthen at once, including the one already
  scheduled. Press faster to the ceiling (1.25×) and confirm it is still comprehensible — the 1.19
  agenda asks whether 1.25 is the right ceiling for a child.
- **The caption.** Does the highlighted word match the word you are hearing? Note the drift: on a
  voice that emits `boundary` events it should be exact (tier A); on one that does not, it is a
  character-proportional estimate re-snapped each sentence (tier B) and a small lead or lag is
  expected. On a step that was read rather than spoken there is no word highlight at all (tier C).
- **Hindi spoken form.** Numbers, units and symbols must arrive as words — "तीन सौ चालीस सेंटीमीटर",
  never a digit read by the engine. If you hear a digit read in English inside a Hindi sentence, the
  spoken-form transform missed a case; note the exact sentence.

### Results

| #   | Date | Browser | Lang | Level | Voice (`voiceURI`) | Target | Measured wpm | Within ±10 %? | Caption tier | Notes |
| --- | ---- | ------- | ---- | ----- | ------------------ | ------ | ------------ | ------------- | ------------ | ----- |
| 1   |      |         |      |       |                    |        |              |               |              |       |
| 2   |      |         |      |       |                    |        |              |               |              |       |
| 3   |      |         |      |       |                    |        |              |               |              |       |
| 4   |      |         |      |       |                    |        |              |               |              |       |
| 5   |      |         |      |       |                    |        |              |               |              |       |
| 6   |      |         |      |       |                    |        |              |               |              |       |

**Pass bar:** both English lessons (one per browser) listened end to end with no dead air and no
truncated sentence; English wpm within ±10 % on three voices; `early` audibly slower than `senior`;
one Hindi lesson end to end per browser with no digit or symbol read aloud; the speed control
behaving as described above.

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

- **Captions show the words Aria SPEAKS, not the words the model wrote (task 1.10, D1).** In Hindi
  those differ: the narration says "340 सेंटीमीटर" and the voice is given "तीन सौ चालीस सेंटीमीटर",
  so the caption reads the second. Mapping back to the written form would need an alignment map
  across a transform that changes the word count, and the spoken words are what a child should be
  reading along with anyway. English is unaffected — the transform is identity there.
  **The decision asked for: a Hindi reader says whether the spoken form reads correctly on screen.**
  Reverting it is one place — the array `useNarrator` hands to `begin()`.

- **The speed control goes up as well as down: `[0.7, 0.85, 1.0, 1.25]` (task 1.10, D7).** Part 4 of
  the plan names only `1.0 → 0.85 → 0.7, floor 0.7`, which reads as the complete set and is how it
  was first built — with no way to speed Aria up. `REQUIREMENTS.md:53` carries **"'Slower' /
  'faster'"** in your own words, so the fourth rung was restored against the amendment's literal
  text. **Confirm 1.25× is the right ceiling for a child**; it is one array in `pacing.ts`.

- **A defect in closed task 1.6, found by running the code rather than reading it (task 1.10, G).**
  `speechClean`'s tag strip deleted Hindi comparisons from spoken narration: `"यदि 3 < 5 और 7 > 4 और
x ≤ 10"` was read aloud as `"यदि 3  4 और x ≤ 10"` — the child heard a sentence with its middle
  removed. Narrowed to a real tag shape and pinned with tests on the composed `speechText(...)`
  rather than only on `spokenForm`. Two limitations remain pinned in those tests: a real tag with
  attributes survives as spoken text, and a literal `"<b>"` written in prose is still removed. It is
  listed here because it was a **silent** fault in a task already marked done, and the only reason it
  surfaced is that 1.10 put the composed output under test.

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
