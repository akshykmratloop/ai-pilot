import type { LangCode } from "@aipilot/protocol";

/**
 * The fake teacher's lesson, in each language it can be asked for.
 *
 * Split out of `cannedTeacher.ts` for two reasons. The file was approaching the 200-line limit
 * with one language in it, and — the reason that matters — **both languages are built by the same
 * functions, side by side, so they cannot drift in shape.** The invariant the English fixtures
 * already carried ("the fake cannot say one thing through a stream and another through a call")
 * only holds for Hindi if the Hindi answers are assembled the same way, not transcribed separately.
 *
 * This is NOT a model. Every string says so, in its own language, and none is varied by topic: a
 * plausible-looking generated answer here would be indistinguishable from a real one in a
 * measurement table, which is exactly what the harness must not allow.
 *
 * **Why a Hindi set exists at all.** Until it did, `cannedText` branched on the request tier alone
 * and returned byte-identical English whatever language was asked for. Against that provider a
 * mid-class language switch cannot be tested: every "the lesson switched" assertion is unwritable,
 * and every "the steps already taught were left alone" assertion passes for the wrong reason,
 * because the replacement text is identical to what it replaced. A test that passes for the wrong
 * reason is worse than no test, so the fake has to be able to answer in Hindi.
 */

interface Copy {
  /** Says, in this language, that this is placeholder text. Ends every narration. */
  note: string;
  planTitle: string;
  steps: ReadonlyArray<{ title: string; caption: string }>;
  opener: { title: string; caption: string };
  retry: { title: string; caption: string };
  answerCaption: string;
  /** The brief handed to the visual tier. */
  brief: (title: string) => string;
  svgLabel: string;
}

const EN: Copy = {
  note: "This is placeholder text from the fake provider, not a real lesson.",
  planTitle: "A placeholder class",
  steps: [
    { title: "Then we look at one part", caption: "One part" },
    { title: "Then we put it back together", caption: "Back together" },
  ],
  opener: { title: "First we look at the whole thing", caption: "The whole thing" },
  retry: { title: "Then we look again", caption: "Look again" },
  answerCaption: "Placeholder",
  brief: (title) => `A simple labelled diagram for "${title}".`,
  svgLabel: "placeholder",
};

/**
 * Devanagari throughout, including the brief and the picture label.
 *
 * No Latin prose: the point of this set is that a Hindi lesson is *observably* Hindi, which is what
 * requirement C2 asks for and what the browser spec asserts. Latin survives only in JSON keys and
 * the `visualKind` enum, neither of which is lesson text — which is why the purity test parses the
 * lines and measures the student-facing fields rather than the wire format.
 */
const HI: Copy = {
  note: "यह नकली प्रदाता का नमूना पाठ है, असली कक्षा नहीं।",
  planTitle: "एक नमूना कक्षा",
  steps: [
    { title: "फिर हम एक हिस्सा देखते हैं", caption: "एक हिस्सा" },
    { title: "फिर हम उसे वापस जोड़ते हैं", caption: "वापस जोड़ना" },
  ],
  opener: { title: "पहले हम पूरी चीज़ देखते हैं", caption: "पूरी चीज़" },
  retry: { title: "फिर हम दोबारा देखते हैं", caption: "दोबारा देखना" },
  answerCaption: "नमूना",
  brief: (title) => `"${title}" के लिए एक सरल नामांकित चित्र।`,
  svgLabel: "नमूना",
};

/** One step's worth of answer, without an index — the opener and the retry both want this shape. */
const beat = (copy: Copy, title: string, caption: string) => ({
  title,
  narration: `${title}. ${copy.note}`,
  caption,
  visualBrief: copy.brief(title),
  visualKind: "svg" as const,
});

/**
 * `index` is carried because the planner's NDJSON lines carry one; the server renumbers whatever
 * arrives. Starting at index 1, not 0: step 0 belongs to the opener, and the planner is prompted to
 * write only what follows it. Starting at 0 would make the fake rely on the server's suppression
 * rule to clean up after it, which is not what a correctly-prompted planner does.
 */
const step = (copy: Copy, index: number, title: string, caption: string) => ({
  index,
  ...beat(copy, title, caption),
});

export interface CannedLesson {
  /** The planner's wire format: one JSON object per line, header first. */
  planNdjson: string;
  opener: unknown;
  retriedStep: unknown;
  reducedPlan: unknown;
  tutorAnswer: unknown;
  svg: string;
  /** The same picture as SceneScript, for a run with `VISUAL_FORMAT=scene`. */
  scene: string;
}

/** A small, lint-clean picture with no network reference of any kind. */
const svgFor = (label: string): string =>
  "<svg viewBox='0 0 160 100' width='100%' height='100%'>" +
  "<circle cx='80' cy='50' r='30' fill='none' stroke='var(--chalk)' stroke-width='2'/>" +
  `<text x='80' y='92' fill='var(--chalk)' font-size='8' text-anchor='middle'>${label}</text>` +
  "</svg>";

/**
 * The same picture in SceneScript: a circle and its caption, plus a second shape, and it MOVES.
 *
 * Deliberately THREE drawn lines where `svgFor` has two elements, because `sceneLint` requires two
 * and a fixture sitting exactly on a floor tells you nothing when the floor moves. No `S` header:
 * `lintScene` prepends one from the item's own preset, so every style the planner picks gets a
 * correctly-headed scene without this fixture having to know which style that was — and a hardcoded
 * `S flat_vector` here would have been silently rewritten anyway, hiding a real producer bug.
 *
 * The label is the same `svgLabel` the HTML fixture uses, so a Playwright assertion can find the
 * same text on the board whichever producer drew it.
 *
 * **The two verbs are why a browser can see the tween core at all.** Slice 2b's clock, its twelve
 * verbs and its node map are provable in jsdom, which has no `requestAnimationFrame` and no layout —
 * so until a fixture carried a verb, nothing had ever drawn a moving frame. `pulse` is uncued, so it
 * runs from t=0; `hi` is cued at sentence 1, so it also exercises the caption track → bridge → clock
 * path end to end. `sceneLint`'s "≥ 2 drawable lines" counts drawn objects, which a verb line is
 * not, so the floor below is untouched.
 */
const sceneFor = (label: string): string =>
  [
    "circ core 80 50 30",
    'box frame 20 20 120 60 "" d',
    `txt note 80 92 "${label}"`,
    "pulse core ~2 loop",
    "@s1",
    "hi frame",
  ].join("\n");

function lessonFor(copy: Copy): CannedLesson {
  const header = { title: copy.planTitle, summary: copy.note };
  const steps = copy.steps.map((beatCopy, i) =>
    step(copy, i + 1, beatCopy.title, beatCopy.caption),
  );
  const retriedStep = beat(copy, copy.retry.title, copy.retry.caption);

  return {
    planNdjson: [header, ...steps].map((line) => JSON.stringify(line)).join("\n"),
    opener: beat(copy, copy.opener.title, copy.opener.caption),
    retriedStep,
    reducedPlan: { ...header, steps: [retriedStep] },
    tutorAnswer: { narration: copy.note, caption: copy.answerCaption, newVisual: null },
    svg: svgFor(copy.svgLabel),
    scene: sceneFor(copy.svgLabel),
  };
}

export const CANNED_LESSONS: Record<LangCode, CannedLesson> = {
  en: lessonFor(EN),
  hi: lessonFor(HI),
};
