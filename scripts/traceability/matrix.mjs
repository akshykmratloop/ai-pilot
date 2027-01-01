/**
 * The V1–V13 verification matrix (plan §6), as data the CI gate can check.
 *
 * Requirement J4 asks that the plan be verifiable, and §6 answers with thirteen rows. A matrix
 * written only in a markdown table cannot notice when a row loses its last test, so this is the
 * machine-readable copy and `scripts/traceability.mjs` is what reads it.
 *
 * **What the gate is actually for.** Most rows are owed to phases that have not started, so a gate
 * that only counted green rows would be a gate in name only. What it prevents is a SILENT gap: a row
 * must either name test files that exist and pass, or say which task owes it and why. A row that is
 * neither fails the build, and a `satisfiedBy` file that is deleted or renamed fails it too.
 *
 * **Matching is by FILE, not by test name.** The rule in §6 is "≥ 1 passing test id", and a file's
 * path is stable in a way its `it(...)` strings are not — renaming a test to read better should not
 * break a traceability gate, while deleting the file that covered a requirement should.
 *
 * `satisfiedBy` and `owes` are not exclusive. Several rows are covered at one test layer and owed at
 * another: V6's catalog is asserted in unit tests today and still owes its per-style browser
 * fixture. Saying so is the point; collapsing it to "done" would be the lie the gate exists to stop.
 */

/**
 * @typedef {object} VRow
 * @property {string} id
 * @property {string} area        Which requirements it verifies, in the plan's own words.
 * @property {string[]} satisfiedBy  Repo-relative test files, each needing >= 1 passing test.
 * @property {{task: string, what: string}[]} owes  Layers still missing, each with its owning task.
 */

