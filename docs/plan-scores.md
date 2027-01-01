# Plan scores — the review record (J4)

Requirement **J4** asks that the plan be "reviewed, scoring above 95% against this book". This file
is the record of every score that was actually given, by whom, and what it was given to. It exists so
the claim can be checked rather than believed.

Owned by task 1.13. Appended to as each task's plan is reviewed.

**Read the next section first.** The headline number is below the bar the owner set, and no amount of
per-task green changes that.

---

## 1. The plan itself — and the honest shortfall

| Round | Score      | By                                                 |
| ----- | ---------- | -------------------------------------------------- |
| 1     | **86.0 %** | four adversarial scorers + one completeness critic |
| 2     | **92.5 %** | the same panel, re-scored                          |
| 3     | **92.5 %** | the same panel, re-scored again                    |

Converged with **0 missing** and **0 overclaimed** requirements, but **11 of 73 still "partial"**.

### What J4 asked for, and what happened

The owner asked for **above 95 %**. The plan reached **92.5 %** and stopped there. Rather than spend
a fourth scoring round, the residual eleven were closed by hand in **Part 4 — Amendments** of
`witty-plotting-lamport.md`, which names each requirement, what the reviewer found, and the binding
change.

**No re-score above 95 % was ever run.** Part 4 is an argued closure, not a measured one. Anyone
reading "the plan scored above 95 %" anywhere in this repo should treat it as false; the true
statement is "the plan scored 92.5 % and its residual gaps were closed by amendment". Whether that
closure is worth the missing 2.5 points is an owner judgement, and it is on the 1.19 agenda by virtue
of being written here.

The eleven, and where each is now answered, are Part 4's own section headings: A2 (×2), A1, B5/F4,
C5, D3/D4, D6, E4, G2/H2, G3, G4, K3/K4, J6.

---

## 2. Per-task plan reviews

Every multi-file or risky task plan goes to the independent `plan-reviewer` (Fable, read-only, fresh
context) before any code is written, per the `plan-review` skill. **PASS = score ≥ 90 and no open
CRITICAL or HIGH.** The cap is one review plus three re-reviews; a plan still failing after that
stops and reports the real score.

In autopilot a PASS is followed by **one** `owner-proxy` call, which stands in for the owner's
approval. The proxy's own threshold is **90**, and a score below it is never acted on as if it had
passed.

| Task | What it planned                                             | plan-review rounds    | Final | Proxy  |
| ---- | ----------------------------------------------------------- | --------------------- | ----- | ------ |
| 1.4  | Streaming seam, opener, NDJSON planner, failure policy      | 55 → 80 → 83 → **90** | PASS  | **92** |
| 1.5  | Sanitizer (invisible classes, grapheme bounds)              | — (see below)         | —     | **91** |
| 1.0  | ClassroomScreen decomposition                               | 84 → **96**           | PASS  | **92** |
| 1.0c | Design tokens, fonts, `RoomShell` route, bones              | 71 → 87 → **92**      | PASS  | **91** |
| 1.3b | Board-item data model + event migration                     | 64 → 87 → **92**      | PASS  | **91** |
| 1.6  | Language end to end (nine commits)                          | 64 → 81 → **90**      | PASS  | **91** |
| 1.7  | Style catalog, picker, Auto, live restyle                   | 63 → 79 → 88 → **95** | PASS  | **93** |
| 1.10 | Pacing, sequential TTS, cues, captions, audio unlock        | 71 → 82 → **90**      | PASS  | **91** |
| 1.0b | Gate reads the browser report + V12's enabled-contrast spec | 76 → **96**           | PASS  | **92** |

**1.1b** is the one design that was scored rather than planned: the provider seam was chosen at
**88/100**, and all four module designs came back **REVISE (62–76)** and were rewritten from the
critiques' own CUT lists before anything was built.

