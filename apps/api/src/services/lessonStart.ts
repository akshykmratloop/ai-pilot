import type { LessonPlan, LessonStep, Level } from "@aipilot/protocol";
import { LessonPlanSchema } from "@aipilot/protocol";
import type { LlmProvider } from "../providers/llm/base";
import { moderateText } from "./teacher/moderation";
import { writeOpener } from "./teacher/opener";
import { planLesson } from "./teacher/planner";
import type { ModerationVerdict } from "./teacher/schemas";

/**
 * Starting a class is three model calls that race, not a sequence. Extracted from
 * `lessonService` so the generator there stays a shell: the reconciliation rules below are
 * the part worth reading on its own.
 */

export interface LessonStartHandles {
  verdict: Promise<ModerationVerdict>;
  opener: Promise<LessonStep>;
  planned: Promise<LessonPlan>;
}

/**
 * All three start together, as the design requires. The moderation GATE is on *using* the
 * opener's words, not on issuing the call — the card is already on the wire at t=0, and
 * holding the calls back would spend the verdict's latency twice.
 *
 * `.catch(() => undefined)` on the two slower promises: they are awaited later, and without
 * it an early moderation refusal leaves an unhandled rejection behind.
 */
export function startLesson(
  llm: LlmProvider,
  lessonId: string,
  topic: string,
  level: Level,
  signal: AbortSignal,
): LessonStartHandles {
  const verdict = moderateText(llm, "topic", topic, level, signal);
  const opener = writeOpener(llm, topic, level, signal);
  const planned = planLesson(llm, lessonId, topic, level, signal);
  opener.catch(() => undefined);
  planned.catch(() => undefined);
  return { verdict, opener, planned };
}

/**
 * Joins the opener's step 0 onto the planner's steps 1..N.
 *
 * The suppression of a planner line that claimed index 0 is NOT here: it happens inside
 * `planLesson`, which is the only place the model's own numbering still exists. By the time
 * a plan reaches this function every index is positional, so a check here would delete the
 * planner's first real step on every lesson. `planLesson` therefore numbers from 1 and
 * leaves index 0 free for exactly this.
 *
 * Step 0 is the opener's and stays the opener's: the planner can only ever append.
 */
export function reconcile(opener: LessonStep, planned: LessonPlan): LessonPlan {
  return LessonPlanSchema.parse({ ...planned, steps: [opener, ...planned.steps] });
}