/** @type {VRow[]} */
export const MATRIX = [
  {
    id: "V1",
    area: "A1/A2/A8 — talk mode, barge-in, echo",
    satisfiedBy: [],
    owes: [
      {
        task: "2.3",
        what: "fake-VAD onset during fake TTS: duck <= 120 ms, cancel within persist",
      },
      { task: "2.9a", what: "fake-mic WAV through a stub STT, end-of-speech to final transcript" },
      { task: "2.10d", what: "the real-onset harness; p95 cannot be measured in jsdom" },
    ],
  },
  {
    id: "V2",
    area: "A3/A4/E4 — spoken redraw and restyle",
    satisfiedBy: [
      // E4's CLICK path is the half that exists: amendment E4 gave task 1.7 the click, and these
      // assert that a style pick reaches the server and a new picture comes back.
      "apps/web/src/lib/classroom/useClassroom.restyle.test.ts",
      "apps/api/src/routes/lessons-restyle.test.ts",
    ],
    owes: [
      { task: "2.6", what: "the 60-utterance intent fixture (30 en + 30 hi, incl. Hinglish)" },
      { task: "2.9a", what: "final transcript to a rendered board_item in <= 8 s" },
    ],
  },
  {
    id: "V3",
    area: "B1/B2/B6 — the board is never late",
    satisfiedBy: [
      // The marks and their pairing are unit-tested; what is owed is a browser asserting the
      // ordering across a whole lesson.
      "apps/web/src/lib/perf/marks.test.ts",
      "apps/api/src/telemetry/timing.test.ts",
      "apps/web/src/components/classroom/BlackboardStage.test.tsx",
      // The fps half, in a real browser. It proves its own instrument every run by blocking the
      // main thread and asserting it caught the frame, because a silent observer and a smooth app
      // both report zero.
      "apps/web/e2e/interaction.spec.ts",
    ],
    owes: [
      /*
       * Re-pointed from 1.0b to 1.8a, because §2.3's "<= 0" is not reachable by today's board and
       * no harness can change that. `visual-ready` is marked when the SANDBOX reports ready
       * (`StageFrame.tsx:61` <- bridge <- `runtimeScript.ts`, after the first animation frame), and
       * the stage only ever holds `visuals[currentStep]` (`useLessonControls.ts:56`) with a
       * remount per visual (`Blackboard.tsx` `key={prepared.key}`). So step k's frame starts
       * loading on the same commit that marks `step-text-shown(k)`, and its ready can only land
       * afterwards: on the natural path the difference is positive BY CONSTRUCTION. The metric
       * presupposes §3.2's persistent, pre-rendered board, which 1.8a lands. Writing a harness
       * against it now could only produce a test that fails for a reason no test can fix, or one
       * that measures its own mock.
       */
      {
        task: "1.8a",
        what: "browser ordering run once the board pre-renders: visual-ready - step-text-shown <= 0 per step",
      },
      { task: "1.0b", what: "2D interaction >= 60 fps (<= 1 long animation frame / 10 s)" },
    ],
  },
  {
    id: "V4",
    area: "C1–C5 — Hindi and English, end to end",
    satisfiedBy: [
      "packages/protocol/src/language.test.ts",
      "packages/protocol/src/i18n/i18n.test.ts",
      "apps/api/src/services/teacher/prompts/language.test.ts",
      "apps/web/src/lib/voice/spokenForm.test.ts",
      "packages/protocol/src/glossary/glossary.test.ts",
    ],
    owes: [
      {
        task: "1.0b",
        what: "no tofu, no clipped matras, grapheme-safe truncation in real Chromium",
      },
      { task: "1.19", what: "a native Hindi reader rates three lessons (human, not automatable)" },
    ],
  },
  {
    id: "V5",
    area: "D1–D6 — pacing, captions, spoken form, cues",
    satisfiedBy: [
      "packages/protocol/src/pacing.test.ts",
      "packages/protocol/src/sentences.test.ts",
      "apps/web/src/lib/voice/sequencer.test.ts",
      "apps/web/src/lib/voice/narrationScript.test.ts",
      "apps/web/src/lib/voice/wordClock.test.ts",
      "apps/web/src/components/classroom/useCaptionTrack.test.ts",
      "apps/web/src/components/classroom/useCaptionTrack.markers.test.ts",
      "apps/web/src/components/classroom/usePlayer.speed.test.ts",
      "apps/web/src/components/classroom/SpeedControl.test.tsx",
      "apps/api/src/services/teacher/pacingCheck.test.ts",
      "apps/api/src/services/teacher/prompts/pace.test.ts",
    ],
    owes: [
      { task: "2.9a", what: "cue-to-board p95 <= 250 ms, measured from the spoken WORD" },
      { task: "1.19", what: "five listeners A/B three speeds; >= 80 % correct at the default" },
    ],
  },
  {
    id: "V6",
    area: "E1–E5 — the 35 styles",
    satisfiedBy: [
      "packages/protocol/src/styles/styles.test.ts",
      "apps/api/src/services/teacher/prompts/style.test.ts",
      "apps/web/src/components/style/StylePicker.test.tsx",
    ],
    owes: [
      {
        task: "1.0b",
        what: "one fixture per style in the real sandbox: ready, no console error, >= 2 % non-background pixels",
      },
      { task: "1.7b", what: "the owner reviews the contact sheet (human)" },
    ],
  },
  {
    id: "V7",
    area: "F1–F6 — interacting with 3D",
    satisfiedBy: [],
    owes: [{ task: "2.4", what: "the whole row: Board Kit 3D does not exist yet" }],
  },
  {
    id: "V8",
    area: "H1/H2 — drawing becomes a real visual",
    satisfiedBy: [],
    owes: [{ task: "3.3", what: "the whole row: draw mode does not exist yet" }],
  },
  {
    id: "V9",
    area: "H3–H7 — uploads mid-class",
    satisfiedBy: [],
    owes: [{ task: "3.4", what: "the whole row: upload does not exist yet" }],
  },
  {
    id: "V10",
    area: "B5/F4 — semantic voice zoom",
    satisfiedBy: [],
    owes: [{ task: "2.6", what: "the whole row: the zoom ladder does not exist yet" }],
  },
  {
    id: "V11",
    area: "G1–G5 — accuracy",
    satisfiedBy: [
      // What exists is the input half: every untrusted value is neutralised at the prompt
      // boundary, and a model that writes past its level's budget is measured.
      "apps/api/src/services/teacher/prompts/fencing.test.ts",
      "packages/protocol/src/sanitize.test.ts",
      "apps/api/src/services/teacher/visualLint.test.ts",
      "apps/api/src/services/teacher/pacingCheck.test.ts",
    ],
    owes: [
      { task: "1.11", what: "audit rules R1-R13 and autofit, one unit test per rule" },
      { task: "1.16", what: "the L2 fact-check and CorrectionCard" },
      { task: "1.18", what: "L4 output safety before TTS" },
      { task: "2.11", what: "the golden set and a calibrated judge; AG1-AG9 are not claimed" },
    ],
  },
  {
    id: "V12",
    area: "I1–I6 — the new UI",
    satisfiedBy: [
      "apps/web/src/design/a11y.test.tsx",
      "apps/web/src/design/tokens.contrast.test.ts",
      "apps/web/src/visual-runtime/sandboxDocument.test.ts",
      // The browser half, with `color-contrast` ENABLED: two surfaces x two themes x 375/768/1280.
      // It earned its place on the first run by finding a serious `label-content-name-mismatch` in
      // `StyleSwitch` that neither of the rows above could see -- the jsdom baseline never renders
      // the classroom, and the token arithmetic cannot notice a name that does not contain its own
      // visible text. The task-number resolution behind crediting this to 1.0b rather than to
      // plan section 3.10's "2.9" is on the 1.19 agenda for the owner to ratify.
      "apps/web/e2e/a11y.spec.ts",
    ],
    owes: [
      {
        task: "4.7",
        what: "the Phase-4 matrix: 6 screens x 2 themes x 3 widths, board identity across transitions",
      },
    ],
  },
  {
    id: "V13",
    area: "C4 — switching language mid-class",
    satisfiedBy: [
      "apps/api/src/services/teacher/replanFrom.test.ts",
      "apps/api/src/routes/lessons-language.test.ts",
      "apps/web/src/lib/classroom/reducer.language.test.ts",
      "apps/web/src/components/classroom/LanguageSwitch.test.tsx",
      "apps/web/src/lib/classroom/useClassStart.language.test.ts",
      "apps/web/e2e/language.spec.ts",
    ],
    owes: [
      { task: "2.9b", what: "the voice-driven switch (Phase 2a), per the contract's V13 row" },
    ],
  },
];
