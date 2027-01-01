import {
  PACING,
  splitSentences,
  type LangCode,
  type LessonStep,
  type Level,
} from "@aipilot/protocol";

/**
 * Did the model actually write to this class's pace? (requirements D2, D3.)
 *
 * `paceBlock` in `prompts/shared.ts` ASKS for the level's budget. Nothing checked whether the
 * answer kept to it, and a prompt instruction with no measurement is a hope. This module measures,
 * deterministically, with no model call: the same `PACING[level][lang]` row the prompt quoted and
 * the same `splitSentences` the voice will speak with, so what was asked for, what was written and
 * what the student hears are all counted the same way.
 *
 * **Non-blocking, deliberately.** A step that runs eleven sentences at `early` is worse teaching,
 * not unsafe teaching, and the fix for it is a better prompt or a corrected table — both of which
 * need the measurement first. Blocking here would trade requirement B2 (speed) for a judgement
 * this code is not entitled to make: `stepWords` is stated to the model as "about 35 to 60 words",
 * and the plan says plainly that none of these values has yet been heard on a real voice. So the
 * findings are logged and read at the 1.19 listening review; they never drop a step.
 *
 * There is no tolerance band on top of the table. A second, undocumented number would be one the
 * review cannot reason about, and every finding carries `actual` beside `limit` so 61 words
 * against a 60-word band is visibly a different thing from 140 against it.
 *
 * Narration markers (`[[pause:]]`, `[[em:]]`, `[[cue:]]`) are NOT stripped before counting,
 * because no prompt asks the model for them yet — the grammar is read on the client. When task
 * 1.8a asks for them, the strip moves into the protocol beside `splitSentences` rather than being
 * written a second time here.
 */

export type PacingProblem =
  /** More sentences than the prompt asked for, but within what it forbade. */
  | "sentences_over_ask"
  /** More sentences than `hardCap`: the bound the prompt said never to cross. */
  | "sentences_over_cap"
  | "words_over"
  | "words_under"
  | "new_terms_over";

export interface PacingFinding {
  readonly stepIndex: number;
  readonly problem: PacingProblem;
  /** What the step actually has. */
  readonly actual: number;
  /** The table value it is measured against. */
  readonly limit: number;
}

export const PACING_MESSAGE = "step is outside its level's narration budget";

/**
 * Words as a listener would count them: runs of non-whitespace.
 *
 * Whitespace works for Devanagari as it does for Latin — Hindi writes word boundaries with spaces
 * — and it is the same count `wordClock.ts` drives the caption from. A grapheme- or
 * syllable-aware count would measure something the `stepWords` band was never written against.
 */
export function countWords(text: string): number {
  return text.split(/\s+/).filter((word) => word !== "").length;
}

/** Lower-cased and whitespace-collapsed, so "Leaf" and "leaf " are one term. */
function termKey(label: string): string {
  return label.trim().replace(/\s+/g, " ").toLowerCase();
}

/**
 * New terms, measured by the step's own `labels`.
 *
 * `labels` is the closed list of words the illustrator may write on the board, so it is exactly
 * the set of things this step names — the best deterministic signal for "how many new ideas is
 * this step introducing" that exists without a curated glossary. The glossary we have is
 * warning-only `model_knowledge` (see `glossary/index.ts`), and counting against it would be
 * measuring the model against itself.
 */
function newTerms(step: LessonStep, seen: ReadonlySet<string>): readonly string[] {
  const fresh: string[] = [];
  for (const label of step.labels) {
    const key = termKey(label);
    if (key === "" || seen.has(key) || fresh.includes(key)) continue;
    fresh.push(key);
  }
  return fresh;
}

/**
 * One step against the table, given the terms the earlier steps already introduced.
 *
 * `seen` is a parameter rather than module state because "new" is a property of the lesson so far,
 * and a checker that remembered between lessons would call a second class's first step a repeat.
 */
export function checkStep(
  step: LessonStep,
  level: Level,
  lang: LangCode,
  seen: ReadonlySet<string> = new Set(),
): readonly PacingFinding[] {
  const caps = PACING[level][lang];
  const findings: PacingFinding[] = [];
  const at = (problem: PacingProblem, actual: number, limit: number): void => {
    findings.push({ stepIndex: step.index, problem, actual, limit });
  };

  const sentences = splitSentences(step.narration, lang).length;
  if (sentences > caps.hardCap) at("sentences_over_cap", sentences, caps.hardCap);
  else if (sentences > caps.sentenceCap) at("sentences_over_ask", sentences, caps.sentenceCap);

  const words = countWords(step.narration);
  if (words > caps.stepWords[1]) at("words_over", words, caps.stepWords[1]);
  else if (words < caps.stepWords[0]) at("words_under", words, caps.stepWords[0]);

  const fresh = newTerms(step, seen).length;
  if (fresh > caps.newTerms) at("new_terms_over", fresh, caps.newTerms);

  return findings;
}

/**
 * Every step of a finished plan, in index order so that "new" means new to the student.
 *
 * The walk is in index order rather than array order: a replanned class hands over steps numbered
 * from the step the student was on, and a term first named in step 3 is not new again in step 4.
 */
export function checkPlanPacing(
  steps: readonly LessonStep[],
  level: Level,
  lang: LangCode,
): readonly PacingFinding[] {
  const seen = new Set<string>();
  const findings: PacingFinding[] = [];
  for (const step of [...steps].sort((a, b) => a.index - b.index)) {
    findings.push(...checkStep(step, level, lang, seen));
    for (const label of step.labels) {
      const key = termKey(label);
      if (key !== "") seen.add(key);
    }
  }
  return findings;
}

export interface PacingLogger {
  warn(context: Record<string, unknown>, message: string): void;
}

/**
 * Measure a finished plan and log what missed, once.
 *
 * One record for the whole plan rather than one per finding: a lesson whose every step runs long
 * is one prompt problem, and four log lines would read as four.
 */
export function reportPacing(
  log: PacingLogger,
  steps: readonly LessonStep[],
  level: Level,
  lang: LangCode,
): readonly PacingFinding[] {
  const findings = checkPlanPacing(steps, level, lang);
  if (findings.length > 0) log.warn({ level, lang, findings }, PACING_MESSAGE);
  return findings;
}
