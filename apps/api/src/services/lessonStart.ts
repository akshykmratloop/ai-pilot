import type {
  LangCode,
  LessonPlan,
  LessonStep,
  Level,
  PlanHeader,
  StyleChoice,
} from "@aipilot/protocol";
import { LessonPlanSchema } from "@aipilot/protocol";
import type { LessonDeps } from "./lessonService";
import { moderateText } from "./teacher/moderation";
import { writeOpener } from "./teacher/opener";
import { streamPlanSteps, type PlannerStream } from "./teacher/plannerStream";
import type { ModerationVerdict } from "./teacher/schemas";

/**
 * Starting a class is three model calls that race, not a sequence. Extracted from
 * `lessonService` so the generator there stays a shell: the assembly rules below are the
 * part worth reading on its own.
 */

export interface LessonStartHandles {
  verdict: Promise<ModerationVerdict>;
  opener: Promise<LessonStep>;
  planner: PlannerStream;
}

/**
 * All three start together, as the design requires. The moderation GATE is on *using* the
 * opener's words, not on issuing the call — the card is already on the wire at t=0, and
 * holding the calls back would spend the verdict's latency twice.
 *
 * `.catch(() => undefined)` on the opener: it is awaited later, and without it an early
 * moderation refusal leaves an unhandled rejection behind. The planner needs no such guard;
 * `streamPlanSteps` owns that for its own first delta.
 */
export function startLesson(
  deps: LessonDeps,
  topic: string,
  level: Level,
  lang: LangCode,
  style: StyleChoice,
  signal: AbortSignal,
): LessonStartHandles {
  const verdict = moderateText(deps.llm, "topic", topic, level, lang, signal);
  const opener = writeOpener(deps.llm, topic, level, lang, style, signal);
  opener.catch(() => undefined);
  const planner = streamPlanSteps({
    llm: deps.llm,
    topic,
    level,
    lang,
    style,
    log: deps.log,
    maxLineBytes: deps.plannerLineMaxBytes,
    signal,
  });
  return { verdict, opener, planner };
}

/**
 * Joins the opener's step 0 onto the planner's steps 1..N.
 *
 * The suppression of a planner line that claimed index 0 is NOT here: it happens inside
 * `plannerStream`, which is the only place the model's own numbering still exists. By the
 * time steps reach this function every index is positional, so a check here would delete the
 * planner's first real step on every lesson. The stream therefore numbers from 1 and leaves
 * index 0 free for exactly this.
 *
 * Step 0 is the opener's and stays the opener's: the planner can only ever append.
 *
 * The header fallback is deliberate rather than fabricated. A plan needs a title and a
 * summary, and a stream that never wrote a usable header line still has to produce a
 * parseable `LessonPlan`; the opener's own title and caption are real text about this very
 * class, which an empty string or a truncated topic would not be.
 */
export function assemblePlan(
  lessonId: string,
  topic: string,
  opener: LessonStep,
  steps: readonly LessonStep[],
  header: PlanHeader | null,
): LessonPlan {
  return LessonPlanSchema.parse({
    lessonId,
    topic,
    title: header?.title ?? opener.title,
    summary: header?.summary ?? opener.caption,
    steps: [opener, ...steps],
  });
}