**1.5 has no plan-review round.** The decision it needed was not "is this plan sound" but "should the
planned sanitizer be built at all" — ten agents executing it found the specified fixpoint tag regex
was unsalvageable and _worse than the code it would have replaced_. That went straight to the proxy as
a four-option decision and came back as **option D at 91**: keep `<` and `>` as text and neutralise
markup at the prompt boundary instead. The deviation is recorded in the approved plan itself, in §3.4,
which now carries its own superseded notice.

Tasks not in this table — 1.1, 1.1c, 1.2a/b/c, 1.3, 1.7b, 1.7c — did not go through the gate, because
each is a single-seam change inside an already-approved row. That is the skill's own rule (the gate is
for multi-file or risky plans), not an exemption taken for speed.

---

## 3. What the review rounds actually cost, and what they caught

The scores above are the cheap part of this record. The expensive, and more useful, finding is what
the rounds contained:

- **Every HIGH raised in a round-1 review has been true.** Not one was a reviewer misreading the
  plan. Recorded at 1.0c ("every finding I checked was true"), 1.6, 1.7 and 1.10.
- **Fixes introduce their own HIGHs.** At 1.10, two of the five round-1 HIGHs were
  self-contradictions inside the draft, and **both of round 2's new HIGHs were introduced by the fix
  to round 1**. The same pattern appears at 1.6. A single review round would have shipped them.
- **The rounds are not interchangeable with testing.** 1.10's clearest case: a narrowed regex was
  verified only against digit operands, where a space after `<` saves them, and it still turned the
  validation rule's own canonical example `"x<y और y>z"` into `"xz"`. A review caught the class; a
  test caught the instance.
- **A round can catch a plan that would have shipped nothing.** 1.0b round 1 scored 76 with no HIGH
  and four MEDIUMs, and the most valuable of them was structural: as drafted, the gate change would
  have let a browser row pass on its file existing, because CI's `verify` job has no browser report
  and "the e2e job already fails the build" is not the same check. A spec emptied to `test.skip`
  would have been credited. The fix is the artifact plumbing in `ci.yml` — work the plan had
  explicitly ruled out under "No CI change".
- **The reviewer's own fix needed checking too.** Its artifact plumbing would have uploaded an empty
  artifact: `upload-artifact` has excluded dotfiles by default since v4.4.0 and every vitest report
  is a dotfile. Found by reading the action's docs (Context7) rather than by trusting either side of
  the review. A second claim of the same kind — that omitting `name` on the download breaks it —
  turned out to be true only in effect: the documented rule extracts into `path` while the run holds
  exactly one artifact, so it would have worked today and broken later. Recorded as the weaker
  claim it is.
- **A reviewer's summary of a test is not evidence about that test.** Four citation errors of this
  class so far (1.3b ×2, 1.6 ×1, 1.10 ×1), each found by opening the file the claim was about. Plan
  claims are verified in source before being built on, which is why this line is here rather than in
  a postmortem.
- **The proxy has corrected the process, not just approved it.** At 1.4 it returned a decision
  **better than any of the four offered** — take one more review round — and was right about the rule:
  the cap is three _re-reviews_, and the first pass is the review, so a round had been left unused.

---

## 4. Scores that are not in this file

- **react-doctor** is a gate, not a review: `--fail-on error` must exit 0 before every push. The
  score (**100/100, 0 issues**, reached in `fc96cc3` and re-verified over 259 files at `683b01a`) is
  tracked in `TASKS.md` and `AUTOPILOT.md`, not here.
- **AG1–AG9**, the accuracy ship gates, are measured against the golden set in Phase 2b and have no
  number yet. None is claimed. AG6 in particular **cannot** be claimed until a native Hindi science
  teacher curates the glossary; see `docs/manual-checks/phase1.md` §4.
- **Owner sign-off** on each phase (1.19, 1.21, 2.13, 2.14, 3.8, 4.9) is a human decision that no
  agent and no proxy may record. Those go in `docs/reviews/`.
